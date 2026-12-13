// Canvas renderers for the 6 carousel templates — 1080x1350, per spec.
// Every slide carries a `style` object (see lib/templates.js defaultStyle);
// untouched defaults reproduce the techskills spec exactly.
import { ACCENTS, styleOf } from "./templates";

export const W = 1080;
export const H = 1350;
export const REEL_H = 1920;

// Canvas size is a TEMPLATE property: every carousel template is
// 1080×1350 (4:5); the Reel Frame (9) and Card Reel (10) are 1080×1920 (9:16).
export function canvasSize(template, st) {
  const t = Number(template);
  if (t === 9 || t === 10) return { w: W, h: REEL_H };
  // Template 12 has a size option (owner's ask, 2026-12-09): the
  // reference page posts 3:4 slides (1080x1440) — taller than 4:5.
  if (t === 12 && st?.canvas34) return { w: W, h: 1440 };
  return { w: W, h: H };
}

let fontsReady = null;
export function ensureFonts() {
  if (typeof document === "undefined") return Promise.resolve();
  if (!fontsReady) {
    const defs = [
      ["Anton", "/fonts/Anton-Regular.ttf"],
      ["Oswald", "/fonts/Oswald-Bold.ttf"],
      ["SerifIt", "/fonts/LiberationSerif-Italic.ttf"],
      ["LSans", "/fonts/LiberationSans-Regular.ttf"],
      ["LSansB", "/fonts/LiberationSans-Bold.ttf"],
      ["Archivo", "/fonts/ArchivoBlack-Regular.ttf"],
      ["Inter", "/fonts/Inter-Variable.ttf"],
      ["Bebas", "/fonts/Bebas-Regular.ttf"],
      ["Fjalla", "/fonts/Fjalla-Regular.ttf"],
      ["Poppins", "/fonts/Poppins-ExtraBold.ttf"],
      ["Montserrat", "/fonts/Montserrat-Var.ttf", "100 900"],
      ["RobotoCond", "/fonts/RobotoCondensed-Var.ttf", "100 900"],
      ["Rubik", "/fonts/Rubik-Var.ttf", "100 900"],
      ["Playfair", "/fonts/PlayfairDisplay-Var.ttf", "100 900"],
      ["MonoB", "/fonts/JetBrainsMono-Var.ttf", "100 800"],
    ];
    fontsReady = Promise.all(
      defs.map(async ([name, url, weightRange]) => {
        try {
          const f = new FontFace(name, `url(${url})`, weightRange ? { weight: weightRange } : undefined);
          await f.load();
          document.fonts.add(f);
        } catch {}
      })
    );
  }
  return fontsReady;
}

const imgCache = new Map();
export function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
  imgCache.set(src, p);
  return p;
}

// Video media: a slide's media slot can hold a video file instead of a
// photo. The cached <video> element IS the drawable — drawImage paints its
// current frame, so the same renderers work for photos and videos.
const vidCache = new Map();
export function loadVideo(src) {
  if (!src) return Promise.resolve(null);
  if (vidCache.has(src)) return vidCache.get(src);
  const p = new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadeddata = () => resolve(v);
    v.onerror = () => resolve(null);
    v.src = src;
  });
  vidCache.set(src, p);
  return p;
}

export function getVideoEl(src) {
  return loadVideo(src);
}

export function loadMedia(src, mediaType) {
  return mediaType === "video" ? loadVideo(src) : loadImg(src);
}

// Dimensions of an already-loaded media element, or 0s when the
// element has not been loaded yet (callers fall back to defaults).
export function mediaDimsSync(src, mediaType) {
  if (!src) return { w: 0, h: 0 };
  const el = mediaType === "video" ? vidCache.get(src) : imgCache.get(src);
  if (!el) return { w: 0, h: 0 };
  return { w: el.videoWidth || el.naturalWidth || 0, h: el.videoHeight || el.naturalHeight || 0 };
}

function accentOf(slide, accentKey) {
  const st = styleOf(slide);
  return st.accentCustom || ACCENTS[accentKey] || ACCENTS.blue;
}

// Cover-crop draw with zoom / focal point / brightness.
function coverDraw(ctx, img, x, y, w, h, st) {
  if (!img) {
    ctx.fillStyle = "#1A2233";
    ctx.fillRect(x, y, w, h);
    return;
  }
  const iw = img.videoWidth || img.width;
  const ih = img.videoHeight || img.height;
  const zoom = st?.imgZoom || 1;
  const fx = (st?.imgX ?? 50) / 100;
  const fy = (st?.imgY ?? 50) / 100;
  const bright = st?.brightness ?? 1;
  const sat = st?.saturation ?? 1;
  const con = st?.contrast ?? 1;
  const s = Math.max(w / iw, h / ih) * zoom;
  const dw = iw * s;
  const dh = ih * s;
  // Free finger-pan offset (imgOffX/Y): lets the photo move up/down/left/
  // right even when the cover crop has NO overflow on that axis (a
  // landscape photo on the portrait cover fits the height exactly, so
  // focal pan alone could never move it vertically — owner, 2026-12-11).
  const ox = st?.imgOffX || 0;
  const oy = st?.imgOffY || 0;
  const dx = x - (dw - w) * fx + ox;
  const dy = y - (dh - h) * fy + oy;
  if (ox || oy) {
    // Blurred backdrop fill so panning past the crop never leaves an
    // empty gap: same photo, cover-scaled a touch larger, blurred+dark.
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const bs = Math.max(w / iw, h / ih) * 1.18;
    ctx.filter = "blur(42px) brightness(0.55) saturate(1.1)";
    ctx.drawImage(img, x - (iw * bs - w) / 2, y - (ih * bs - h) / 2, iw * bs, ih * bs);
    ctx.restore();
  }
  ctx.save();
  if (bright !== 1 || sat !== 1 || con !== 1)
    ctx.filter = `brightness(${bright}) saturate(${sat}) contrast(${con})`;
  if (st?.flipX) {
    ctx.translate(dx + dw / 2, dy + dh / 2);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  ctx.restore();
}

// Contain-fit draw: the WHOLE media stays visible inside the rect
// (screenshot mode) — nothing is cropped; leftover space stays
// empty. Mirrors the render worker's fit:"contain" math.
function containDraw(ctx, img, x, y, w, h, st) {
  if (!img) {
    ctx.fillStyle = "#1A2233";
    ctx.fillRect(x, y, w, h);
    return;
  }
  const iw = img.videoWidth || img.width;
  const ih = img.videoHeight || img.height;
  const zoom = st?.imgZoom || 1;
  const bright = st?.brightness ?? 1;
  const sat = st?.saturation ?? 1;
  const con = st?.contrast ?? 1;
  const s = Math.min(w / iw, h / ih) * zoom;
  const dw = iw * s;
  const dh = ih * s;
  const dx = x + (w - dw) / 2 + (st?.imgOffX || 0);
  const dy = y + (h - dh) / 2 + (st?.imgOffY || 0);
  ctx.save();
  if (bright !== 1 || sat !== 1 || con !== 1)
    ctx.filter = `brightness(${bright}) saturate(${sat}) contrast(${con})`;
  if (st?.flipX) {
    ctx.translate(dx + dw / 2, dy + dh / 2);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  ctx.restore();
}

// Media draw honoring the slide's fit setting: style.mediaFit
// "fit" = contain (screenshots), anything else = cover-crop.
function mediaDraw(ctx, img, x, y, w, h, st) {
  if (st?.mediaFit === "fit") return containDraw(ctx, img, x, y, w, h, st);
  return coverDraw(ctx, img, x, y, w, h, st);
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cardImage(ctx, img, x, y, w, h, radius = 28, st) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  coverDraw(ctx, img, x, y, w, h, st);
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x + 1.5, y + 1.5, w - 3, h - 3, radius);
  ctx.strokeStyle = "rgba(190,205,235,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function bgFill(ctx, st, h = H) {
  ctx.fillStyle = st.bgColor || "#000000";
  ctx.fillRect(0, 0, W, h);
  const blobs = [
    [-260, -160, 620, "rgba(11,20,40,0.85)"],
    [W - 260, -160, 620, "rgba(9,16,32,0.8)"],
    [-260, h - 300, 640, "rgba(9,16,32,0.8)"],
    [W - 260, h - 300, 640, "rgba(11,20,40,0.85)"],
  ];
  for (const [cx, cy, r, col] of blobs) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, h);
  }
}

export function antonFont(size, family) {
  switch (family) {
    case "Oswald": return `${size}px Oswald, Anton, sans-serif`;
    case "Archivo": return `${size}px Archivo, Anton, sans-serif`;
    case "Inter": return `800 ${size}px Inter, sans-serif`;
    case "Bebas": return `${size}px Bebas, Anton, sans-serif`;
    case "Fjalla": return `${size}px Fjalla, Anton, sans-serif`;
    case "Montserrat": return `800 ${size}px Montserrat, sans-serif`;
    case "Poppins": return `800 ${size}px Poppins, sans-serif`;
    case "RobotoCond": return `700 ${size}px RobotoCond, sans-serif`;
    case "Rubik": return `700 ${size}px Rubik, sans-serif`;
    case "Playfair": return `700 ${size}px Playfair, serif`;
    default: return `${size}px Anton, Oswald, sans-serif`;
  }
}

// Headline-capable font ids (the Font option). The Handle Line is NOT here —
// it is locked to SerifIt (Liberation Serif Italic) by the owner.
export const HEADLINE_FONT_IDS = ["Anton", "Oswald", "Archivo", "Inter", "Bebas", "Fjalla", "Montserrat", "Poppins", "RobotoCond", "Rubik", "Playfair"];

function setAnton(ctx, size, st) {
  ctx.font = antonFont(size, st?.fontFamily);
  try { ctx.letterSpacing = `${st?.letterSpacing || 0}px`; } catch {}
}

function tokens(text) {
  const out = [];
  const parts = String(text || "").split("*");
  parts.forEach((part, i) => {
    const accent = i % 2 === 1;
    part.split(/\s+/).filter(Boolean).forEach((w) => out.push({ t: w, accent }));
  });
  return out;
}

function wrapTokens(ctx, toks, maxW) {
  const lines = [];
  let cur = [];
  let curW = 0;
  const space = ctx.measureText(" ").width;
  for (const tok of toks) {
    const ww = ctx.measureText(tok.t).width;
    const add = cur.length ? ww + space : ww;
    if (cur.length && curW + add > maxW) {
      lines.push(cur);
      cur = [tok];
      curW = ww;
    } else {
      cur.push(tok);
      curW += add;
    }
  }
  if (cur.length) lines.push(cur);
  return lines;
}

function antonHeadline(ctx, text, { x, y, maxW, size, align = "left", accent, color = "#FFFFFF", lh = 1.06, maxLines = 6, shadow = 0.65, st = null }) {
  ctx.save();
  if (shadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${shadow})`;
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
  }
  setAnton(ctx, size, st);
  ctx.textBaseline = "alphabetic";
  const lines = wrapTokens(ctx, tokens(text), maxW).slice(0, maxLines);
  const space = ctx.measureText(" ").width;
  const step = size * lh;
  lines.forEach((line, li) => {
    const lineW = line.reduce((a, t) => a + ctx.measureText(t.t).width, 0) + space * (line.length - 1);
    let cx = align === "center" ? x + (maxW - lineW) / 2 : align === "right" ? x + (maxW - lineW) : x;
    const baseY = y + size + li * step;
    for (const tok of line) {
      ctx.fillStyle = tok.accent ? accent : color;
      ctx.fillText(tok.t, cx, baseY);
      cx += ctx.measureText(tok.t).width + space;
    }
  });
  ctx.restore();
  return lines.length * step;
}

// Headline block geometry per template: [native left edge, native wrap width]
// — symmetric margins, so a centred block of the same width lands exactly on
// the native spot. st.headlineWidth (% of canvas width, 30–100) overrides the
// width and centres the block; 0/unset = native (the untouched spec layout).
const HEAD_NATIVE = {
  1: [54, W - 108], 2: [54, W - 108], 3: [70, W - 140],
  6: [60, W - 120], 7: [60, W - 120], 8: [70, W - 140], 11: [60, W - 120],
  9: [60, 990], // reel: measured x-60 lane, wrap width ≈990
  12: [110, 730], // video text: measured from the reference (inset 110, line-1 width 716)
};
export function headlineGeom(template, st) {
  const [nx, nw] = HEAD_NATIVE[Number(template)] || [54, W - 108];
  const p = st?.headlineWidth || 0;
  if (!p) return { x: nx, maxW: nw };
  const maxW = Math.round((Math.min(100, Math.max(30, p)) / 100) * W);
  return { x: Math.round((W - maxW) / 2), maxW };
}

// headlineX (drag offset) clamped so the headline block always stays fully
// on-canvas horizontally: block left = hg.x + headlineX ∈ [0, W - maxW].
// Drags used to allow ±500, sliding the block mostly off either edge —
// the text clipped at the canvas edge (the owner's "WANT lost its W"
// recording) and the selection box + handles went off-canvas with it.
// Single source of truth: every headline painter and the editor's drag
// clamp read this, so a slide saved in a clipped state renders recovered.
export function headlineXClamp(template, st) {
  const hg = headlineGeom(template, st);
  return Math.max(-hg.x, Math.min(st?.headlineX || 0, W - hg.x - hg.maxW));
}

function fitAntonSize(ctx, text, maxW, start, min, maxLines, st) {
  let size = start;
  while (size > min) {
    setAnton(ctx, size, st);
    if (wrapTokens(ctx, tokens(text), maxW).length <= maxLines) break;
    size -= 4;
  }
  return size;
}

// COVER LAYOUT (auto-adjust rule, like the real @techskills covers):
// the headline block is BOTTOM-anchored — its bottom stays fixed just above
// the SWIPE chip and the block grows UPWARD as it gets taller. The Handle
// Line is GLUED just above the block: its baseline sits a fixed 54px above
// the first line's cap top, so it rises/falls with the headline. Auto-fit
// shrinks the font so the block top never rises above ~34% of the canvas.
const COVER_MIN_TOP = Math.round(H * 0.34); // 459

function coverLayout(ctx, slide, st) {
  const rawH = slide.headline || "YOUR *HEADLINE* HERE";
  const text = st.uppercase ? rawH.toUpperCase() : rawH;
  const bottomLimit = st.swipeShow ? 1288 : 1330;
  const headMaxW = headlineGeom(1, st).maxW;
  let size = st.headlineSize || 0;
  const linesAt = (s) => {
    setAnton(ctx, s, st);
    return Math.min(wrapTokens(ctx, tokens(text), headMaxW).length, 5);
  };
  // Subheadline: a smaller line UNDER the headline, inside the same
  // bottom-anchored block — the block grows upward to include it and the
  // Handle Line glue follows automatically (it keys off block top).
  const subOn = !!(st.subShow && (slide.subheadline || "").trim());
  const subText = subOn ? (st.subCaps ? slide.subheadline.toUpperCase() : slide.subheadline) : "";
  const subSizeFor = (s) => st.subSize || Math.round(s * 0.48);
  const subLinesAt = (s) => {
    if (!subOn) return 0;
    setAnton(ctx, subSizeFor(s), st);
    return Math.min(wrapTokens(ctx, tokens(subText), headMaxW).length, 2);
  };
  const blockHat = (s) =>
    linesAt(s) * s * st.lineHeight +
    (subOn ? Math.round(s * 0.22) + subLinesAt(s) * subSizeFor(s) * st.lineHeight : 0);
  // Auto-fit must also respect the drawn line caps (headline 5, sub 2 —
  // antonHeadline slices beyond them): shrink until the text truly fits,
  // otherwise a narrowed width or a tall line-height silently cuts words.
  const rawLinesAt = (s) => {
    setAnton(ctx, s, st);
    return wrapTokens(ctx, tokens(text), headMaxW).length;
  };
  const rawSubLinesAt = (s) => {
    if (!subOn) return 0;
    setAnton(ctx, subSizeFor(s), st);
    return wrapTokens(ctx, tokens(subText), headMaxW).length;
  };
  // A manual headlineSize is a CEILING, not a bypass: the shrink loop runs
  // from it exactly like the auto path (which starts at 100). A big manual
  // size can therefore never overflow the block, shove the Handle Line off
  // the canvas, or silently slice lines (antonHeadline draws at most 5) —
  // and editing the text or narrowing the width re-fits under the cap.
  // The floor is 30 (the UI's own minimum) so even a monster headline
  // shrinks to fit instead of losing words past the old 48px floor.
  size = size || 100;
  while (size > 30 && (bottomLimit - blockHat(size) < COVER_MIN_TOP || rawLinesAt(size) > 5 || rawSubLinesAt(size) > 2)) size -= 4;
  const blockH = blockHat(size);
  // The block — and the Handle Line glued above it — must always stay
  // reachable on the canvas. headlineY comes from canvas drags (editor
  // clamp ±600): one long downward drag used to push the whole block
  // below the canvas, hit-box and all, "deleting" it with no way to grab
  // it back. The block is bottom-anchored with only (H - bottomLimit)px
  // of slack below it, so clamp the offset there: the block always stays
  // fully on-canvas. Because measureCover (the editor's hit-boxes) reads
  // this same layout, the clamp also rescues slides already saved in a
  // lost state.
  // The block is bottom-anchored: with the SWIPE chip on, the block bottom
  // already sits at bottomLimit (1288) and the chip occupies ~1296–1336 —
  // ANY downward offset slides the block over the chip (the owner's
  // recording: last headline line covering "SWIPE FOR MORE"), so the max
  // offset is 0. With the chip off the block may use the slack down to the
  // canvas edge (H - bottomLimit = 20).
  const yOff = Math.max(-600, Math.min(st.headlineY || 0, st.swipeShow ? 0 : H - bottomLimit));
  const topY = bottomLimit - blockH + yOff;
  // (blockH returned for the editor's on-canvas selection box)
  const capTop = topY + size * 0.28; // Anton cap height ≈ 0.72em
  const hs = st.handleSize || 46;
  // Final Handle Line position = auto (cap top − gap) + manual offset,
  // pinned inside the canvas so it can never be glued/dragged off-edge.
  const handleY = Math.max(6, Math.min(capTop - (st.handleGap ?? 54) - Math.round(40 * (hs / 46)) + (st.handleOffset || 0), H - 40));
  const sub = subOn ? { text: subText, size: subSizeFor(size), gap: Math.round(size * 0.22) } : null;
  return { text, size, topY, handleY, blockH, sub };
}

function handleLine(ctx, accent, st, y = 972) {
  if (!st.handleShow) return;
  ctx.save();
  const hs = st.handleSize || 46;
  ctx.font = `${hs}px SerifIt, Georgia, serif`;
  const label = st.handle || "";
  const lw = ctx.measureText(label).width;
  const dotW = ctx.measureText(".").width;
  const total = lw + dotW;
  const x0 = (W - total) / 2;
  ctx.strokeStyle = "rgba(235,235,230,0.9)";
  ctx.lineWidth = 3;
  const hOff = Math.round(26 * (hs / 46));
  ctx.beginPath();
  ctx.moveTo(54, y + hOff);
  ctx.lineTo(x0 - 24, y + hOff);
  ctx.moveTo(x0 + total + 24, y + hOff);
  ctx.lineTo(W - 54, y + hOff);
  ctx.stroke();
  ctx.fillStyle = "#F2F0EB";
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillText(label, x0, y + Math.round(40 * (hs / 46)));
  ctx.fillStyle = accent;
  ctx.fillText(".", x0 + lw, y + Math.round(40 * (hs / 46)));
  ctx.shadowColor = "rgba(0,0,0,0)";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.restore();
}

function swipeLine(ctx, accent, st) {
  if (!st.swipeShow) return;
  ctx.save();
  const ss = st.swipeSize || 30;
  const sk = ss / 30;
  ctx.font = `700 ${ss}px Oswald, sans-serif`;
  const t = "SWIPE FOR MORE";
  const tw = ctx.measureText(t).width;
  const sx = (W - tw - 46 * sk) / 2;
  ctx.fillStyle = "#EDEDEA";
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillText(t, sx, 1296 + ss);
  ctx.shadowColor = "rgba(0,0,0,0)";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = accent;
  roundRectPath(ctx, sx + tw + 12 * sk, 1300, 30 * sk, 30 * sk, 7 * sk);
  ctx.fill();
  ctx.fillStyle = "#05070D";
  ctx.font = `700 ${Math.round(24 * sk)}px Oswald, sans-serif`;
  ctx.fillText(">", sx + tw + 21 * sk, 1295 + ss);
  ctx.restore();
}

// Stable key for a media source — used to know whether a stored subject
// cutout still belongs to the current cover photo.
export function mediaKey(src) {
  if (!src) return "";
  let h = 0;
  const s = src.slice(0, 1500) + src.slice(-200);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `${src.length}:${h}`;
}

// Top edge (canvas y) of the cover's bottom black shade — single source of
// truth shared by the painter below and the editor's on-canvas shade pill.
// The fade's height is style.gradientHeight (px up from the bottom), while
// the start is capped so the fade always fully covers the Handle Line +
// headline area (no hard edge crossing text).
export function coverShadeTop(st, layout) {
  return Math.min(H - (st.gradientHeight || 790), (layout ? layout.handleY : 972) - 160);
}

function coverShade(ctx, accent, st, layout) {
  const o = st.gradientOpacity;
  const gStart = coverShadeTop(st, layout);
  const g = ctx.createLinearGradient(0, gStart, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.45, `rgba(0,0,0,${0.55 * o})`);
  g.addColorStop(1, `rgba(0,0,0,${1 * o})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  handleLine(ctx, accent, st, layout ? layout.handleY : undefined);
  swipeLine(ctx, accent, st);
}

// 2×2 fully transparent stand-in for the main media in omit renders
// (server video overlay): coverDraw paints nothing, but cardImage still
// paints its stroke, so the overlay keeps the frame art exactly.
const BLANK = typeof document !== "undefined"
  ? (() => { const c = document.createElement("canvas"); c.width = 2; c.height = 2; return c; })()
  : null;

function coverBase(ctx, img, accent, st, layout, omit) {
  if (!omit) coverDraw(ctx, img, 0, 0, W, H, st);
  coverShade(ctx, accent, st, layout);
}

function drawInset(ctx, img2, st) {
  const r = st.insetSize;
  const [cx, cy] = insetCenter(st);
  ctx.save();
  if (st.insetRing) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (img2) coverDraw(ctx, img2, cx - r, cy - r, r * 2, r * 2, null);
  else { ctx.fillStyle = "#22304D"; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
  ctx.restore();
}

function drawSub(ctx, slide, accent, st, { x, y, maxW, headSize, align }) {
  if (!st.subShow || !(slide.subheadline || "").trim()) return 0;
  const text = st.subCaps ? slide.subheadline.toUpperCase() : slide.subheadline;
  const size = st.subSize || Math.round(headSize * 0.48);
  ctx.save();
  ctx.globalAlpha = (st.subOpacity ?? 85) / 100;
  const used = antonHeadline(ctx, text, {
    x, y, maxW, size, accent,
    color: st.subColor || "#FFFFFF", lh: st.lineHeight,
    align, maxLines: 2,
    shadow: (st.shadowStrength ?? 65) / 100, st,
  });
  ctx.restore();
  return used;
}

// Rotation (style.rotate / el.rotate, degrees, Canva-style rotate handle):
// rotate the drawing around a centre point. 0/undefined = no-op, so every
// existing slide renders exactly as before.
function rotBegin(ctx, deg, cx, cy) {
  if (!deg) return false;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  return true;
}
function rotEnd(ctx, on) { if (on) ctx.restore(); }

function coverHeadline(ctx, slide, accent, st, layout) {
  // The subheadline lives inside the same bottom-anchored block, so it shares
  // the block geometry (headlineGeom) — it follows the block width.
  const hg = headlineGeom(1, st);
  const hx = headlineXClamp(1, st);
  // The whole block (headline + sub) rotates around the block centre — the
  // same box the editor selects. The Handle Line above stays unrotated.
  const rot = rotBegin(ctx, st.rotate || 0,
    hg.x + hx + hg.maxW / 2, layout.topY + (layout.blockH || 0) / 2);
  const used = antonHeadline(ctx, layout.text, {
    x: hg.x + hx, y: layout.topY, maxW: hg.maxW, size: layout.size, accent,
    color: st.headlineColor, lh: st.lineHeight,
    align: st.align || "left", maxLines: 5,
    shadow: (st.shadowStrength ?? 65) / 100, st,
  });
  if (layout.sub) {
    ctx.save();
    ctx.globalAlpha = (st.subOpacity ?? 85) / 100;
    antonHeadline(ctx, layout.sub.text, {
      x: hg.x + hx, y: layout.topY + used + layout.sub.gap, maxW: hg.maxW,
      size: layout.sub.size, accent,
      color: st.subColor || "#FFFFFF", lh: st.lineHeight,
      align: st.align || "left", maxLines: 2,
      shadow: (st.shadowStrength ?? 65) / 100, st,
    });
    ctx.restore();
  }
  rotEnd(ctx, rot);
}

// ---------- Geometry helpers (shared with the editor's on-canvas editing) ----------

// Measure a cover slide's layout without painting (editor selection boxes).
export function measureCover(slide) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  return coverLayout(ctx, slide, styleOf(slide));
}

// Inset circle centre: free-drag position wins over the corner preset.
export function insetCenter(st) {
  if (st.insetCX != null && st.insetCY != null) return [st.insetCX, st.insetCY];
  return {
    tl: [268, 330], tr: [W - 268, 330],
    bl: [268, 618], br: [W - 268, 618],
  }[st.insetPos] || [268, 618];
}

// Media-card rectangle for inner templates, incl. drag offsets.
export function cardRect(template, st) {
  const ox = st.cardX || 0, oy = st.cardY || 0;
  if (Number(template) === 3) {
    const cw = 900 * st.cardScale, ch = 640 * st.cardScale;
    return { x: (W - cw) / 2 + ox, y: 105 + oy, w: cw, h: ch };
  }
  if (Number(template) === 4) {
    const cw = 960 * st.cardScale, ch = 1150 * st.cardScale;
    return { x: (W - cw) / 2 + ox, y: (H - ch) / 2 + oy, w: cw, h: ch };
  }
  if (Number(template) === 5) {
    const cw = 940 * st.cardScale, ch = 460 * st.cardScale;
    return { x: (W - cw) / 2 + ox, y: 810 + oy, w: cw, h: ch };
  }
  if (Number(template) === 10) {
    // MEASURED @energisemotiv card: x 39→1040, y 540→1378 (≈1002×839).
    // LOCKED (owner's order, 2026-12-02): the card frame is FIXED at this
    // box — cardX/cardY/cardScale are deliberately NOT applied, so the
    // card can never be dragged or resized by accident. Only the media
    // inside it pans/zooms, and the watermark stays editable.
    return { x: 39, y: 540, w: 1002, h: 839 };
  }
  return null;
}

// ---------- Templates ----------

async function tplCover(ctx, slide, accent, st, stale, omit) {
  const img = await loadMedia(slide.image, slide.mediaType);
  if (stale && stale()) return;
  const layout = coverLayout(ctx, slide, st);
  coverBase(ctx, img, accent, st, layout, omit);
  coverHeadline(ctx, slide, accent, st, layout);
}

async function tplCoverGol(ctx, slide, accent, st, stale, omit) {
  const img = await loadMedia(slide.image, slide.mediaType);
  const img2 = await loadMedia(slide.image2, slide.mediaType2);
  if (stale && stale()) return;
  const layout = coverLayout(ctx, slide, st);
  // Layer "behind": photo → inset → subject cutout → shade → headline, so the
  // character overlaps the circle. Only with a cutout made for THIS photo.
  const behind = st.insetLayer === "behind" && !!slide.cutout
    && slide.cutoutKey === mediaKey(slide.image || "");
  if (behind) {
    const cut = await loadMedia(slide.cutout, "image");
    if (stale && stale()) return;
    if (cut) {
      if (img && !omit) coverDraw(ctx, img, 0, 0, W, H, st);
      drawInset(ctx, img2, st);
      coverDraw(ctx, cut, 0, 0, W, H, st);
      coverShade(ctx, accent, st, layout);
      coverHeadline(ctx, slide, accent, st, layout);
      return;
    }
  }
  coverBase(ctx, img, accent, st, layout, omit);
  drawInset(ctx, img2, st);
  coverHeadline(ctx, slide, accent, st, layout);
}

// Template 3 headline layout — single source of truth for the painter,
// the editor's hit-box and the editor's drag bounds (measureNews below).
// The block hangs from y=815; headlineY used to be stored unclamped
// (editor drag ±600), so one long drag pushed the headline — and its
// hit-box — fully below the canvas, lost with no way to grab it back.
// Now the offset is clamped HERE so the block (plus its subheadline)
// always stays fully on-canvas, and a manual headlineSize is a ceiling
// that shrinks until the block fits vertically, exactly like the covers.
function newsLayout(ctx, slide, st) {
  const rawH = slide.headline || "YOUR *HEADLINE* HERE";
  const text = st.uppercase ? rawH.toUpperCase() : rawH;
  const hg = headlineGeom(3, st);
  const subOn = !!(st.subShow && (slide.subheadline || "").trim());
  const linesAt = (s) => {
    setAnton(ctx, s, st);
    return Math.max(wrapTokens(ctx, tokens(text), hg.maxW).slice(0, 5).length, 1);
  };
  const blockAt = (s) => {
    let bh = linesAt(s) * s * st.lineHeight;
    if (subOn) {
      const ss = st.subSize || Math.round(s * 0.48);
      bh += Math.round(s * 0.22) + 2 * ss * st.lineHeight; // sub: gap + up to 2 lines
    }
    return bh;
  };
  let size = fitAntonSize(ctx, text, hg.maxW, st.headlineSize || 84, 30, 4, st);
  while (size > 30 && 815 + blockAt(size) > H - 8) size -= 4;
  const blockH = blockAt(size);
  const yOff = Math.max(-(815 - 8), Math.min(st.headlineY || 0, H - 8 - 815 - blockH));
  return { text, hg, size, blockH, top: 815 + yOff, yOff };
}

export function measureNews(slide) {
  const c = document.createElement("canvas");
  return newsLayout(c.getContext("2d"), slide, styleOf(slide));
}

async function tplNews(ctx, slide, accent, st, stale, omit) {
  bgFill(ctx, st);
  const img = await loadMedia(slide.image, slide.mediaType);
  if (stale && stale()) return;
  const cr = cardRect(3, st);
  cardImage(ctx, omit ? BLANK : img, cr.x, cr.y, cr.w, cr.h, st.cardRadius, st);
  const L = newsLayout(ctx, slide, st);
  const { text, hg, size } = L;
  const hx = headlineXClamp(3, st);
  const headH3 = L.blockH;
  const rot3 = rotBegin(ctx, st.rotate || 0,
    hg.x + hx + hg.maxW / 2, L.top + headH3 / 2);
  const usedH = antonHeadline(ctx, text, {
    x: hg.x + hx, y: L.top, maxW: hg.maxW, size, accent,
    color: st.headlineColor, lh: st.lineHeight,
    align: st.align || "center", maxLines: 5,
    shadow: (st.shadowStrength ?? 65) / 100, st,
  });
  rotEnd(ctx, rot3);
  drawSub(ctx, slide, accent, st, {
    x: 70 + hx,
    y: L.top + usedH + Math.round(size * 0.22),
    maxW: W - 140, headSize: size, align: st.align || "center",
  });
}

async function tplMedia(ctx, slide, accent, st, stale, omit) {
  bgFill(ctx, st);
  const img = await loadMedia(slide.image, slide.mediaType);
  if (stale && stale()) return;
  const cr = cardRect(4, st);
  cardImage(ctx, omit ? BLANK : img, cr.x, cr.y, cr.w, cr.h, st.cardRadius, st);
}

async function tplText(ctx, slide, accent, st, stale, omit) {
  bgFill(ctx, st);
  const size = st.bodySize || 41;
  const lhPx = Math.round(size * 1.39);
  ctx.save();
  const sh5 = (st.shadowStrength ?? 65) / 100;
  if (sh5 > 0) {
    ctx.shadowColor = `rgba(0,0,0,${sh5})`;
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
  }
  ctx.fillStyle = "#F2F2F0";
  ctx.font = `${size}px LSans, sans-serif`;
  ctx.textBaseline = "alphabetic";
  const maxW = W - 140;
  let y = 92;
  const paras = String(slide.bodyText || "Your text here.").split(/\n/);
  for (const para of paras) {
    if (!para.trim()) { y += Math.round(size * 0.73); continue; }
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, 70, y + size);
        y += lhPx;
        line = w;
      } else line = test;
    }
    if (line) { ctx.fillText(line, 70, y + size); y += lhPx; }
    y += Math.round(size * 0.54);
  }
  if (st.ctaShow && slide.ctaText) {
    const cs = size + 2;
    ctx.font = `${cs}px LSansB, sans-serif`;
    const words = slide.ctaText.split(/\s+/).filter(Boolean);
    let line = "";
    y += 8;
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, 70, y + cs);
        y += Math.round(cs * 1.35);
        line = w;
      } else line = test;
    }
    if (line) ctx.fillText(line, 70, y + cs);
  }
  ctx.restore();
  const img = await loadMedia(slide.image, slide.mediaType);
  if (stale && stale()) return;
  const cr = cardRect(5, st);
  cardImage(ctx, omit ? BLANK : img, cr.x, cr.y, cr.w, cr.h, st.cardRadius, st);
}

async function tplRoundup(ctx, slide, accent, st, stale) {
  bgFill(ctx, st);
  const rawT = slide.headline || "THE LAST *24 HOURS* IN TECH";
  const title = st.uppercase ? rawT.toUpperCase() : rawT;
  const hg = headlineGeom(6, st);
  const tSize = fitAntonSize(ctx, title, hg.maxW, st.headlineSize || 92, 30, 3, st);
  // headlineY here comes only from the panel slider (±260): unclamped, a
  // full-up slider pushed the title off the top of the canvas.
  const yOff6 = Math.max(-48, Math.min(st.headlineY || 0, 600));
  const used = antonHeadline(ctx, title, {
    x: hg.x, y: 56 + yOff6, maxW: hg.maxW, size: tSize, accent,
    color: st.headlineColor, lh: st.lineHeight,
    align: st.align || "center", maxLines: 4,
    shadow: (st.shadowStrength ?? 65) / 100, st,
  });
  let y = 56 + yOff6 + used + 44;
  const rows = (slide.rows || []).slice(0, 5);
  const rowImgs = await Promise.all((slide.rowImages || []).map((s) => loadImg(s)));
  if (stale && stale()) return;
  const rowH = 168;
  rows.forEach((rowText, i) => {
    if (y + rowH > H - 40) return;
    cardImage(ctx, rowImgs[i], 60, y, 240, 150, Math.min(st.cardRadius, 40), null);
    if (rowText) {
      const rt = st.uppercase ? rowText.toUpperCase() : rowText;
      const rSize = fitAntonSize(ctx, rt, W - 380, 52, 30, 3, st);
      ctx.save();
      setAnton(ctx, rSize, st);
      const nLines = Math.min(wrapTokens(ctx, tokens(rt), W - 380).length, 3);
      ctx.restore();
      const blockH = nLines * rSize * st.lineHeight;
      antonHeadline(ctx, rt, {
        x: 330, y: y + (150 - blockH) / 2, maxW: W - 380, size: rSize, accent,
        color: st.headlineColor, lh: st.lineHeight, maxLines: 3,
        shadow: (st.shadowStrength ?? 65) / 100, st,
      });
    }
    y += rowH;
  });
}

// Template 7 — End Card: replaceable photo on top (~46%), solid black below,
// huge centred headline bottom-anchored. No Handle Line, no SWIPE chip.
// End Card geometry — single source of truth for the painter, the
// editor's hit-box and the editor's drag bounds (measureEndCard below).
function endCardGeom(ctx, slide, st) {
  const PH = Math.round(H * (Math.min(85, Math.max(10, st.endPhotoH ?? 46)) / 100));
  const rawH = slide.headline || "YOUR *HEADLINE* HERE";
  const text = st.uppercase ? rawH.toUpperCase() : rawH;
  const maxW = headlineGeom(7, st).maxW;
  const subOn = st.subShow && (slide.subheadline || "").trim();
  const subText = subOn ? (st.subCaps ? slide.subheadline.toUpperCase() : slide.subheadline) : "";
  // Full block height (headline + sub) at a given size. Sub wraps at its
  // native width (W - 120), matching drawSub in the painter.
  const measure = (s) => {
    setAnton(ctx, s, st);
    let hh = wrapTokens(ctx, tokens(text), maxW).slice(0, 5).length * s * st.lineHeight;
    if (subOn) {
      const ss = st.subSize || Math.round(s * 0.48);
      setAnton(ctx, ss, st);
      const sl = wrapTokens(ctx, tokens(subText), W - 120).slice(0, 2);
      hh += Math.round(s * 0.22) + sl.length * ss * st.lineHeight;
    }
    return hh;
  };
  let size = fitAntonSize(ctx, text, maxW, st.headlineSize || 118, 30, 5, st);
  // Keep the block fully inside the black region under the photo: when
  // the split is dragged down (tall photo, short black), shrink the size
  // until the block fits above the bottom margin.
  const availH = H - PH - 56 - 16;
  while (size > 40 && measure(size) > availH) size -= 4;
  const total = measure(size);
  // headlineY is a free drag offset, but the block must ALWAYS stay fully
  // on-canvas. Unclamped, a downward drag (the editor allowed ±600) pushed
  // the text below the bottom edge — invisible, and its hit-box shrank to
  // a sliver under the bottom UI where no tap could grab it back (owner's
  // stuck End Card, 2026-12-02). Clamping HERE means a slide already saved
  // in a bad state renders recovered the moment it is opened or exported.
  const minY = 4 - (H - 56 - total);
  const maxY = 52;
  const yOff = Math.max(minY, Math.min(st.headlineY || 0, maxY));
  const y = H - 56 - total + yOff;
  return { PH, text, maxW, size, total, y, yOff, minY, maxY, subOn };
}

// Measure an End Card slide's layout without painting (editor hit-boxes
// and drag bounds).
export function measureEndCard(slide) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  return endCardGeom(ctx, slide, styleOf(slide));
}

async function tplEndCard(ctx, slide, accent, st, stale, omit) {
  ctx.fillStyle = st.bgColor || "#000000";
  ctx.fillRect(0, 0, W, H);
  const img = await loadMedia(slide.image, slide.mediaType);
  if (stale && stale()) return;
  const g = endCardGeom(ctx, slide, st);
  const PH = g.PH;
  if (img) {
    // Clip to the frame: coverDraw's cover-crop can paint past the frame's
    // bottom edge (its scaled height exceeds PH when the width ratio wins),
    // which would bleed photo into the black region. The frame is hard.
    if (!omit) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, PH);
      ctx.clip();
      coverDraw(ctx, img, 0, 0, W, PH, st);
      ctx.restore();
    }
  } else if (!omit) { ctx.fillStyle = "#22304D"; ctx.fillRect(0, 0, W, PH); }
  paintBandHeadline(ctx, slide, accent, st, g);
}

// The black-band headline block shared by the End Card (7) and the
// Video Band (11): geometry from endCardGeom, centred Anton block +
// optional subheadline, rotation around the block centre.
function paintBandHeadline(ctx, slide, accent, st, g) {
  const hg = headlineGeom(7, st);
  const { text, maxW, size, y } = g;
  const subOn = g.subOn;
  const hx7 = headlineXClamp(7, st);
  setAnton(ctx, size, st);
  const headH7 = Math.max(wrapTokens(ctx, tokens(text), maxW).slice(0, 5).length, 1) * size * st.lineHeight;
  const rot7 = rotBegin(ctx, st.rotate || 0, hg.x + hx7 + maxW / 2, y + headH7 / 2);
  const used = antonHeadline(ctx, text, {
    x: hg.x + hx7, y, maxW, size, accent,
    color: st.headlineColor, lh: st.lineHeight,
    align: st.align || "center", maxLines: 5,
    shadow: (st.shadowStrength ?? 65) / 100, st,
  });
  rotEnd(ctx, rot7);
  if (subOn) {
    // Subheadline keeps its native geometry (only the headline narrows).
    drawSub(ctx, slide, accent, st, {
      x: 60 + hx7, y: y + used + Math.round(size * 0.22),
      maxW: W - 120, headSize: size, align: st.align || "center",
    });
  }
}

// Template 11 — Video Band (video carousel slide): video fills the top
// band (endPhotoH %, default 68), solid black below with the headline
// block inside the band, Handle Line over the video's top edge. Built
// for the weekly video carousels: the clip stays fully visible (never
// covered by text) and the headline sits on clean black.
// ── Template 12: Video Text (measured off the @chatgptricks inner
// video slide the owner supplied, 2026-12-09) ────────────────────────
// Flat #0B0F12, bold grotesque text on top, a FIXED 16:9 video frame
// under it, empty black below. The owner's spec: the video FRAME is
// locked (never moves, never resizes — media pans inside it); only the
// TEXT is free (drag up/down/side, resize by hand).
// Frame geometry is height-relative so the same layout lands at the
// measured spots on both canvases (4:5 y=478, 3:4 y=510); the bottom
// band absorbs the extra height, exactly like the reference.
// Frame follows the uploaded media's own ratio (owner's ask,
// 2026-12-09: "jei ratio te upload korbo frame oibhabe adjust hobe").
// Wide media (16:9): the measured reference layout, untouched — full
// width, top at 35.4%. Tall media (9:16, measured from the owner's
// second reference): the frame keeps the media's ratio, shrinks to
// fit, CENTRES horizontally (their 9:16 frame: x 172..547 of 720 =
// dead centre, 52% wide) and sits centred at ~54% of the canvas
// height under the headline. style.frameAuto = false pins every
// media to the reference 16:9 frame.
export function tricksRect(h, iw, ih, st) {
  const yWide = Math.round(h * 0.3542);
  if (st?.frameAuto === false || !(iw > 0 && ih > 0)) {
    return { x: 40, y: yWide, w: 1000, h: 562, r: 28 };
  }
  const a = iw / ih;
  const maxH = Math.round(h * 0.74);
  let fw = Math.min(1000, Math.round(maxH * a));
  let fh = Math.round(fw / a);
  if (fh > maxH) { fh = maxH; fw = Math.round(fh * a); }
  if (fh < 340) { fh = 340; fw = Math.min(1000, Math.round(fh * a)); }
  const tall = fh > 600;
  const y = tall ? Math.max(Math.round(h * 0.16), Math.round(h * 0.54 - fh / 2)) : yWide;
  return { x: Math.round((1080 - fw) / 2), y, w: fw, h: fh, r: tall ? 36 : 28 };
}
export const TRICKS_RECT = tricksRect(1350);

function tricksWrap(ctx, text, size, maxW) {
  // Bold-only wrap (the reference sets every word in the same heavy
  // grotesque; accent tokens differ only by colour).
  const lines = [];
  let cur = [];
  let curW = 0;
  ctx.font = `${size}px LSansB, sans-serif`;
  const space = ctx.measureText(" ").width;
  for (const tok of tokens(text)) {
    const ww = ctx.measureText(tok.t).width;
    const add = cur.length ? ww + space : ww;
    if (cur.length && curW + add > maxW) {
      lines.push(cur);
      cur = [tok];
      curW = ww;
    } else {
      cur.push(tok);
      curW += add;
    }
  }
  if (cur.length) lines.push(cur);
  return lines;
}

function tricksLayout(ctx, slide, st) {
  const hg = headlineGeom(12, st);
  const text = slide.headline || "Your *headline* here";
  const lh = st.lineHeight || 1.05;
  let size = st.headlineSize || 50;
  while (size > 26 && tricksWrap(ctx, text, size, hg.maxW).length > 4) size -= 2;
  const lines = tricksWrap(ctx, text, size, hg.maxW);
  const pitch = size * lh;
  const yOff = Math.max(-330, Math.min(st.headlineY || 0, 900));
  const capTop = Math.round(canvasSize(12, st).h * 0.2615) + yOff;
  const blockH = (lines.length - 1) * pitch + size;
  return { size, lines, pitch, capTop, blockH, hg };
}

export function measureTricks(slide) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  return tricksLayout(ctx, slide, styleOf(slide));
}

// ---------- Template 12, X Card preset ----------
// Measured from @chatgptricks' own slides (2026-12-09): black card
// (x 67, w 946) on the flat bg, avatar + name/handle header, post
// text (long, optional), media (photo OR video, optional) at the
// card's bottom. An optional headline sits OUTSIDE the card, aligned
// with the card's left edge; headline + card centre as one group.
// Text-only cards (no media) are supported.
const XC = { cardX: 67, cardW: 946, pad: 30, avatar: 84, gap: 20, mediaR: 22, cardR: 36, textSize: 38, textPitch: 50 };
let xcCtx = null;
function xcMeasure(text, font) {
  if (typeof document === "undefined") return text.length * 19;
  if (!xcCtx) xcCtx = document.createElement("canvas").getContext("2d");
  xcCtx.font = font;
  return xcCtx.measureText(text).width;
}
function xcWrap(text, font, maxW) {
  const out = [];
  for (const para of String(text || "").split("\n")) {
    if (!para.trim()) { out.push(""); continue; }
    let cur = "";
    for (const w of para.split(/\s+/)) {
      const t = cur ? cur + " " + w : w;
      if (cur && xcMeasure(t, font) > maxW) { out.push(cur); cur = w; } else cur = t;
    }
    if (cur) out.push(cur);
  }
  return out;
}
// Shared outside-the-card headline (X Card + Double presets):
// card-aligned x, Inter 800, *marked* words in the accent colour.
function tricksHead(slide, st) {
  const size = st.headlineSize || 64;
  const text = (slide.headline || "").trim();
  const lines = text ? xcWrap(text.replace(/\*/g, ""), `800 ${size}px Inter`, XC.cardW) : [];
  return { lines, size, pitch: Math.round(size * 1.12), h: lines.length * Math.round(size * 1.12) };
}
function paintTricksHead(ctx, slide, accent, head, top) {
  if (!head.lines.length) return;
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = `800 ${head.size}px Inter`;
  const marked = new Set();
  (slide.headline.match(/\*[^*]+\*/g) || []).forEach((m) => m.replace(/\*/g, "").toLowerCase().split(/\s+/).forEach((w) => marked.add(w)));
  head.lines.forEach((line, li) => {
    let x = XC.cardX;
    const baseY = top + Math.round(head.size * 0.82) + li * head.pitch;
    for (const word of line.split(" ")) {
      const bare = word.toLowerCase().replace(/[^a-z0-9']/gi, "");
      ctx.fillStyle = marked.has(bare) || marked.has(word.toLowerCase()) ? accent : "#ffffff";
      ctx.fillText(word, x, baseY);
      x += ctx.measureText(word + " ").width;
    }
  });
  ctx.restore();
}


// One X card's geometry from its text + media (shared by the
// X Card and Double Card presets).
function xcCardGeom(text, hasMedia, iw, ih, header = true) {
  const innerW = XC.cardW - XC.pad * 2;
  const textLines = (text || "").trim() ? xcWrap(text, `${XC.textSize}px LSans`, innerW) : [];
  const textH = textLines.length * XC.textPitch;
  const mediaH = hasMedia ? (iw > 0 && ih > 0 ? Math.round(innerW * (ih / iw)) : 500) : 0;
  const contentH = XC.pad + (header ? XC.avatar + XC.gap : 0) + (textH ? textH + (header ? 22 : 6) : 0);
  return { textLines, textH, mediaH, mediaW: innerW, ratio: iw > 0 && ih > 0 ? iw / ih : 0, contentH, cardH: contentH + mediaH + XC.pad };
}

// Paint one X card whose top is cardY. pack = { card, media,
// avatar, nameX, textLines } from a layout function.
function paintXCard(ctx, data, pack, mediaEl, avatarEl, mediaStyle, paintMedia) {
  const L = pack;
  ctx.save();
  roundRectPath(ctx, L.card.x, L.card.y, L.card.w, L.card.h, L.card.r);
  ctx.fillStyle = "#000000";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  if (L.header !== false) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(L.avatar.x + L.avatar.d / 2, L.avatar.y + L.avatar.d / 2, L.avatar.d / 2, 0, Math.PI * 2);
  ctx.clip();
  if (avatarEl) coverDraw(ctx, avatarEl, L.avatar.x, L.avatar.y, L.avatar.d, L.avatar.d, {});
  else { ctx.fillStyle = "#1c2128"; ctx.fillRect(L.avatar.x, L.avatar.y, L.avatar.d, L.avatar.d); }
  ctx.restore();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = "38px LSansB";
  ctx.fillStyle = "#ffffff";
  const nameTxt = data.name || "";
  ctx.fillText(nameTxt, L.nameX, L.card.y + XC.pad + 36);
  if (nameTxt && data.verified) {
    const nw = ctx.measureText(nameTxt).width;
    const bx = L.nameX + nw + 24, by = L.card.y + XC.pad + 25;
    ctx.fillStyle = "#1D9BF0";
    ctx.beginPath(); ctx.arc(bx, by, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(bx - 6, by); ctx.lineTo(bx - 1.5, by + 4.5); ctx.lineTo(bx + 6.5, by - 5); ctx.stroke();
  }
  ctx.font = "32px LSans";
  ctx.fillStyle = "#8A94A6";
  ctx.fillText(data.handle || "", L.nameX, L.card.y + XC.pad + 74);
  }
  if (L.textLines.length) {
    const tSize = L.textSize || XC.textSize;
    const tPitch = L.textPitch || XC.textPitch;
    ctx.font = `${tSize}px LSans`;
    ctx.fillStyle = "#ffffff";
    const tTop = L.card.y + (L.headOff ?? (XC.pad + XC.avatar + XC.gap));
    L.textLines.forEach((line, i) => ctx.fillText(line, L.card.x + XC.pad, tTop + Math.round(tSize * 0.95) + i * tPitch));
  }
  if (paintMedia && mediaEl && L.media.h > 0) {
    ctx.save();
    roundRectPath(ctx, L.media.x, L.media.y, L.media.w, L.media.h, L.media.r);
    ctx.clip();
    mediaDraw(ctx, mediaEl, L.media.x, L.media.y, L.media.w, L.media.h, mediaStyle);
    ctx.restore();
  }
  // Top-right watermark pill (like @evolving.ai's, own branding)
  if (L.watermark) {
    ctx.save();
    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
    const wx = L.card.x + L.card.w - XC.pad, wy = L.card.y + XC.pad;
    ctx.font = "700 30px LSansB";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("The Algorithm AI", wx, wy + 30);
    ctx.font = "26px LSans";
    ctx.fillStyle = "#8A94A6";
    ctx.fillText("@thealgorithm.ai", wx, wy + 64);
    ctx.fillStyle = "#4D8DFF";
    ctx.beginPath(); ctx.arc(wx - 268, wy + 32, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 30px LSansB"; ctx.textAlign = "center";
    ctx.fillText("A", wx - 268, wy + 42);
    ctx.restore();
  }
  // Footer: timestamp · views + engagement row (X style)
  if (L.footer) {
    ctx.save();
    const fx = L.card.x + XC.pad;
    const fy = L.card.y + L.card.h - XC.pad - 78;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = "30px LSans";
    ctx.fillStyle = "#8A94A6";
    const timeTxt = [data.time, data.views ? `${data.views} Views` : ""].filter(Boolean).join("  ·  ");
    if (timeTxt) ctx.fillText(timeTxt, fx, fy);
    const stats = [["💬", data.replies], ["🔁", data.reposts], ["♡", data.likes], ["🔖", data.bookmarks]]
      .filter(([, v]) => v);
    const colW = (L.card.w - XC.pad * 2) / 4;
    ctx.font = "30px LSans";
    stats.forEach(([icon, v], i) => {
      ctx.fillStyle = "#8A94A6";
      ctx.fillText(`${icon} ${v}`, fx + i * colW, fy + 58);
    });
    ctx.restore();
  }
}

export function xcardLayout(slide, iw, ih) {
  const st = styleOf(slide);
  const H = canvasSize(12, st).h;
  // Headline (outside the card, card-aligned)
  const head = tricksHead(slide, st);
  const headSize = head.size;
  const headLines = head.lines;
  const headH = head.h;
  // Long text-only posts go near full-bleed like @evolving.ai's
  // slide 2 (Sujon, 2026-12-10): card fills the canvas, header
  // pinned at top, text auto-fits at the largest size that fits.
  const hasMedia = !!slide.image;
  const longText = !hasMedia && !headH && (slide.bodyText || "").trim().length > 500;
  const cardX = longText ? 24 : XC.cardX;
  const cardW = longText ? 1032 : XC.cardW;
  const innerW = cardW - XC.pad * 2;
  // Post text (inside the card). Long posts auto-shrink the text
  // size until headline + card fit the canvas — the header must
  // never be pushed off the top (Sujon, 2026-12-10).
  let mediaH = hasMedia ? (iw > 0 && ih > 0 ? Math.round(innerW * (ih / iw)) : 500) : 0;
  const headerOn = st.cardHeader !== false;
  let textSize = st.xTextSize > 0 ? st.xTextSize : (longText ? 42 : XC.textSize);
  let textPitch = XC.textPitch;
  let textLines = [], textH = 0, contentH = 0, cardH = 0;
  const footerOn = !!(slide.xTime || slide.xViews || slide.xLikes);
  const footerH = footerOn ? 118 : 0;
  const measure = () => {
    textLines = (slide.bodyText || "").trim() ? xcWrap(slide.bodyText, `${textSize}px LSans`, innerW) : [];
    textH = textLines.length * textPitch;
    contentH = XC.pad + (headerOn ? XC.avatar + XC.gap : 0) + (textH ? textH + (headerOn ? 22 : 6) : 0);
    cardH = contentH + (mediaH ? mediaH : 0) + footerH + XC.pad;
  };
  textPitch = Math.round(textSize * (XC.textPitch / XC.textSize));
  measure();
  let mediaW = innerW;
  const groupH = () => (headH ? headH + 36 : 0) + cardH;
  const fitH = longText ? H - 72 : H - 120;
  while (!(st.xTextSize > 0) && groupH() > fitH && textSize > 20) {
    textSize -= 2;
    textPitch = Math.round(textSize * (XC.textPitch / XC.textSize));
    measure();
  }
  if (longText) cardH = H - 72;
  if (mediaH && groupH() > H - 120) {
    if (st.mediaFit === "fit" && iw > 0 && ih > 0) {
      // Screenshot mode: shrink the whole media box (width too),
      // keeping its ratio — the SS is never height-capped/cropped.
      const avail = (H - 120) - (headH ? headH + 36 : 0) - contentH - XC.pad;
      const k = Math.max(0.15, avail / mediaH);
      mediaH = Math.round(mediaH * k);
      mediaW = Math.round(innerW * k);
    } else {
      mediaH = Math.max(160, mediaH - (groupH() - (H - 120)));
    }
    cardH = contentH + mediaH + XC.pad;
  }
  const startY = longText ? 36 : Math.max(40, Math.round((H - groupH()) / 2));
  const cardY = startY + (headH ? headH + 36 : 0);
  const media = { x: cardX + XC.pad + Math.round((innerW - mediaW) / 2), y: cardY + contentH, w: mediaW, h: mediaH, r: XC.mediaR };
  return {
    header: headerOn, headOff: (headerOn ? XC.pad + XC.avatar + XC.gap : XC.pad) + (st.xTextY || 0),
    card: { x: cardX, y: cardY, w: cardW, h: cardH, r: longText ? 28 : XC.cardR },
    media, headLines, headH, headSize, headTop: startY, textLines, textH, textSize, textPitch,
    footer: footerOn, watermark: longText && st.xWatermark !== false,
    avatar: { x: cardX + XC.pad, y: cardY + XC.pad, d: XC.avatar },
    nameX: cardX + XC.pad + XC.avatar + 22,
  };
}
export function measureXCard(slide, iw, ih) { return xcardLayout(slide, iw, ih); }

// ---------- Template 12, Double Card preset ----------
// Measured from @chatgptricks' MS slide 4 (2026-12-09): TWO X
// cards stacked, no headline, group centred (cards y 324..694 and
// 775..1096 on 1440 — gap 81). Each card can be switched off
// (style.card1 / style.card2); the remaining card re-centres.
// Card 1 fields = the X Card fields; card 2 = xName2 / xHandle2 /
// bodyText2, avatar = image3, media = image4. Card heights follow
// their text and their media's own ratio.
export function doubleCardLayout(slide, iw1, ih1, iw2, ih2) {
  const st = styleOf(slide);
  const H = canvasSize(12, st).h;
  const GAP = 80;
  const g1 = st.card1 !== false ? xcCardGeom(slide.bodyText, !!slide.image, iw1, ih1, st.cardHeader !== false) : null;
  const g2 = st.card2 !== false ? xcCardGeom(slide.bodyText2, !!slide.image4, iw2, ih2, st.cardHeader2 !== false) : null;
  const total = () => (g1 ? g1.cardH : 0) + (g2 ? g2.cardH : 0) + (g1 && g2 ? GAP : 0);
  let over = total() - (H - 120);
  while (over > 0) {
    const cand = [g1, g2].filter((g) => g && g.mediaH > 160).sort((a, b) => b.mediaH - a.mediaH)[0];
    if (!cand) break;
    const cut = Math.min(over, cand.mediaH - 160);
    cand.mediaH -= cut; cand.cardH -= cut; over -= cut;
    if (st.mediaFit === "fit" && cand.ratio) cand.mediaW = Math.round(cand.mediaH * cand.ratio);
  }
  const startY = Math.round((H - total()) / 2);
  const pack = (g, y, header) => (g ? {
    header, headOff: header ? XC.pad + XC.avatar + XC.gap : XC.pad,
    card: { x: XC.cardX, y, w: XC.cardW, h: g.cardH, r: XC.cardR },
    media: { x: XC.cardX + XC.pad + Math.round((XC.cardW - XC.pad * 2 - g.mediaW) / 2), y: y + g.contentH, w: g.mediaW, h: g.mediaH, r: XC.mediaR },
    avatar: { x: XC.cardX + XC.pad, y: y + XC.pad, d: XC.avatar },
    nameX: XC.cardX + XC.pad + XC.avatar + 22,
    textLines: g.textLines,
  } : null);
  return { c1: pack(g1, startY, st.cardHeader !== false), c2: pack(g2, g1 ? startY + g1.cardH + GAP : startY, st.cardHeader2 !== false) };
}
export function measureDoubleCard(slide, iw1, ih1, iw2, ih2) { return doubleCardLayout(slide, iw1, ih1, iw2, ih2); }

// ---------- Template 12, Double Media preset ----------
// Measured from @chatgptricks' Handa slide 4 (2026-12-09): headline
// on top, then TWO full-width rounded media stacked (media 1 =
// slide.image, media 2 = slide.image2), each at its own ratio; if
// the stack is too tall both shrink together to fit.
export function doubleLayout(slide, iw1, ih1, iw2, ih2) {
  const st = styleOf(slide);
  const H = canvasSize(12, st).h;
  const head = tricksHead(slide, st);
  const headTop = head.h ? 84 : 70;
  const areaTop = headTop + (head.h ? head.h + 30 : 0);
  const areaH = H - areaTop - 60;
  const W0 = 952, GAP = 90;
  const byRatio = (iw, ih) => (iw > 0 && ih > 0 ? Math.round(W0 * (ih / iw)) : 500);
  let h1 = byRatio(iw1, ih1);
  let h2 = slide.image2 ? byRatio(iw2, ih2) : 0;
  let w1 = W0, w2 = W0;
  const total = h1 + (h2 ? GAP : 0) + h2;
  if (total > areaH) {
    const k = (areaH - (h2 ? GAP : 0)) / (h1 + h2);
    const nh1 = Math.round(h1 * k), nh2 = Math.round(h2 * k);
    w1 = iw1 > 0 && ih1 > 0 ? Math.round(nh1 * (iw1 / ih1)) : Math.round(W0 * k);
    w2 = iw2 > 0 && ih2 > 0 ? Math.round(nh2 * (iw2 / ih2)) : Math.round(W0 * k);
    h1 = nh1; h2 = nh2;
  }
  return {
    head, headTop,
    media1: { x: Math.round((1080 - w1) / 2), y: areaTop, w: w1, h: h1, r: 24 },
    media2: h2 ? { x: Math.round((1080 - w2) / 2), y: areaTop + h1 + GAP, w: w2, h: h2, r: 24 } : null,
  };
}
export function measureDouble(slide, iw1, ih1, iw2, ih2) { return doubleLayout(slide, iw1, ih1, iw2, ih2); }

// ---------- Template 12, Empire Card preset ----------
// Measured from @wearefounderrs' hit image cards (2026-12-10, three
// posts checked live): 4:5 full-bleed — a photo band on top (the
// originals sat ~59%; the owner's default since 2026-12-10 is
// empirePhotoH 1000 ≈ 74% — he wants the black lower), a solid
// black block below, and a black gradient fading UP into
// the photo's bottom edge. Small bold-serif wordmark top-left —
// always WHITE (owner's correction, 2026-12-10), kept readable on
// light photos by a soft black shadow gradient at the photo's top.
// A big “ quote mark, a white Playfair headline on the black, and a
// small light sans attribution under it. EVERY measurement is an
// empire* style field (see defaultStyle) so the editor can adjust
// all of it with sliders + number inputs; the defaults reproduce
// the reference card (empire-origins/cards/001-bezos V2) exactly.
// Geometry measured 2026-12-10 from the original @wearefounderrs
// cards (1080x1350 scale); headTop/quoteY calibrated by proof render
// so the attribution ink lands at y≈1276 and the quote ink bottom
// sits ~50px above the headline's first line.
const EMPIRE = { wmX: 41, wmY: 38, quoteX: 41, quoteY: 598, headX: 41, headTop: 794, attrX: 41, attrGap: 20, maxW: 984 };

// Hit box for a fillText drawn at (x, y) with textAlign "left" /
// textBaseline "top": advance width × the em height from the draw
// point, padded. Deliberately geometric (not glyph-metric) — the
// editor's canvas drag is the only consumer, and the box just has
// to cover the visible ink; the painter ignores it entirely.
function textBox(ctx, text, font, x, y, wOverride, hOverride) {
  ctx.save();
  ctx.font = font;
  const adv = ctx.measureText(text).width;
  ctx.restore();
  return {
    x: Math.round(x - 10),
    y: Math.round(y - 6),
    w: Math.round((wOverride ?? adv) + 20),
    h: Math.round(hOverride ?? 0),
  };
}

function empireLayout(ctx, slide, st) {
  const cs = canvasSize(12, st);
  const k = cs.h / 1350; // the 3:4 canvas keeps the 4:5 proportions
  const photoH = Math.round((st.empirePhotoH ?? 1000) * k);
  const fadeH = Math.round((st.empireFadeH ?? 290) * k);
  const text = (slide.headline || "").trim();
  let size = st.headlineSize || 90;
  let lines = text ? xcWrap(text, `600 ${size}px Playfair, serif`, EMPIRE.maxW) : [];
  while (lines.length > 4 && size > 30) {
    size -= 2;
    lines = xcWrap(text, `600 ${size}px Playfair, serif`, EMPIRE.maxW);
  }
  const pitch = Math.round(size * 1.28);
  const headTop = Math.round(EMPIRE.headTop * k) + (st.headlineY || 0);
  const blockH = lines.length * pitch;
  const wm = {
    x: EMPIRE.wmX + (st.empireWmX || 0),
    y: Math.round(EMPIRE.wmY * k) + (st.empireWmY || 0),
    size: st.empireWmSize ?? 59,
    text: slide.empireWordmark || "empire.",
  };
  const quote = {
    x: EMPIRE.quoteX + (st.empireQuoteX || 0),
    y: Math.round(EMPIRE.quoteY * k) + (st.empireQuoteY || 0),
    size: st.empireQuoteSize ?? 430,
    on: st.empireQuote !== false,
    color: st.empireQuoteColor || "#01BF61",
  };
  const attr = {
    x: EMPIRE.attrX + (st.empireAttrX || 0),
    y: headTop + blockH + EMPIRE.attrGap + (st.empireAttrY || 0),
    size: st.empireAttrSize ?? 37,
    text: (slide.attribution || "").trim(),
  };
  return {
    cs, k, photoH, fadeH,
    photo: { x: 0, y: 0, w: cs.w, h: photoH },
    wm, quote, attr,
    head: { x: EMPIRE.headX + (st.headlineX || 0), top: headTop, size, pitch, lines, blockH },
    // Canvas-drag hit boxes (editor only; see textBox). The quote
    // glyph's ink spans roughly the top 0.44 of its em height and
    // half its width (calibrated from the proof render: ink
    // 164 wide × 118 tall at size 430, starting at the draw point).
    wmBox: textBox(ctx, wm.text, `700 ${wm.size}px Playfair, serif`, wm.x, wm.y, undefined, wm.size + 12),
    quoteBox: quote.on ? textBox(ctx, "“", `700 ${quote.size}px Playfair, serif`, quote.x, quote.y, quote.size * 0.52, quote.size * 0.44 + 12) : null,
    attrBox: attr.text ? textBox(ctx, attr.text, `${attr.size}px LSans, sans-serif`, attr.x, attr.y, undefined, attr.size + 12) : null,
  };
}
export function measureEmpire(slide) {
  const c = document.createElement("canvas");
  return empireLayout(c.getContext("2d"), slide, styleOf(slide));
}

async function paintEmpire(ctx, slide, st, stale, omit) {
  const L = empireLayout(ctx, slide, st);
  const { w: CW, h: CH } = L.cs;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, CW, CH);
  const img = await loadMedia(slide.image, slide.mediaType);
  if (stale && stale()) return;
  if (!omit && img) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, CW, L.photoH);
    ctx.clip();
    mediaDraw(ctx, img, 0, 0, CW, L.photoH, st);
    ctx.restore();
    // Black gradient fading up into the photo's bottom edge; at the
    // default strength (100%) it lands on solid black, continuous
    // with the block below.
    const shade = Math.max(0, Math.min(st.empireShade ?? 100, 100)) / 100;
    if (L.fadeH > 0 && shade > 0) {
      const g = ctx.createLinearGradient(0, L.photoH - L.fadeH, 0, L.photoH);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${shade})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, L.photoH - L.fadeH, CW, L.fadeH);
    }
    // Top shadow: the wordmark is ALWAYS white (owner's correction),
    // so a soft black gradient at the photo's top keeps it readable
    // on light photos. Height + strength are empire* fields too.
    const topFadeH = Math.round((st.empireTopFadeH ?? 220) * L.k);
    const topShade = Math.max(0, Math.min(st.empireTopShade ?? 55, 100)) / 100;
    if (topFadeH > 0 && topShade > 0) {
      const g = ctx.createLinearGradient(0, 0, 0, topFadeH);
      g.addColorStop(0, `rgba(0,0,0,${topShade})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CW, topFadeH);
    }
  }
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `700 ${L.wm.size}px Playfair, serif`;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(L.wm.text, L.wm.x, L.wm.y);
  if (L.quote.on) {
    ctx.font = `700 ${L.quote.size}px Playfair, serif`;
    ctx.fillStyle = L.quote.color;
    ctx.fillText("“", L.quote.x, L.quote.y);
  }
  ctx.font = `600 ${L.head.size}px Playfair, serif`;
  ctx.fillStyle = st.headlineColor || "#FFFFFF";
  L.head.lines.forEach((ln, i) => ctx.fillText(ln, L.head.x, L.head.top + i * L.head.pitch));
  if (L.attr.text) {
    ctx.font = `${L.attr.size}px LSans, sans-serif`;
    ctx.fillStyle = "#CDCDCD";
    ctx.fillText(L.attr.text, L.attr.x, L.attr.y);
  }
  ctx.restore();
}

async function tplTricks(ctx, slide, accent, st, stale, omit) {
  const HH = ctx.canvas.height;
  ctx.fillStyle = st.bgColor || "#0B0F12";
  ctx.fillRect(0, 0, W, HH);
  if (st.preset === "empire") {
    await paintEmpire(ctx, slide, st, stale, omit);
    return;
  }
  if (st.preset === "xcard") {
    const img0 = await loadMedia(slide.image, slide.mediaType);
    const av = await loadMedia(slide.image2, slide.mediaType2);
    if (stale && stale()) return;
    const L = xcardLayout(slide, img0?.videoWidth || img0?.naturalWidth || 0, img0?.videoHeight || img0?.naturalHeight || 0);
    // Headline outside the card (accent = *marked* words)
    paintTricksHead(ctx, slide, accent, { lines: L.headLines, size: L.headSize, pitch: Math.round(L.headSize * 1.12) }, L.headTop);
    paintXCard(ctx, { name: slide.xName, handle: slide.xHandle, verified: st.xVerified !== false,
        time: slide.xTime, views: slide.xViews, replies: slide.xReplies, reposts: slide.xReposts, likes: slide.xLikes, bookmarks: slide.xBookmarks },
      { card: L.card, media: L.media, avatar: L.avatar, nameX: L.nameX, textLines: L.textLines,
        header: L.header, headOff: L.headOff, textSize: L.textSize, textPitch: L.textPitch, footer: L.footer, watermark: L.watermark },
      img0, av, st, !omit);
    return;
  }
  if (st.preset === "dcard") {
    const m1 = await loadMedia(slide.image, slide.mediaType);
    const a1 = await loadMedia(slide.image2, slide.mediaType2);
    const m2 = slide.image4 ? await loadMedia(slide.image4, slide.mediaType4) : null;
    const a2 = slide.image3 ? await loadMedia(slide.image3, slide.mediaType3) : null;
    if (stale && stale()) return;
    const L = doubleCardLayout(slide,
      m1?.videoWidth || m1?.naturalWidth || 0, m1?.videoHeight || m1?.naturalHeight || 0,
      m2?.videoWidth || m2?.naturalWidth || 0, m2?.videoHeight || m2?.naturalHeight || 0);
    if (L.c1) paintXCard(ctx, { name: slide.xName, handle: slide.xHandle, verified: st.xVerified !== false }, L.c1, m1, a1, st, !omit);
    if (L.c2) paintXCard(ctx, { name: slide.xName2, handle: slide.xHandle2, verified: st.xVerified2 !== false }, L.c2, m2, a2, { mediaFit: st.mediaFit }, !omit || slide.mediaType4 !== "video");
    return;
  }
  if (st.preset === "double") {
    const img1 = await loadMedia(slide.image, slide.mediaType);
    const img2 = slide.image2 ? await loadMedia(slide.image2, slide.mediaType2) : null;
    if (stale && stale()) return;
    const L = doubleLayout(slide,
      img1?.videoWidth || img1?.naturalWidth || 0, img1?.videoHeight || img1?.naturalHeight || 0,
      img2?.videoWidth || img2?.naturalWidth || 0, img2?.videoHeight || img2?.naturalHeight || 0);
    paintTricksHead(ctx, slide, accent, L.head, L.headTop);
    if (!omit && img1) {
      ctx.save();
      roundRectPath(ctx, L.media1.x, L.media1.y, L.media1.w, L.media1.h, L.media1.r);
      ctx.clip();
      mediaDraw(ctx, img1, L.media1.x, L.media1.y, L.media1.w, L.media1.h, st);
      ctx.restore();
    }
    if (img2 && L.media2 && (!omit || slide.mediaType2 !== "video")) {
      ctx.save();
      roundRectPath(ctx, L.media2.x, L.media2.y, L.media2.w, L.media2.h, L.media2.r);
      ctx.clip();
      mediaDraw(ctx, img2, L.media2.x, L.media2.y, L.media2.w, L.media2.h, { mediaFit: st.mediaFit });
      ctx.restore();
    }
    return;
  }
  const img = await loadMedia(slide.image, slide.mediaType);
  const FR = tricksRect(HH, img?.videoWidth || img?.naturalWidth || 0, img?.videoHeight || img?.naturalHeight || 0, st);
  if (stale && stale()) return;
  if (!omit && img) {
    ctx.save();
    roundRectPath(ctx, FR.x, FR.y, FR.w, FR.h, FR.r);
    ctx.clip();
    mediaDraw(ctx, img, FR.x, FR.y, FR.w, FR.h, st);
    ctx.restore();
  }
  // Headline: white bold grotesque, *marked* words in the accent.
  const L = tricksLayout(ctx, slide, st);
  const hx = headlineXClamp(12, st);
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.font = `${L.size}px LSansB, sans-serif`;
  const space = ctx.measureText(" ").width;
  L.lines.forEach((line, i) => {
    let x = L.hg.x + hx;
    const base = L.capTop + Math.round(L.size * 0.729) + i * L.pitch;
    for (const tok of line) {
      ctx.font = `${L.size}px LSansB, sans-serif`;
      ctx.fillStyle = tok.accent ? accent : (st.headlineColor || "#FFFFFF");
      ctx.fillText(tok.t, x, base);
      x += ctx.measureText(tok.t).width + space;
    }
  });
  ctx.restore();
}

async function tplVideoBand(ctx, slide, accent, st, stale, omit) {
  ctx.fillStyle = st.bgColor || "#000000";
  ctx.fillRect(0, 0, W, H);
  const img = await loadMedia(slide.image, slide.mediaType);
  if (stale && stale()) return;
  const g = endCardGeom(ctx, slide, st);
  const PH = g.PH;
  if (img) {
    if (!omit) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, PH);
      ctx.clip();
      coverDraw(ctx, img, 0, 0, W, PH, st);
      ctx.restore();
    }
  } else if (!omit) { ctx.fillStyle = "#22304D"; ctx.fillRect(0, 0, W, PH); }
  // Soft top shade so the Handle Line stays readable over bright clips.
  const tg = ctx.createLinearGradient(0, 0, 0, 300);
  tg.addColorStop(0, "rgba(0,0,0,0.72)");
  tg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, W, 300);
  handleLine(ctx, accent, st, 54);
  paintBandHeadline(ctx, slide, accent, st, g);
}

// Template 8 — Sudhu Text Page (Tech Skills text-slide anatomy): NO media.
// TITLE = the whole line in the accent colour (Anton system, Font option
// applies), body below in plain white clean sans (Inter) with ONLY the
// *...*-marked words in accent. Block starts in the upper area (~21%).
function drawSansBody(ctx, slide, accent, { x, y, maxW, size, align }) {
  ctx.save();
  ctx.font = `${size}px Inter, sans-serif`;
  ctx.textBaseline = "alphabetic";
  const lhPx = Math.round(size * 1.5);
  const space = ctx.measureText(" ").width;
  let cy = y;
  for (const para of String(slide.bodyText || "").split(/\n/)) {
    if (!para.trim()) { cy += Math.round(lhPx * 0.7); continue; }
    const words = [];
    const push = (str, acc) => str.split(/\s+/).filter(Boolean).forEach((w) => words.push({ w, acc }));
    const re = /\*([^*]+)\*/g;
    let last = 0;
    let m;
    while ((m = re.exec(para))) { push(para.slice(last, m.index), false); push(m[1], true); last = m.index + m[0].length; }
    push(para.slice(last), false);
    let line = [];
    let lineW = 0;
    const flush = () => {
      let lx = align === "center" ? x + (maxW - lineW) / 2 : align === "right" ? x + (maxW - lineW) : x;
      for (const it of line) {
        ctx.fillStyle = it.acc ? accent : "#FFFFFF";
        ctx.fillText(it.w, lx, cy + size);
        lx += ctx.measureText(it.w).width + space;
      }
      cy += lhPx;
      line = [];
      lineW = 0;
    };
    for (const it of words) {
      const ww = ctx.measureText(it.w).width;
      const add = line.length ? space + ww : ww;
      if (lineW + add > maxW && line.length) flush();
      if (line.length === 0) { line.push(it); lineW = ww; }
      else { line.push(it); lineW += space + ww; }
    }
    if (line.length) flush();
  }
  ctx.restore();
  return cy - y;
}

// Template 8 title layout — single source of truth for the painter, the
// editor's hit-box and drag bounds (measureTextOnly below). The title
// hangs from y=283; headlineY used to be stored unclamped (drag ±600),
// pushing the title off the top of the canvas. Clamped HERE so the title
// always stays fully on-canvas and saved bad states render recovered.
function textOnlyLayout(ctx, slide, st) {
  const hg = headlineGeom(8, st);
  const rawT = slide.headline || "YOUR TITLE HERE";
  const text = st.uppercase ? rawT.toUpperCase() : rawT;
  const size = fitAntonSize(ctx, text, hg.maxW, st.headlineSize || 92, 30, 4, st);
  setAnton(ctx, size, st);
  const titleH = Math.max(wrapTokens(ctx, tokens(text), hg.maxW).slice(0, 4).length, 1) * size * st.lineHeight;
  const yOff = Math.max(-(283 - 8), Math.min(st.headlineY || 0, H - 8 - 283 - titleH));
  return { text, hg, size, titleH, top: 283 + yOff, yOff };
}

export function measureTextOnly(slide) {
  const c = document.createElement("canvas");
  return textOnlyLayout(c.getContext("2d"), slide, styleOf(slide));
}

async function tplTextOnly(ctx, slide, accent, st, stale) {
  bgFill(ctx, st);
  const align = st.align || "left";
  const L = textOnlyLayout(ctx, slide, st);
  const { text, hg, size } = L;
  const hx = headlineXClamp(8, st);
  const x = hg.x + hx;
  const maxW = hg.maxW;
  const y = L.top;
  const headH8 = L.titleH;
  const rot8 = rotBegin(ctx, st.rotate || 0, x + maxW / 2, y + headH8 / 2);
  // color: accent for plain tokens too -> the WHOLE title is accent-coloured.
  const used = antonHeadline(ctx, text, {
    x, y, maxW, size, accent,
    color: accent, lh: st.lineHeight,
    align, maxLines: 4,
    shadow: (st.shadowStrength ?? 65) / 100, st,
  });
  rotEnd(ctx, rot8);
  if ((slide.bodyText || "").trim()) {
    // Body keeps its native geometry (only the title narrows).
    drawSansBody(ctx, slide, accent, { x: 70 + hx, y: y + used + 54, maxW: W - 140, size: st.bodySize || 41, align });
  }
}

// ---------- Template 9 — Reel Frame (9:16) ----------
// MEASURED from 4 real @techskills reels (frames extracted from the
// actual 1080×1920 videos — DgPrXCgN6_h, DgNP-6StJwN, Df7U5YTtGrd,
// DfroFOWteTX; first + middle frames identical, the overlay is static):
//   background   pure black #000000 everywhere (no nebula in reels)
//   avatar ring  x 60–163, y 344–449 (Ø ≈ 104), blue #617CFB
//   page name    x 182, cap rows y 362–391 → ≈41px bold white
//   badge        30×30 at name end +~10, y 364–394, same blue
//   @handle      rows y 407–435 → ≈38px, grey #9B999B
//   headline     x 60 lane, wrap ≤ ~990, cap top y 476, cap height 40
//                → ≈55px sans; plain weight, *marked* phrases BOLD
//                (not blue, not caps, no shadow); line pitch ≈ 63–67
//   media        x 29 → 1050 (w 1022), top = headline bottom + ~24,
//                height = the clip's own aspect at that width
//                (samples: 832–861), below it pure black, NO text
// His reels have NO serif Handle Line and NO bottom caption — the
// header is a "post header" (avatar + name + @handle + badge). The
// optional Studio subheadline is a Studio extra (default off); when
// on, it sits in the same x-60 lane directly under the media.
const REEL_BLUE = "#617CFB";
const REEL_GREY = "#9B999B";
const REEL_HEADER_TOP = 344;
const REEL_HEAD_CAPTOP = 476;
const REEL_MEDIA_X = 29;
const REEL_MEDIA_W = 1022;
const REEL_MEDIA_GAP = 24;
const REEL_MEDIA_PH = 860; // placeholder media height (his clips' avg)

function reelWrap(ctx, text, size, maxW) {
  // Mixed-weight wrap: plain tokens in LSans, *marked* tokens in LSansB.
  const lines = [];
  let cur = [];
  let curW = 0;
  const space = (() => { ctx.font = `${size}px LSans, sans-serif`; return ctx.measureText(" ").width; })();
  for (const tok of tokens(text)) {
    ctx.font = tok.accent ? `${size}px LSansB, sans-serif` : `${size}px LSans, sans-serif`;
    const ww = ctx.measureText(tok.t).width;
    const add = cur.length ? ww + space : ww;
    if (cur.length && curW + add > maxW) {
      lines.push(cur);
      cur = [tok];
      curW = ww;
    } else {
      cur.push(tok);
      curW += add;
    }
  }
  if (cur.length) lines.push(cur);
  return lines;
}

function reelLayout(ctx, slide, st) {
  const hg = headlineGeom(9, st);
  const text = slide.headline || "Your *headline* here";
  const lh = st.lineHeight || 1.15;
  let size = st.headlineSize || 55;
  // A manual headlineSize is a CEILING (same rule as the covers):
  // shrink until the headline fits at most 3 lines at the reel width.
  while (size > 30 && reelWrap(ctx, text, size, hg.maxW).length > 3) size -= 3;
  const lines = reelWrap(ctx, text, size, hg.maxW);
  const nLines = Math.max(lines.length, 1);
  const pitch = size * lh;
  const capPx = Math.round(size * 0.729); // Liberation Sans cap height
  const yOff = Math.max(-120, Math.min(st.headlineY || 0, 700));
  const capTop = REEL_HEAD_CAPTOP + yOff;
  const headBottom = capTop + (nLines - 1) * pitch + capPx + Math.round(size * 0.2);
  const blockH = (nLines - 1) * pitch + size; // approx block for boxes/rotation
  // Vertical frame move (owner's ask, 2026-12-02): st.reelMediaY shifts
  // the media lane DOWN (+) / UP (−) from the measured spot. X stays
  // locked to the measured lane. The offset is sanity-bounded here and
  // hard-clamped against the real media height in reelMediaTop().
  const mediaOff = Math.max(-16, Math.min(st.reelMediaY || 0, 1100));
  const mediaY = headBottom + REEL_MEDIA_GAP + mediaOff;
  const headerTop = Math.max(8, Math.min(REEL_HEADER_TOP + (st.handleOffset || 0), 900));
  // Optional subheadline (Studio extra, default off): under the media.
  let sub = null;
  if (st.subShow && (slide.subheadline || "").trim()) {
    const subSize = st.subSize || 38;
    sub = { text: slide.subheadline, size: subSize, y: mediaY + REEL_MEDIA_PH + 36 };
  }
  return { text, size, capTop, blockH, mediaY, headBottom, headerTop, sub, pitch, mediaOff };
}

// The media lane's real top once the clip's height is known: never above
// headline bottom + 8 (no overlap with the headline block) and never so
// low that the media leaves the canvas (8px margin at the bottom).
// With NO manual frame move (reelMediaY = 0) the lane is CENTRED in the
// space under the headline — a short clip (16:9) used to sit at the top
// and leave one dead black block at the bottom (owner's complaint,
// 2026-12-09); now the black splits evenly above and below the lane.
export function reelMediaTop(L, mediaH) {
  const lo = L.headBottom + 8;
  const hi = Math.max(lo, REEL_H - 8 - mediaH);
  const y = L.mediaOff ? L.mediaY : Math.round((lo + hi) / 2);
  return Math.round(Math.min(Math.max(y, lo), hi));
}

// The media lane's height: the clip's own aspect at lane width by
// default ("auto"), or the owner's chosen ratio (st.mediaRatio —
// "16:9", "4:3", "1:1", "4:5", "9:16") when one is picked in the panel.
// Single source for the painter, the phone bake, the server-render
// window and the editor's selection box.
export function reelMediaH(st, iw, ih) {
  const r = st?.mediaRatio;
  if (r && r !== "auto") {
    const [rw, rh] = String(r).split(":").map(Number);
    if (rw > 0 && rh > 0) return Math.round(Math.min(1200, Math.max(320, (REEL_MEDIA_W * rh) / rw)));
  }
  if (iw && ih) return Math.round(Math.min(1000, Math.max(380, (REEL_MEDIA_W * ih) / iw)));
  return REEL_MEDIA_PH;
}

// Measure a reel slide's layout without painting (editor selection boxes).
export function measureReel(slide) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  return reelLayout(ctx, slide, styleOf(slide));
}

// The "post header": avatar disc (photo or brand text) with blue ring,
// page name + verified badge, @handle in grey — all measured above.
// Header scale follows handleSize (46 = 1×, the measured size).
function drawReelHeader(ctx, slide, st, top, avatarImg) {
  if (!st.handleShow) return;
  const k = (st.handleSize || 46) / 46;
  ctx.save();
  const cx = 60 + 52 * k;
  const cy = top + 52 * k;
  const r = 52 * k;
  // Avatar: uploaded photo (image2 slot) clipped to the disc, else the
  // brand disc — black with the handle as white bold text (his avatar
  // is exactly that: "techskills." in a black disc).
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    coverDraw(ctx, avatarImg, cx - r, cy - r, r * 2, r * 2, null);
  } else {
    ctx.fillStyle = "#000000";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    const label = (st.handle || "thealgorithm.ai").replace(/^@/, "");
    let fs = Math.round(r * 2 * 0.9);
    ctx.font = `${fs}px LSansB, sans-serif`;
    while (fs > 8 && ctx.measureText(label).width > r * 2 * 0.84) {
      fs -= 1;
      ctx.font = `${fs}px LSansB, sans-serif`;
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "middle";
    const lw = ctx.measureText(label).width;
    const dotW = ctx.measureText(".").width;
    ctx.fillText(label, cx - (lw + dotW) / 2, cy + 1);
    ctx.fillStyle = REEL_BLUE;
    ctx.fillText(".", cx - (lw + dotW) / 2 + lw, cy + 1);
  }
  ctx.restore();
  // Blue ring
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  ctx.strokeStyle = REEL_BLUE;
  ctx.lineWidth = Math.max(2, 3.5 * k);
  ctx.stroke();
  // Page name (bold white) + verified badge (name x = 182 at k=1)
  const nx = 60 + 122 * k;
  const name = st.reelName || "The Algorithm AI";
  // Owner's call (2026-12-02): the reel username uses the carousel
  // Handle Line font — Liberation Serif Italic — not the measured sans.
  ctx.font = `${Math.round(41 * k)}px SerifIt, Georgia, serif`;
  ctx.fillStyle = "#FFFFFF";
  ctx.textBaseline = "alphabetic";
  const nameBase = top + 47 * k;
  ctx.fillText(name, nx, nameBase);
  const nameW = ctx.measureText(name).width;
  // Badge: scalloped disc + white check, 30px at name end, y 364–394.
  const bx = nx + nameW + 20 * k;
  const bcy = top + 35 * k;
  const br = 15 * k;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rr = br * (i % 2 ? 0.88 : 1);
    const px = bx + Math.cos(a) * rr;
    const py = bcy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = REEL_BLUE;
  ctx.fill();
  ctx.beginPath();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = Math.max(2, 3.2 * k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.moveTo(bx - 6.4 * k, bcy + 0.4 * k);
  ctx.lineTo(bx - 2 * k, bcy + 4.8 * k);
  ctx.lineTo(bx + 6.8 * k, bcy - 4.4 * k);
  ctx.stroke();
  // @handle (grey) — same SerifIt as the name, per the owner's call.
  ctx.font = `${Math.round(38 * k)}px SerifIt, Georgia, serif`;
  ctx.fillStyle = REEL_GREY;
  const handle = (st.handle || "thealgorithm.ai").replace(/^@/, "");
  ctx.fillText(`@${handle}`, nx, top + 91 * k);
  ctx.restore();
}

function drawReelHeadline(ctx, slide, st, L) {
  const hg = headlineGeom(9, st);
  const x0 = hg.x + headlineXClamp(9, st);
  const align = st.align || "left";
  ctx.save();
  ctx.textBaseline = "alphabetic";
  const lines = reelWrap(ctx, L.text, L.size, hg.maxW).slice(0, 3);
  const base0 = L.capTop + Math.round(L.size * 0.729);
  lines.forEach((line, li) => {
    // line width with per-token fonts
    let lineW = 0;
    const widths = line.map((tok) => {
      ctx.font = tok.accent ? `${L.size}px LSansB, sans-serif` : `${L.size}px LSans, sans-serif`;
      const w = ctx.measureText(tok.t).width;
      lineW += w;
      return w;
    });
    ctx.font = `${L.size}px LSans, sans-serif`;
    const space = ctx.measureText(" ").width;
    lineW += space * (line.length - 1);
    let cx = align === "center" ? x0 + (hg.maxW - lineW) / 2 : align === "right" ? x0 + (hg.maxW - lineW) : x0;
    line.forEach((tok, ti) => {
      ctx.font = tok.accent ? `${L.size}px LSansB, sans-serif` : `${L.size}px LSans, sans-serif`;
      ctx.fillStyle = st.headlineColor || "#FFFFFF";
      ctx.fillText(tok.t, cx, base0 + li * L.pitch);
      cx += widths[ti] + space;
    });
  });
  ctx.restore();
}

async function tplReel(ctx, slide, accent, st, stale, omit) {
  const RH = REEL_H;
  // Pure black frame (measured) — bgColor stays the user's override.
  ctx.fillStyle = st.bgColor || "#000000";
  ctx.fillRect(0, 0, W, RH);
  const img = await loadMedia(slide.image, slide.mediaType);
  const avatarImg = await loadMedia(slide.image2, slide.mediaType2);
  if (stale && stale()) return;
  const L = reelLayout(ctx, slide, st);
  // Media: fixed x-lane (29 → 1050); height follows the clip's own
  // aspect at that width, like his renders (samples 832–861 tall).
  let mediaH = REEL_MEDIA_PH;
  if (img) {
    const iw = img.videoWidth || img.width;
    const ih = img.videoHeight || img.height;
    if (iw && ih) mediaH = reelMediaH(st, iw, ih);
  }
  const mediaY = reelMediaTop(L, mediaH);
  if (!omit) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(REEL_MEDIA_X, mediaY, REEL_MEDIA_W, mediaH);
    ctx.clip();
    coverDraw(ctx, img, REEL_MEDIA_X, mediaY, REEL_MEDIA_W, mediaH, st);
    ctx.restore();
  }
  drawReelHeader(ctx, slide, st, L.headerTop, avatarImg);
  // Headline rotates around its block centre (header stays put).
  const hg = headlineGeom(9, st);
  const hx9 = headlineXClamp(9, st);
  const rot = rotBegin(ctx, st.rotate || 0,
    hg.x + hx9 + hg.maxW / 2, L.capTop + L.blockH / 2);
  drawReelHeadline(ctx, slide, st, L);
  rotEnd(ctx, rot);
  if (L.sub) {
    // Studio extra (not in his format): plain line under the media.
    ctx.save();
    ctx.globalAlpha = (st.subOpacity ?? 85) / 100;
    ctx.font = `${L.sub.size}px LSans, sans-serif`;
    ctx.fillStyle = st.subColor || "#FFFFFF";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(L.sub.text, hg.x + hx9, mediaY + mediaH + 36 + L.sub.size);
    ctx.restore();
  }
}

// Fast paint for video EXPORT of a reel slide: everything in the reel
// frame is static except the media window, so the exporter renders the
// full slide ONCE as a base and per frame only repaints this media lane
// with the video element's current frame (same clip + coverDraw math as
// tplReel, so filters/zoom/focal/flip match the normal render exactly).
export function paintReelMediaFrame(ctx, slide, videoEl) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return false;
  const st = styleOf(slide);
  const L = reelLayout(ctx, slide, st);
  const mediaH = reelMediaH(st, videoEl.videoWidth, videoEl.videoHeight);
  const mediaY = reelMediaTop(L, mediaH);
  ctx.save();
  ctx.beginPath();
  ctx.rect(REEL_MEDIA_X, mediaY, REEL_MEDIA_W, mediaH);
  ctx.clip();
  coverDraw(ctx, videoEl, REEL_MEDIA_X, mediaY, REEL_MEDIA_W, mediaH, st);
  ctx.restore();
  return true;
}

// ---------- Template 10 — Card Reel (9:16) ----------
// MEASURED from 3 real @energisemotiv reels (frames extracted from the
// actual 1080×1920 MP4s — DAG8OlxyFJb, Df7unoiAWk9, DgDa8DYz7Sz; spec in
// ~/workspace/carousel-system/energisemotiv-reel-spec/spec.md):
//   background   pure black #000000 everywhere outside the card
//   media card   x 39→1040, y 540→1378 (≈1002×839, ≈1.19:1), corner
//                radius ≈100, NO border/stroke; footage centre-cropped
//                to fill. The card frame is LOCKED at this box (owner's
//                order): not draggable, not resizable — cardRect(10)
//                ignores cardX/cardY/cardScale and the radius is fixed.
//   watermark    small white mark ≈42×47, bottom-CENTRE of the card,
//                bottom edge ≈48 above the card's bottom edge, always on
// His reels' kinetic speech typography is an edit-time effect, NOT part
// of this frame template — the frame is only: black + card + watermark.
// The watermark is a Studio-editable slot: short text (default "RBZ")
// or an uploaded logo image, movable (wmX/wmY) and resizable (wmSize).
const CARDWM_BOTTOM_GAP = 48; // watermark bottom edge above the card's bottom

// Watermark geometry inside the card: centred horizontally on the card,
// bottom edge CARDWM_BOTTOM_GAP above the card's bottom, height wmSize;
// wmX/wmY are the user's drag offsets from that measured spot.
function cardWmGeom(cr, st) {
  const size = st.wmSize || 47;
  return {
    cx: cr.x + cr.w / 2 + (st.wmX || 0),
    bottom: cr.y + cr.h - CARDWM_BOTTOM_GAP + (st.wmY || 0),
    size,
  };
}

// Measure a Card Reel slide's geometry without painting (editor boxes).
export function measureCardReel(slide) {
  const st = styleOf(slide);
  const cr = cardRect(10, st);
  const g = cardWmGeom(cr, st);
  // Selection-box width estimate: the logo's aspect is unknown without
  // loading it (square assumed); text is measured for real.
  let w = g.size;
  if (!st.wmImage) {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d");
    ctx.font = `${g.size}px LSansB, sans-serif`;
    w = Math.max(40, ctx.measureText((st.wmText || "RBZ").trim() || "RBZ").width);
  }
  return { card: cr, wm: { ...g, top: g.bottom - g.size, w } };
}

function drawCardWatermark(ctx, slide, st, cr, wmImg) {
  if (st.wmShow === false) return;
  const g = cardWmGeom(cr, st);
  ctx.save();
  ctx.globalAlpha = (st.wmOpacity ?? 90) / 100;
  if (wmImg) {
    const iw = wmImg.videoWidth || wmImg.width;
    const ih = wmImg.videoHeight || wmImg.height;
    const h = g.size;
    const w = iw && ih ? (h * iw) / ih : h;
    ctx.drawImage(wmImg, g.cx - w / 2, g.bottom - h, w, h);
  } else {
    const text = (st.wmText || "RBZ").trim() || "RBZ";
    ctx.font = `${g.size}px LSansB, sans-serif`;
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "alphabetic";
    const w = ctx.measureText(text).width;
    ctx.fillText(text, g.cx - w / 2, g.bottom);
  }
  ctx.restore();
}

// Paint ONLY the card's media (rounded-corner clip + coverDraw) — shared
// by the full renderer and the video-export fast paint. The clip is what
// keeps the media inside the radius in PNG/JPG and video alike. The
// radius is LOCKED at the measured ≈100 (part of the fixed card frame).
const CARD10_RADIUS = 100;
function paintCardMedia(ctx, slide, st, cr, img) {
  const r = Math.max(0, Math.min(CARD10_RADIUS, cr.w / 2, cr.h / 2));
  ctx.save();
  roundRectPath(ctx, cr.x, cr.y, cr.w, cr.h, r);
  ctx.clip();
  coverDraw(ctx, img, cr.x, cr.y, cr.w, cr.h, st);
  ctx.restore();
}

async function tplCardReel(ctx, slide, accent, st, stale, omit) {
  // Pure black frame (measured) — bgColor stays the user's override.
  ctx.fillStyle = st.bgColor || "#000000";
  ctx.fillRect(0, 0, W, REEL_H);
  const img = await loadMedia(slide.image, slide.mediaType);
  const wmImg = st.wmImage ? await loadMedia(st.wmImage, "image") : null;
  if (stale && stale()) return;
  const cr = cardRect(10, st);
  paintCardMedia(ctx, slide, st, cr, omit ? BLANK : img);
  drawCardWatermark(ctx, slide, st, cr, wmImg);
}

// Fast paint for video EXPORT of a Card Reel slide: the black frame is
// static, so per frame only the card's media is repainted (same clip +
// coverDraw math as tplCardReel) and the watermark is redrawn on top —
// it sits INSIDE the card, so repainting the media alone would bury it.
export function paintCardMediaFrame(ctx, slide, videoEl, wmImg) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return false;
  const st = styleOf(slide);
  const cr = cardRect(10, st);
  paintCardMedia(ctx, slide, st, cr, videoEl);
  drawCardWatermark(ctx, slide, st, cr, wmImg || null);
  return true;
}

// ---------- Free elements (created by duplicating a native element) ----------
// Per-slide `elements` array, drawn ON TOP of the template in array order,
// inside the same render pass (the ghost-guard below covers them too).
// text:  { id, kind:"text", text, x, y, size, color, opacity, caps, fontFamily, maxW }
// image: { id, kind:"image", src, mediaType, shape:"circle"|"rect", cx, cy, w, h, corner, ring }

const ANTON_FONTS = HEADLINE_FONT_IDS;

function drawFreeTextPlain(ctx, el, text, shadow = 0) {
  ctx.save();
  if (shadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${shadow})`;
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
  }
  ctx.font = `${el.size}px ${el.fontFamily}, sans-serif`;
  ctx.fillStyle = el.color || "#FFFFFF";
  ctx.textBaseline = "alphabetic";
  const lhPx = el.size * (el.lh ?? 1.3);
  let y = el.y;
  for (const para of String(text || "").split(/\n/)) {
    if (!para.trim()) { y += lhPx * 0.6; continue; }
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > (el.maxW || 972) && line) {
        ctx.fillText(line, el.x, y + el.size);
        y += lhPx;
        line = w;
      } else line = test;
    }
    if (line) { ctx.fillText(line, el.x, y + el.size); y += lhPx; }
  }
  ctx.restore();
}

async function drawFree(ctx, slide, accent, stale) {
  const freeShadow = (styleOf(slide).shadowStrength ?? 65) / 100;
  for (const el of slide.elements || []) {
    if (el.kind === "text") {
      const text = el.caps ? String(el.text || "").toUpperCase() : String(el.text || "");
      ctx.save();
      ctx.globalAlpha = (el.opacity ?? 100) / 100;
      const fm = el.rotate ? measureFreeText(el) : null;
      const rotF = fm ? rotBegin(ctx, el.rotate, el.x + fm.w / 2, el.y + fm.h / 2) : false;
      if (ANTON_FONTS.includes(el.fontFamily || "Anton")) {
        antonHeadline(ctx, text, {
          x: el.x, y: el.y, maxW: el.maxW || 972, size: el.size, accent,
          color: el.color || "#FFFFFF", lh: el.lh ?? 1.06, align: "left", maxLines: 5,
          shadow: freeShadow, st: { fontFamily: el.fontFamily || "Anton", letterSpacing: 0 },
        });
      } else {
        drawFreeTextPlain(ctx, el, text, freeShadow);
      }
      rotEnd(ctx, rotF);
      ctx.restore();
    } else if (el.kind === "image") {
      const img = await loadMedia(el.src, el.mediaType);
      if (stale && stale()) return;
      if (!img) continue;
      if (el.shape === "circle") {
        const r = el.w / 2;
        ctx.save();
        if (el.ring) {
          ctx.beginPath();
          ctx.arc(el.cx, el.cy, r + 9, 0, Math.PI * 2);
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(el.cx, el.cy, r, 0, Math.PI * 2);
        ctx.clip();
        coverDraw(ctx, img, el.cx - r, el.cy - r, el.w, el.w, null);
        ctx.restore();
      } else {
        cardImage(ctx, img, el.cx - el.w / 2, el.cy - el.h / 2, el.w, el.h, el.corner ?? 28, null);
      }
    }
  }
}

// Measure a free text element's drawn box (editor hit-testing/selection).
export function measureFreeText(el) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const text = el.caps ? String(el.text || "").toUpperCase() : String(el.text || "");
  const maxW = el.maxW || 972;
  if (ANTON_FONTS.includes(el.fontFamily || "Anton")) {
    setAnton(ctx, el.size, { fontFamily: el.fontFamily || "Anton", letterSpacing: 0 });
    const lines = wrapTokens(ctx, tokens(text), maxW).slice(0, 5);
    const space = ctx.measureText(" ").width;
    const w = lines.reduce((m, l) => Math.max(m, l.reduce((a, t) => a + ctx.measureText(t.t).width, 0) + space * (l.length - 1)), 0);
    return { w: Math.max(w, 40), h: Math.max(lines.length, 1) * el.size * (el.lh ?? 1.06) };
  }
  ctx.font = `${el.size}px ${el.fontFamily}, sans-serif`;
  let lines = 0;
  let w = 0;
  for (const para of text.split(/\n/)) {
    if (!para.trim()) { lines += 0.6; continue; }
    let line = "";
    for (const wd of para.split(/\s+/).filter(Boolean)) {
      const test = line ? line + " " + wd : wd;
      if (ctx.measureText(test).width > maxW && line) { lines++; w = Math.max(w, ctx.measureText(line).width); line = wd; }
      else line = test;
    }
    if (line) { lines++; w = Math.max(w, ctx.measureText(line).width); }
  }
  return { w: Math.max(w, 40), h: Math.max(lines, 1) * el.size * (el.lh ?? 1.3) };
}

// Overlapping-render guard: renderSlide is async (font + image loads), and the
// editor fires it on every state change. Without this, an older render could
// resume after a newer one painted and draw its stale frame on top — the
// "ghost double headline" bug. Each canvas gets a sequence number; when a
// newer render starts on the same canvas, older renders abort at their next
// await point (stale() === true) and never paint again.
const renderSeq = new WeakMap();

// ---------- Template 13, Evolving X Post ----------
// Measured 2026-12-10 from @evolving.ai's Gaberil slide 2
// (2160x2700 download, halved to 1080x1350): content x 40..1020,
// watermark top-right y 8..70, avatar x38 y146 d65, name/handle
// beside it, post text first line top 245, pitch 43, paragraph
// gap +12, footer time top 1118, engagement top 1184, ~137px
// empty at the bottom. Painted on the owner's bg, no card.
async function tplEvolving(ctx, slide, accent, st, stale, omit) {
  const HH = ctx.canvas.height;
  ctx.fillStyle = st.bgColor || "#0B0F12";
  ctx.fillRect(0, 0, W, HH);
  const av = await loadMedia(slide.image2, slide.mediaType2);
  if (stale && stale()) return;
  const X = 40, maxW = 980;
  // Watermark pill top-right (own branding, on/off in editor)
  if (st.xWatermark !== false) {
    ctx.save();
    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
    ctx.font = "700 30px LSansB"; ctx.fillStyle = "#ffffff";
    ctx.fillText("The Algorithm AI", 1040, 38);
    ctx.font = "26px LSans"; ctx.fillStyle = "#8A94A6";
    ctx.fillText("@thealgorithm.ai", 1040, 72);
    ctx.fillStyle = "#4D8DFF";
    ctx.beginPath(); ctx.arc(772, 40, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.font = "800 30px LSansB"; ctx.textAlign = "center";
    ctx.fillText("A", 772, 50);
    ctx.restore();
  }
  // Header: avatar + name + handle
  ctx.save();
  ctx.beginPath(); ctx.arc(X + 32, 146 + 32, 32, 0, Math.PI * 2); ctx.clip();
  if (av) coverDraw(ctx, av, X, 146, 65, 65, {});
  else { ctx.fillStyle = "#1c2128"; ctx.fillRect(X, 146, 65, 65); }
  ctx.restore();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = "700 34px LSansB"; ctx.fillStyle = "#ffffff";
  const nameTxt = slide.xName || "";
  ctx.fillText(nameTxt, X + 80, 146 + 32);
  if (nameTxt && st.xVerified !== false) {
    const nw = ctx.measureText(nameTxt).width;
    const bx = X + 80 + nw + 22, by = 146 + 22;
    ctx.fillStyle = "#1D9BF0";
    ctx.beginPath(); ctx.arc(bx, by, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(bx - 5.5, by); ctx.lineTo(bx - 1.5, by + 4); ctx.lineTo(bx + 6, by - 4.5); ctx.stroke();
  }
  ctx.font = "30px LSans"; ctx.fillStyle = "#8A94A6";
  ctx.fillText(slide.xHandle || "", X + 80, 146 + 68);
  // Post text: measured 40px / pitch 43, auto-shrink only on overflow
  let size = st.xTextSize > 0 ? st.xTextSize : 40;
  let lines = [], pitch = 43;
  const footerOn = !!(slide.xTime || slide.xViews || slide.xLikes);
  const limit = footerOn ? 1090 : HH - 90;
  for (;;) {
    pitch = Math.round(size * 43 / 40);
    lines = xcWrap(slide.bodyText || "", `${size}px LSans`, maxW);
    const h = lines.reduce((s, l) => s + (l === "" ? pitch + 12 : pitch), 0);
    if (st.xTextSize > 0 || 245 + h <= limit || size <= 22) break;
    size -= 2;
  }
  ctx.font = `${size}px LSans`; ctx.fillStyle = "#ffffff";
  let y = 245 + (st.xTextY || 0);
  for (const line of lines) {
    if (line === "") { y += pitch + 12; continue; }
    ctx.fillText(line, X, y + Math.round(size * 0.75));
    y += pitch;
  }
  // Footer at measured spots
  if (footerOn) {
    ctx.font = "30px LSans"; ctx.fillStyle = "#8A94A6";
    const timeTxt = [slide.xTime, slide.xViews ? `${slide.xViews} Views` : ""].filter(Boolean).join("  ·  ");
    if (timeTxt) ctx.fillText(timeTxt, X, 1118 + 23);
    const stats = [["💬", slide.xReplies], ["🔁", slide.xReposts], ["♡", slide.xLikes], ["🔖", slide.xBookmarks]].filter(([, v]) => v);
    stats.forEach(([icon, v], i) => ctx.fillText(`${icon} ${v}`, X + i * 245, 1184 + 29));
  }
}

// ---------- Template 14, Prompt Slide ----------
// Measured 2026-12-11 from @godofprompt slides (1080x1350) + the
// owner-approved sample (ig-godofprompt/sample-slide.jpg): grey
// #333333 grain bg, slide number top-left, accent label, extra-bold
// ALL-CAPS headline, bold sub-line, prompt card (#2B2B2B shell,
// #1A1A1A inner, bold monospace, [bracketed] parts in accent),
// footer logo+name left / "Save this" right. Their gold is swapped
// for Algorithm Blue via style.accentCustom (editable).
// Owner rule 2026-12-11: "Text boro hoile jeno line bhenge na jay" —
// every text block word-wraps inside the margins and auto-shrinks
// (headline to <=2 lines, sub to <=2 lines, prompt to the card's
// inner height) so bigger slider sizes / longer text never overflow
// or break mid-word (a single word wider than the line is the only
// case split by character).
let psGrainTile = null;
function psGrain(ctx, w, h) {
  if (typeof document === "undefined") return;
  if (!psGrainTile) {
    const t = document.createElement("canvas");
    t.width = 256; t.height = 256;
    const tc = t.getContext("2d");
    const img = tc.createImageData(256, 256);
    let seed = 7;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const v = seed % 256;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 14;
    }
    tc.putImageData(img, 0, 0);
    psGrainTile = t;
  }
  ctx.save();
  ctx.fillStyle = ctx.createPattern(psGrainTile, "repeat");
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
// Word-wrap with per-word accent flags ([...] spans). Returns lines
// of {t, accent} tokens; never breaks a word unless the word alone
// is wider than maxW.
function psWrap(ctx, text, maxW) {
  const words = [];
  let inBracket = false;
  for (const para of String(text || "").split("\n")) {
    if (!para.trim()) { words.push(null); continue; }
    for (const raw of para.split(/\s+/).filter(Boolean)) {
      const starts = raw.includes("[");
      const accent = inBracket || starts;
      if (starts && !raw.includes("]")) inBracket = true;
      if (raw.includes("]")) inBracket = false;
      words.push({ t: raw, accent });
    }
  }
  const space = ctx.measureText(" ").width;
  const lines = [];
  let cur = [], curW = 0;
  const push = () => { if (cur.length) lines.push(cur); cur = []; curW = 0; };
  for (const w of words) {
    if (!w) { push(); lines.push([]); continue; }
    let parts = [w];
    if (ctx.measureText(w.t).width > maxW) {
      parts = [];
      let chunk = "";
      for (const ch of w.t) {
        if (chunk && ctx.measureText(chunk + ch).width > maxW) { parts.push({ t: chunk, accent: w.accent }); chunk = ch; }
        else chunk += ch;
      }
      if (chunk) parts.push({ t: chunk, accent: w.accent });
    }
    for (const p of parts) {
      const pw = ctx.measureText(p.t).width;
      const add = cur.length ? pw + space : pw;
      if (cur.length && curW + add > maxW) { push(); cur = [p]; curW = pw; }
      else { cur.push(p); curW += add; }
    }
  }
  push();
  return lines;
}
// Fit a block: shrink from startSize until lines <= maxLines (and,
// when maxH given, lines*pitch <= maxH). Returns {size, lines, pitch}.
function psFit(ctx, text, fontOf, startSize, minSize, maxW, maxLines, pitchOf, maxH = 0) {
  let size = startSize, lines = [], pitch = pitchOf(size);
  for (;;) {
    ctx.font = fontOf(size);
    lines = psWrap(ctx, text, maxW);
    pitch = pitchOf(size);
    const okLines = !maxLines || lines.length <= maxLines;
    const okH = !maxH || lines.length * pitch <= maxH;
    if ((okLines && okH) || size <= minSize) break;
    size -= 2;
  }
  return { size, lines, pitch };
}
function psPaintLines(ctx, lines, x, top, size, pitch, color, accent) {
  const space = ctx.measureText(" ").width;
  lines.forEach((line, li) => {
    let cx = x;
    const baseY = top + Math.round(size * 0.82) + li * pitch;
    for (const tok of line) {
      ctx.fillStyle = tok.accent ? accent : color;
      ctx.fillText(tok.t, cx, baseY);
      cx += ctx.measureText(tok.t).width + space;
    }
  });
}
async function tplPromptSlide(ctx, slide, accent, st, stale, omit) {
  const HH = ctx.canvas.height;
  ctx.fillStyle = st.bgColor || "#333333";
  ctx.fillRect(0, 0, W, HH);
  if (st.psGrain !== false) psGrain(ctx, W, HH);
  const X = 66, maxW = W - X * 2; // 948, measured margins
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  try { ctx.letterSpacing = "0px"; } catch {}
  // Slide number
  if (st.psNumShow !== false && (slide.psNum || "").trim()) {
    let s = 34;
    ctx.font = `800 ${s}px Inter`;
    while (s > 18 && ctx.measureText(slide.psNum).width > maxW) { s -= 2; ctx.font = `800 ${s}px Inter`; }
    ctx.fillStyle = "#ffffff";
    ctx.fillText(slide.psNum, X, 62 + Math.round(s * 0.82));
  }
  let y = 220 + (st.psOffsetY || 0); // label top (measured) + user up/down adjust
  if (st.psLabelShow !== false && (slide.psLabel || "").trim()) {
    let s = 34;
    ctx.font = `800 ${s}px Inter`;
    while (s > 16 && ctx.measureText(slide.psLabel).width > maxW) { s -= 2; ctx.font = `800 ${s}px Inter`; }
    ctx.fillStyle = accent;
    ctx.fillText(slide.psLabel, X, y + (st.psLabelOffsetY || 0) + Math.round(s * 0.82));
    y += 52;
  }
  // Headline: extra-bold caps, <=2 lines via auto-shrink
  const headText = (slide.headline || "").trim();
  if (headText) {
    const start = st.headlineSize > 0 ? st.headlineSize : 66;
    const fit = psFit(ctx, headText.toUpperCase(), (s) => `800 ${s}px Inter`, start, 26, maxW, 2, (s) => Math.round(s * 1.21));
    ctx.font = `800 ${fit.size}px Inter`;
    psPaintLines(ctx, fit.lines, X, y, fit.size, fit.pitch, "#ffffff", accent);
    y += fit.lines.length * fit.pitch + 18;
  }
  // Sub-line: bold, <=2 lines via auto-shrink
  const subText = (slide.subheadline || "").trim();
  if (subText) {
    const fit = psFit(ctx, subText, (s) => `700 ${s}px Inter`, st.psSubSize > 0 ? st.psSubSize : 40, 24, maxW, 3, (s) => Math.round(s * 1.35));
    ctx.font = `700 ${fit.size}px Inter`;
    psPaintLines(ctx, fit.lines, X, y, fit.size, fit.pitch, "#ffffff", accent);
    y += fit.lines.length * fit.pitch;
  }
  // Prompt card: box height hugs the text (short prompt = short box).
  // Card top flows under the sub-line; bottom grows with the wrapped text
  // and only stops at the footer limit, where font shrink takes over.
  const cardTop = Math.min(y + 34, 820);
  const cardMaxBottom = 1212; // above footer row (1246)
  const hasCardLabel = !!(slide.psCardLabel || "").trim();
  const innerTop = cardTop + 16 + (hasCardLabel ? 56 : 0);
  const innerX = X + 14, innerW = maxW - 28;
  const promptText = (slide.bodyText || "").trim();
  const padX = 30, padTop = 26, padBot = 28;
  let fit = null;
  if (promptText) {
    const availH = cardMaxBottom - 16 - innerTop - padTop - padBot;
    const start = st.psPromptSize > 0 ? st.psPromptSize : 32;
    fit = psFit(ctx, promptText, (s) => `700 ${s}px MonoB`, start, 15, innerW - padX * 2, 0, (s) => Math.round(s * 1.48), availH);
  }
  const textH = fit ? (fit.lines.length - 1) * fit.pitch + fit.size : 0;
  const innerBottom = Math.min(innerTop + padTop + textH + padBot, cardMaxBottom - 16);
  const cardBottom = innerBottom + 16;
  roundRectPath(ctx, X - 6, cardTop, maxW + 12, cardBottom - cardTop, 22);
  ctx.fillStyle = "#2B2B2B"; ctx.fill();
  if (hasCardLabel) {
    let s = 28;
    ctx.font = `600 ${s}px Inter`;
    while (s > 16 && ctx.measureText(slide.psCardLabel).width > maxW - 48) { s -= 2; ctx.font = `600 ${s}px Inter`; }
    ctx.fillStyle = "#AAAAAA";
    ctx.fillText(slide.psCardLabel, X + 24, cardTop + 16 + Math.round(s * 0.82));
  }
  roundRectPath(ctx, innerX, innerTop, innerW, innerBottom - innerTop, 18);
  ctx.fillStyle = "#1A1A1A"; ctx.fill();
  if (fit) {
    ctx.font = `700 ${fit.size}px MonoB`;
    psPaintLines(ctx, fit.lines, innerX + padX, innerTop + padTop, fit.size, fit.pitch, "#F0F0F0", accent);
  }
  // Footer
  const footY = 1246;
  if (st.psFooterShow !== false) {
    ctx.fillStyle = "#0A0A0A";
    ctx.beginPath(); ctx.arc(X + 26, footY + 26, 26, 0, Math.PI * 2); ctx.fill();
    ctx.font = "700 26px MonoB"; ctx.fillStyle = accent;
    ctx.fillText(">_", X + 12, footY + 35);
    const name = slide.psFooterName ?? "The Algorithm AI · ";
    const acc = slide.psFooterAccent ?? "more in the newsletter";
    const saveW = st.psSaveShow !== false && (slide.psSave || "").trim() ? 170 : 0;
    let s = 30;
    ctx.font = `700 ${s}px Inter`;
    while (s > 16 && ctx.measureText(name + acc).width > maxW - 66 - saveW) { s -= 2; ctx.font = `700 ${s}px Inter`; }
    ctx.fillStyle = "#ffffff";
    ctx.fillText(name, X + 66, footY + 10 + Math.round(s * 0.82));
    ctx.fillStyle = accent;
    ctx.fillText(acc, X + 66 + ctx.measureText(name).width, footY + 10 + Math.round(s * 0.82));
  }
  if (st.psSaveShow !== false && (slide.psSave || "").trim()) {
    let s = 30;
    ctx.font = `600 ${s}px Inter`;
    while (s > 16 && ctx.measureText(slide.psSave).width > 300) { s -= 2; ctx.font = `600 ${s}px Inter`; }
    ctx.fillStyle = "#AAAAAA"; ctx.textAlign = "right";
    ctx.fillText(slide.psSave, W - X, footY + 10 + Math.round(s * 0.82));
    ctx.textAlign = "left";
  }
  ctx.restore();
}

// Template 15 Quote Card — Dan Koe style, measured 2026-12-11 from the
// owner's screenshot (card 921x1154 in the shot = 4:5, scale x1.1726 to
// 1080x1350): avatar d125@x66,top+118 -> d147@x77,top138; name x222 ->
// 260, cap-height 34 -> 56px bold; tick 36 -> 42; username x220,top+193
// -> 258/226, ~48px, grey #878787; body x70 -> 82 margin, right edge
// 835 -> maxW 898, font ~59 -> 69px, line pitch 74.5 -> 87 (1.26),
// first line top+311 -> 365. Background is Sujon's locked #0B0F12
// (never green); header is photo + name + blue tick + @handle ONLY —
// no tagline under the name, ever (owner order 2026-12-11).
async function tplQuoteCard(ctx, slide, accent, st, stale, omit) {
  const HH = ctx.canvas.height;
  ctx.fillStyle = st.qcBg || "#0B0F12";
  ctx.fillRect(0, 0, W, HH);
  const avatarEl = await loadMedia(slide.image2 || "/demo/quotecard-avatar.jpg", "image");
  if (stale()) return;
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  try { ctx.letterSpacing = "0px"; } catch {}
  // Avatar (measured d147 at x77,y138)
  const AX = 77, AY = 138, AD = 147;
  ctx.save();
  ctx.beginPath();
  ctx.arc(AX + AD / 2, AY + AD / 2, AD / 2, 0, Math.PI * 2);
  ctx.clip();
  if (avatarEl) coverDraw(ctx, avatarEl, AX, AY, AD, AD, {});
  else { ctx.fillStyle = "#1c2128"; ctx.fillRect(AX, AY, AD, AD); }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(AX + AD / 2, AY + AD / 2, AD / 2 - 1, 0, Math.PI * 2); ctx.stroke();
  // Name + blue tick (measured name x260, 56px bold, cap top y169)
  const name = (slide.xName || "Md Sujon Islam").trim();
  const NX = 260;
  let ns = 56;
  ctx.font = `700 ${ns}px Inter`;
  while (ns > 28 && NX + ctx.measureText(name).width + 64 > W - 82) { ns -= 2; ctx.font = `700 ${ns}px Inter`; }
  ctx.fillStyle = "#ffffff";
  const nameBase = 169 + Math.round(ns * 0.72);
  ctx.fillText(name, NX, nameBase);
  if (st.xVerified !== false && name) {
    const cx = NX + ctx.measureText(name).width + 32, cy = 169 + Math.round(ns * 0.36), R = 21;
    ctx.fillStyle = "#1D9BF0";
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const ang = (i * Math.PI) / 12, r = i % 2 === 0 ? R : R * 0.82;
      const px = cx + r * Math.cos(ang), py = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(cx - 9, cy); ctx.lineTo(cx - 3, cy + 7); ctx.lineTo(cx + 10, cy - 8); ctx.stroke();
  }
  // Username (measured x258, top y226, ~48px, grey)
  const handle = (slide.xHandle || "@sujonnext").trim();
  if (handle) {
    let hs = 48;
    ctx.font = `400 ${hs}px Inter`;
    while (hs > 24 && NX + ctx.measureText(handle).width > W - 82) { hs -= 2; ctx.font = `400 ${hs}px Inter`; }
    ctx.fillStyle = "#878787";
    ctx.fillText(handle, NX, 226 + Math.round(hs * 0.72));
  }
  // Optional bio (owner-typed only, hidden when empty — never invented).
  // Dan's card has none; when Sujon fills it, it sits under the username
  // and pushes the body down by its own height.
  let bioH = 0;
  const bio = (slide.qcBio || "").trim();
  if (bio) {
    const bioLines = xcWrap(bio, "400 40px Inter", W - NX - 82).slice(0, 2);
    ctx.font = "400 40px Inter";
    ctx.fillStyle = "#c9d1d9";
    bioLines.forEach((line, i) => ctx.fillText(line, NX, 292 + Math.round(40 * 0.72) + i * 50));
    bioH = bioLines.length * 50 + 14;
  }
  // Body (measured x82, maxW 898, first line top y365, 69px, pitch 1.26).
  // Auto-shrink from the measured size (or the manual size) until the
  // whole text fits above y1230; paragraph breaks are preserved.
  const text = (slide.bodyText || "").trim();
  if (text) {
    const X = 82, maxW = 898, top = 365 + bioH + (st.qcTextY || 0), bottom = 1230;
    const lh = st.qcLineHeight > 0 ? st.qcLineHeight : 1.26;
    let size = st.qcTextSize > 0 ? st.qcTextSize : 69;
    let lines = [], pitch = Math.round(size * lh);
    const heightOf = (ls, p) => ls.reduce((a, l) => a + (l ? p : Math.round(p * 0.55)), 0);
    for (;;) {
      lines = xcWrap(text, `400 ${size}px Inter`, maxW);
      pitch = Math.round(size * lh);
      if (top + heightOf(lines, pitch) <= bottom || size <= 30) break;
      size -= 2;
    }
    ctx.font = `400 ${size}px Inter`;
    ctx.fillStyle = "#ffffff";
    let y = top;
    for (const line of lines) {
      if (line) ctx.fillText(line, X, y + Math.round(size * 0.72));
      y += line ? pitch : Math.round(pitch * 0.55);
    }
  }
  ctx.restore();
}


// Template 16 Video Cover — godofprompt carousel cover slide, measured
// 2026-12-13 from the actual slide frames (1080x1350): full-bleed
// video/image, bottom fade to solid black (fade starts ~y750, solid by
// ~y950), slide number top-left (x48,y~55, ~26px), logo badge rounded
// square ~120px radius ~28 at right (margin 48, top ~y470), headline
// Inter bold ~54px/1.18 left at x48 from ~y900, accent line bold ~50px
// under it, footer handle bottom-left + SWIPE bottom-right (~y1285).
// Sujon's username + Algorithm Blue replace their handle/gold/badge
// orange; EVERYTHING is editable, badge logo replaceable via image2.
async function tplVideoCover(ctx, slide, accent, st, stale, omit) {
  const HH = ctx.canvas.height;
  const img = await loadMedia(slide.image, slide.mediaType);
  const badgeImg = slide.image2 ? await loadMedia(slide.image2, "image") : null;
  if (stale && stale()) return;
  if (!omit) {
    ctx.fillStyle = st.bgColor || "#000000";
    ctx.fillRect(0, 0, W, HH);
    if (img) coverDraw(ctx, img, 0, 0, W, HH, st);
    else { ctx.fillStyle = "#22304D"; ctx.fillRect(0, 0, W, HH); }
  }
  // Bottom fade into black (painted over the video; on the server
  // overlay this is what darkens the video's lower band).
  const solidY = 950;
  const fadeH = Math.max(0, Math.min(900, st.vcGradientH ?? 200));
  const strength = Math.max(0, Math.min(100, st.vcGradientStrength ?? 100)) / 100;
  if (strength > 0) {
    const g = ctx.createLinearGradient(0, solidY - fadeH, 0, solidY);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, solidY - fadeH, W, fadeH);
    ctx.fillStyle = `rgba(0,0,0,${strength})`;
    ctx.fillRect(0, solidY, W, HH - solidY);
  }
  const X = 48, maxW = W - X * 2;
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  try { ctx.letterSpacing = "0px"; } catch {}
  // Slide number (measured x48, ~26px, top ~y55)
  if (st.vcNumShow !== false && (slide.vcNum || "").trim()) {
    let s = 26;
    ctx.font = `600 ${s}px MonoB`;
    while (s > 14 && ctx.measureText(slide.vcNum).width > maxW) { s -= 2; ctx.font = `600 ${s}px MonoB`; }
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(slide.vcNum, X, 55 + Math.round(s * 0.82));
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  }
  // Logo badge (measured ~120px, radius ~28, right margin 48, top ~470)
  if (st.vcBadgeShow !== false) {
    const bs = Math.max(40, Math.min(320, st.vcBadgeSize || 120));
    const bx = W - 48 - bs;
    const by = Math.max(0, Math.min(HH - bs, st.vcBadgeY ?? 470));
    const br = Math.round(bs * 0.23);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 4;
    roundRectPath(ctx, bx, by, bs, bs, br);
    ctx.fillStyle = st.vcBadgeColor || "#4D8DFF";
    ctx.fill();
    ctx.restore();
    if (badgeImg) {
      ctx.save();
      roundRectPath(ctx, bx, by, bs, bs, br);
      ctx.clip();
      coverDraw(ctx, badgeImg, bx, by, bs, bs, {});
      ctx.restore();
    } else if ((slide.vcBadgeText || "").trim()) {
      let s = Math.round(bs * 0.52);
      ctx.font = `800 ${s}px Inter`;
      while (s > 16 && ctx.measureText(slide.vcBadgeText).width > bs - 18) { s -= 2; ctx.font = `800 ${s}px Inter`; }
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
      ctx.fillText(slide.vcBadgeText, bx + bs / 2, by + bs / 2 + Math.round(s * 0.36));
      ctx.textAlign = "left";
    } else {
      // Default mark: white asterisk (own glyph, not Claude's logo)
      const cx = bx + bs / 2, cy = by + bs / 2, r = bs * 0.30;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(5, bs * 0.085);
      ctx.lineCap = "round";
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        ctx.beginPath();
        ctx.moveTo(cx - r * Math.cos(a), cy - r * Math.sin(a));
        ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        ctx.stroke();
      }
    }
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 3;
    roundRectPath(ctx, bx + 1.5, by + 1.5, bs - 3, bs - 3, br);
    ctx.stroke();
  }
  // Headline (measured Inter bold ~54px, pitch 1.18, from ~y900).
  // Auto-shrink keeps it inside the black band above the accent line.
  const headText = (slide.headline || "").trim();
  let textBottom = 900;
  if (headText) {
    const start = st.headlineSize > 0 ? st.headlineSize : 54;
    const lh = st.lineHeight > 0 ? st.lineHeight : 1.18;
    const fit = psFit(ctx, headText, (s) => `700 ${s}px Inter`, start, 24, maxW, 4, (s) => Math.round(s * lh), 212);
    ctx.font = `700 ${fit.size}px Inter`;
    psPaintLines(ctx, fit.lines, X, 900 + (st.headlineY || 0), fit.size, fit.pitch, st.headlineColor || "#ffffff", accent);
    textBottom = 900 + (st.headlineY || 0) + (fit.lines.length - 1) * fit.pitch + fit.size;
  }
  // Accent line (measured bold ~50px, their gold -> Algorithm Blue)
  if (st.vcAccentShow !== false && (slide.vcAccent || "").trim()) {
    let s = Math.max(20, Math.min(90, st.vcAccentSize || 50));
    ctx.font = `800 ${s}px Inter`;
    while (s > 18 && ctx.measureText(slide.vcAccent).width > maxW) { s -= 2; ctx.font = `800 ${s}px Inter`; }
    ctx.fillStyle = accent;
    ctx.fillText(slide.vcAccent, X, textBottom + 26 + Math.round(s * 0.82));
  }
  // Footer (measured baseline ~y1285; handle left, SWIPE right)
  const footBase = HH - 65;
  if (st.vcHandleShow !== false && (slide.vcHandle || "").trim()) {
    let s = 30;
    ctx.font = `600 ${s}px Inter`;
    while (s > 16 && ctx.measureText(slide.vcHandle).width > maxW - 240) { s -= 2; ctx.font = `600 ${s}px Inter`; }
    ctx.fillStyle = "#ffffff";
    ctx.fillText(slide.vcHandle, X, footBase);
  }
  if (st.vcSwipeShow !== false && (slide.vcSwipe || "").trim()) {
    let s = 32;
    ctx.font = `800 ${s}px Inter`;
    while (s > 16 && ctx.measureText(slide.vcSwipe).width > 320) { s -= 2; ctx.font = `800 ${s}px Inter`; }
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "right";
    ctx.fillText(slide.vcSwipe, W - X, footBase);
    ctx.textAlign = "left";
  }
  ctx.restore();
}

export async function renderSlide(canvas, slide, accentKey = "blue", opts = {}) {
  const my = (renderSeq.get(canvas) || 0) + 1;
  renderSeq.set(canvas, my);
  const stale = () => renderSeq.get(canvas) !== my;
  await ensureFonts();
  if (stale()) return canvas;
  const st = styleOf(slide);
  const accent = accentOf(slide, accentKey);
  const cs = canvasSize(slide.template, st);
  canvas.width = cs.w;
  canvas.height = cs.h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, cs.w, cs.h);
  const omit = !!opts.omitMainMedia;
  switch (Number(slide.template)) {
    case 2: await tplCoverGol(ctx, slide, accent, st, stale, omit); break;
    case 3: await tplNews(ctx, slide, accent, st, stale, omit); break;
    case 4: await tplMedia(ctx, slide, accent, st, stale, omit); break;
    case 5: await tplText(ctx, slide, accent, st, stale, omit); break;
    case 6: await tplRoundup(ctx, slide, accent, st, stale); break;
    case 7: await tplEndCard(ctx, slide, accent, st, stale, omit); break;
    case 8: await tplTextOnly(ctx, slide, accent, st, stale); break;
    case 9: await tplReel(ctx, slide, accent, st, stale, omit); break;
    case 10: await tplCardReel(ctx, slide, accent, st, stale, omit); break;
    case 11: await tplVideoBand(ctx, slide, accent, st, stale, omit); break;
    case 12: await tplTricks(ctx, slide, accent, st, stale, omit); break;
    case 13: await tplEvolving(ctx, slide, accent, st, stale, omit); break;
    case 14: await tplPromptSlide(ctx, slide, accent, st, stale, omit); break;
    case 15: await tplQuoteCard(ctx, slide, accent, st, stale, omit); break;
    case 16: await tplVideoCover(ctx, slide, accent, st, stale, omit); break;
    default: await tplCover(ctx, slide, accent, st, stale, omit);
  }
  if (stale()) return canvas;
  await drawFree(ctx, slide, accent, stale);
  return canvas;
}

// ---------- Server video export (render worker) ----------
// Geometry of the MAIN media window for the server-side video render:
// the worker cover-fits the source video into `rect` on a canvas of
// `canvas` size, then lays the overlay PNG (renderSlide with
// omitMainMedia + a destination-out punch of the window) on top.
// `punch` tells the editor which area of the overlay to knock out:
//   "none"  — nothing painted under the media (covers), overlay is ready
//   "rect"  — plain rectangle (end card photo band, reel media lane)
//   "round" — rounded rect (media cards); `inset` keeps cardImage's
//             stroke (templates 3/4/5) outside the punched area
// `watermark: true` (Card Reel) — the punch erases the in-card
// watermark; repaint it with paintCardWatermark after punching.
// Returns null for templates whose main slot never paints media (6, 8)
// or when the reel lane height can't be measured (no video dims yet).
export function videoWindow(slide, videoEl) {
  const st = styleOf(slide);
  const t = Number(slide.template);
  const cs = canvasSize(t, st);
  const base = { canvas: cs };
  if (t === 1 || t === 2 || t === 16) {
    return { ...base, rect: { x: 0, y: 0, w: cs.w, h: cs.h }, punch: "none", radius: 0, inset: 0 };
  }
  if (t === 3 || t === 4 || t === 5) {
    const r = cardRect(t, st);
    if (!r) return null;
    return { ...base, rect: r, punch: "round", radius: st.cardRadius || 28, inset: 4 };
  }
  if (t === 7 || t === 11) {
    const g = measureEndCard(slide);
    return { ...base, rect: { x: 0, y: 0, w: cs.w, h: g.PH }, punch: "rect", radius: 0, inset: 0 };
  }
  if (t === 12) {
    if (st.preset === "empire") {
      // Image-first preset: the photo band IS the slide (a still
      // downloads as PNG straight from the canvas). No server media
      // window — a video in this preset exports via the phone bake,
      // which paints the real frames through this same layout.
      return null;
    }
    if (st.preset === "xcard") {
      const L = xcardLayout(slide, videoEl?.videoWidth || 0, videoEl?.videoHeight || 0);
      if (!L.media.h) return null;
      return { ...base, rect: { x: L.media.x, y: L.media.y, w: L.media.w, h: L.media.h }, punch: "round", radius: L.media.r, inset: 0 };
    }
    if (st.preset === "double") {
      const d2 = mediaDimsSync(slide.image2, slide.mediaType2);
      const L = doubleLayout(slide, videoEl?.videoWidth || 0, videoEl?.videoHeight || 0, d2.w, d2.h);
      return { ...base, rect: { x: L.media1.x, y: L.media1.y, w: L.media1.w, h: L.media1.h }, punch: "round", radius: L.media1.r, inset: 0 };
    }
    if (st.preset === "dcard") {
      if (st.card1 === false || !slide.image) return null;
      const d2 = mediaDimsSync(slide.image4, slide.mediaType4);
      const L = doubleCardLayout(slide, videoEl?.videoWidth || 0, videoEl?.videoHeight || 0, d2.w, d2.h);
      if (!L.c1 || !L.c1.media.h) return null;
      return { ...base, rect: { x: L.c1.media.x, y: L.c1.media.y, w: L.c1.media.w, h: L.c1.media.h }, punch: "round", radius: L.c1.media.r, inset: 0 };
    }
    // Fixed frame (locked by design) — the rounded window is punched
    // out of the overlay, the video shows through it on the server.
    const FR = tricksRect(cs.h, videoEl?.videoWidth || 0, videoEl?.videoHeight || 0, st);
    return { ...base, rect: { x: FR.x, y: FR.y, w: FR.w, h: FR.h }, punch: "round", radius: FR.r, inset: 0 };
  }
  if (t === 9) {
    if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return null;
    const c = document.createElement("canvas");
    const L = reelLayout(c.getContext("2d"), slide, st);
    const mediaH = reelMediaH(st, videoEl.videoWidth, videoEl.videoHeight);
    const mediaY = reelMediaTop(L, mediaH);
    return { ...base, rect: { x: REEL_MEDIA_X, y: mediaY, w: REEL_MEDIA_W, h: mediaH }, punch: "rect", radius: 0, inset: 0 };
  }
  if (t === 10) {
    const r = cardRect(10, st);
    return { ...base, rect: r, punch: "round", radius: CARD10_RADIUS, inset: 0, watermark: true };
  }
  return null;
}

// Repaint ONLY the Card Reel watermark (after the overlay punch erased
// it — it lives inside the media card). No-op for other templates.
export async function paintCardWatermark(ctx, slide) {
  const st = styleOf(slide);
  const cr = cardRect(10, st);
  if (!cr) return;
  const wmImg = st.wmImage ? await loadMedia(st.wmImage, "image") : null;
  drawCardWatermark(ctx, slide, st, cr, wmImg);
}
