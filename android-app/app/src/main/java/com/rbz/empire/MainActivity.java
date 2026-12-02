package com.rbz.empire;

import android.Manifest;
import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Empire — a thin native shell around the Carousel Studio web app.
 *
 * Responsibilities beyond a plain WebView:
 *  - keeps navigation on the app host inside the WebView, everything else
 *    goes to the system browser;
 *  - file uploads (photo/video pickers) via onShowFileChooser;
 *  - downloads: http(s) via DownloadManager; blob: URLs (which is how the
 *    web app exports PNG/ZIP carousels) via an injected JS bridge that hands
 *    the bytes to native code, which saves them into the public Downloads
 *    folder (MediaStore on API 29+, legacy path with permission below).
 */
public class MainActivity extends ComponentActivity {

    private static final String APP_HOST = "carousel-studio-tan-omega.vercel.app";
    private static final String HOME_URL = "https://" + APP_HOST + "/";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    // Pending blob save waiting on the storage permission (API 26-28 only).
    private byte[] pendingBytes;
    private String pendingName;
    private String pendingMime;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (filePathCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getClipData() != null) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            });

    private final ActivityResultLauncher<String> storagePermissionLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
                if (pendingBytes != null) {
                    if (granted) {
                        saveLegacy(pendingBytes, pendingName, pendingMime);
                    } else {
                        toast("Storage permission denied — export not saved");
                    }
                    pendingBytes = null;
                    pendingName = null;
                    pendingMime = null;
                }
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        // Keep the WebView clear of the status / navigation bars. With
        // targetSdk 35, Android 15 draws edge-to-edge by default, so without
        // this the page's own top bar slides under the status bar and gets
        // half-clipped. Pad the root by the system-bar (+ cutout) insets and
        // consume them so the WebView doesn't apply them a second time via
        // CSS safe-area insets. On API < 35 the window already fits system
        // windows, so the insets arrive as 0 and this is a no-op.
        View root = findViewById(android.R.id.content);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int top, bottom, left, right;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                android.graphics.Insets sys = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                top = sys.top;
                bottom = sys.bottom;
                left = sys.left;
                right = sys.right;
            } else {
                top = insets.getSystemWindowInsetTop();
                bottom = insets.getSystemWindowInsetBottom();
                left = insets.getSystemWindowInsetLeft();
                right = insets.getSystemWindowInsetRight();
            }
            v.setPadding(left, top, right, bottom);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                return WindowInsets.CONSUMED;
            }
            return insets.consumeSystemWindowInsets();
        });
        root.requestApplyInsets();

        webView = findViewById(R.id.webview);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        webView.addJavascriptInterface(new BlobBridge(), "EmpireBridge");
        webView.setWebViewClient(new EmpireWebViewClient());
        webView.setWebChromeClient(new EmpireWebChromeClient());
        webView.setDownloadListener(new EmpireDownloadListener());

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(HOME_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    // ------------------------------------------------------------------ client

    private class EmpireWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme();
            if ("http".equals(scheme) || "https".equals(scheme)) {
                if (APP_HOST.equals(uri.getHost())) {
                    return false; // stay inside the shell
                }
                openExternal(uri);
                return true;
            }
            if ("about".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) {
                return false;
            }
            // mailto:, tel:, intent:, market: etc.
            openExternal(uri);
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            view.evaluateJavascript(BLOB_HOOK_JS, null);
        }
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Exception ignored) {
            // No handler for this scheme — stay put.
        }
    }

    // ------------------------------------------------------------ file chooser

    private class EmpireWebChromeClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
            }
            filePathCallback = callback;
            Intent intent = params.createIntent();
            try {
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                fileChooserLauncher.launch(intent);
            } catch (Exception e) {
                filePathCallback = null;
                return false;
            }
            return true;
        }
    }

    // --------------------------------------------------------------- downloads

    private class EmpireDownloadListener implements DownloadListener {
        @Override
        public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                    String mimeType, long contentLength) {
            if (url.startsWith("blob:")) {
                // DownloadManager cannot handle blob: URLs — fetch via JS instead.
                String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
                fetchBlobViaJs(url, name);
                return;
            }
            String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
            try {
                DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                request.setMimeType(mimeType);
                request.addRequestHeader("User-Agent", userAgent);
                String cookies = CookieManager.getInstance().getCookie(url);
                if (cookies != null) {
                    request.addRequestHeader("Cookie", cookies);
                }
                request.setTitle(fileName);
                request.setDescription("Empire download");
                request.setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                if (dm != null) {
                    dm.enqueue(request);
                    toast("Downloading " + fileName);
                }
            } catch (Exception e) {
                toast("Download failed");
            }
        }
    }

    /** Asks the page to fetch a blob: URL and hand the bytes to the bridge. */
    private void fetchBlobViaJs(String blobUrl, String suggestedName) {
        String safeUrl = blobUrl.replace("'", "\\'");
        String safeName = suggestedName == null ? "" : suggestedName.replace("'", "\\'");
        String js = "fetch('" + safeUrl + "').then(function(r){return r.blob();})"
                + ".then(function(b){var fr=new FileReader();"
                + "fr.onload=function(){window.EmpireBridge.saveBlob("
                + "String(fr.result).split(',')[1],'" + safeName + "',b.type);};"
                + "fr.readAsDataURL(b);}).catch(function(e){});";
        webView.evaluateJavascript(js, null);
    }

    // -------------------------------------------------------------- blob bridge

    public class BlobBridge {
        @JavascriptInterface
        public void saveBlob(String base64Data, String fileName, String mimeType) {
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String name = sanitizeFileName(fileName, mimeType);
                runOnUiThread(() -> saveBytes(bytes, name, mimeType));
            } catch (Exception e) {
                runOnUiThread(() -> toast("Export failed to save"));
            }
        }
    }

    private void saveBytes(byte[] bytes, String name, String mime) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            saveViaMediaStore(bytes, name, mime);
        } else if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED) {
            saveLegacy(bytes, name, mime);
        } else {
            pendingBytes = bytes;
            pendingName = name;
            pendingMime = mime;
            storagePermissionLauncher.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }
    }

    private void saveViaMediaStore(byte[] bytes, String name, String mime) {
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, name);
            if (mime != null && !mime.isEmpty()) {
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
            }
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IllegalStateException("insert failed");
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                if (out == null) throw new IllegalStateException("no stream");
                out.write(bytes);
            }
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            getContentResolver().update(uri, values, null, null);
            toast("Saved to Downloads: " + name);
        } catch (Exception e) {
            toast("Export failed to save");
        }
    }

    @SuppressWarnings("deprecation")
    private void saveLegacy(byte[] bytes, String name, String mime) {
        try {
            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!dir.exists()) dir.mkdirs();
            File file = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
            toast("Saved to Downloads: " + name);
        } catch (Exception e) {
            toast("Export failed to save");
        }
    }

    private String sanitizeFileName(String name, String mime) {
        if (name == null || name.trim().isEmpty() || "download".equals(name)) {
            name = "carousel-" + System.currentTimeMillis();
        }
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        if (!name.contains(".")) {
            name += extensionFor(mime);
        }
        return name;
    }

    private String extensionFor(String mime) {
        if (mime == null) return ".bin";
        switch (mime) {
            case "image/png": return ".png";
            case "image/jpeg": return ".jpg";
            case "application/zip": return ".zip";
            case "video/mp4": return ".mp4";
            case "video/webm": return ".webm";
            default: return ".bin";
        }
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    /**
     * Injected after every page load. Intercepts clicks on blob: download
     * anchors (the web app's PNG/ZIP export path), fetches the blob inside
     * the page and passes the bytes to the native bridge for saving.
     */
    private static final String BLOB_HOOK_JS =
            "(function(){"
            + "if(window.__empireHook)return;window.__empireHook=true;"
            + "document.addEventListener('click',function(e){"
            + "var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;"
            + "if(!a||!a.href||a.href.indexOf('blob:')!==0)return;"
            + "e.preventDefault();e.stopPropagation();"
            + "var name=a.getAttribute('download')||'';"
            + "fetch(a.href).then(function(r){return r.blob();}).then(function(b){"
            + "var fr=new FileReader();"
            + "fr.onload=function(){window.EmpireBridge.saveBlob(String(fr.result).split(',')[1],name,b.type);};"
            + "fr.readAsDataURL(b);}).catch(function(err){});"
            + "},true);"
            + "})();";
}
