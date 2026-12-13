"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Shell from "@/components/Shell";
import { TEMPLATES, blankSlide, demoSlides, defaultStyle, styleOf, endCardSlide } from "@/lib/templates";
import { renderSlide, paintReelMediaFrame, paintCardMediaFrame, ensureFonts, measureCover, coverShadeTop, measureEndCard, measureReel, measureCardReel, measureNews, measureTextOnly, headlineXClamp, reelMediaTop, reelMediaH, canvasSize, insetCenter, cardRect, getVideoEl, loadMedia, measureFreeText, mediaKey, headlineGeom, HEADLINE_FONT_IDS, videoWindow, paintCardWatermark, measureTricks, TRICKS_RECT, tricksRect, measureXCard, measureDouble, measureDoubleCard, measureEmpire, mediaDimsSync } from "@/lib/render";
import { makeZip, canvasToBytes } from "@/lib/zip";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Template 15 Quote Card profile (name/username/bio/photo) is PERSISTENT:
// once Sujon replaces a field in the editor it is saved to localStorage
// and pre-filled every time the template opens — he never re-enters it
// (owner order 2026-12-11).
const QC_PROFILE_KEY = "quotecard-profile-v1";
function loadQcProfile() {
  try { return JSON.parse(localStorage.getItem(QC_PROFILE_KEY) || "null") || {}; } catch { return {}; }
}
function saveQcProfile(patch) {
  try { localStorage.setItem(QC_PROFILE_KEY, JSON.stringify({ ...loadQcProfile(), ...patch })); } catch {}
}
function applyQcProfile(slide) {
  const p = loadQcProfile();
  if (p.name) slide.xName = p.name;
  if (p.handle) slide.xHandle = p.handle;
  if (p.bio != null) slide.qcBio = p.bio;
  if (p.photo) slide.image2 = p.photo;
  return slide;
}
const ELNAMES = { photo: "Photo", headline: "Headline", handle: "Handle Line", inset: "Gol Chobi", card: "Media Card", body: "Body Text", cta: "CTA", watermark: "Watermark", quote: "Quote Mark", wordmark: "Wordmark", attribution: "Attribution" };

function Thumb({ slide, accent, active, onClick, menuOpen, onMenuToggle, onDup, onDel, onDownloadOne, n, card = false, onMoveLeft, onMoveRight }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) renderSlide(ref.current, slide, accent);
  }, [slide, accent]);
  const dims = canvasSize(slide?.template, slide ? styleOf(slide) : undefined);
  const isReel = dims.h > dims.w * 1.3;
  return (
    <span className={`thumbwrap${card ? " slidecardwrap" : ""}`}>
      <button className={`thumb${active ? " active" : ""}`} onClick={onClick} aria-label="slide"
        style={isReel ? (card ? { aspectRatio: "9/16" } : { width: 37 }) : undefined}>
        <canvas ref={ref} width={dims.w} height={dims.h} />
      </button>
      {n != null && <span className="thumbnum">{n}</span>}
      <button className="thumbdots" aria-label="Slide menu"
        onClick={(e) => { e.stopPropagation(); onMenuToggle(); }}>⋯</button>
      {menuOpen && (<>
        <span className="menu-backdrop" onClick={onMenuToggle} />
        <span className="thumbmenu">
          <button onClick={onDup}>Duplicate slide</button>
          <button onClick={onDownloadOne}>Download this slide</button>
          {onMoveLeft && <button onClick={onMoveLeft}>Move left</button>}
          {onMoveRight && <button onClick={onMoveRight}>Move right</button>}
          <button className="danger" onClick={onDel}>Delete slide</button>
        </span>
      </>)}
    </span>
  );
}

function DlThumb({ slide, accent, n, on, onClick, badge }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) renderSlide(ref.current, slide, accent);
  }, [slide, accent]);
  const dims = canvasSize(slide?.template, slide ? styleOf(slide) : undefined);
  return (
    <button type="button" className={`dl-thumb${on ? " on" : ""}`} onClick={onClick} aria-label={`slide ${n}`}>
      <canvas ref={ref} width={dims.w} height={dims.h} />
      <span className="n">{n}</span>
      {badge && <span className="vidtag">VIDEO</span>}
      {on && <span className="tick">✓</span>}
    </button>
  );
}

function NumSlider({ label, min, max, step, value, onChange, display }) {
  const dec = (String(step).split(".")[1] || "").length;
  const clean = (v) => Number(Math.min(max, Math.max(min, v)).toFixed(dec));
  // The number box keeps a LOCAL draft while it is focused: it used to be
  // fully controlled and clamped on EVERY keystroke, so typing a
  // multi-digit value into any field with min > 0 was impossible (type
  // "41" into Body size, min 28: "4" clamped to 28, then "1" made "281"
  // → clamped to 60). The draft commits (clamped) on blur / Enter.
  const [draft, setDraft] = useState(null);
  const commit = () => {
    if (draft === null) return;
    const v = parseFloat(draft);
    setDraft(null);
    if (!Number.isNaN(v)) onChange(clean(v));
  };
  return (
    <div className="srow">
      <label>{label}</label>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(clean(Number(e.target.value)))} />
      <input className="numin" type="number" min={min} max={max} step={step}
        value={draft !== null ? draft : value}
        onFocus={(e) => { setDraft(String(value)); e.target.select(); }}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v) && v >= min && v <= max) onChange(clean(v));
        }}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      {display !== undefined && <span className="val">{display}</span>}
    </div>
  );
}

function FieldBtns({ inputRef, text, id, copied, setCopied }) {
  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(text || "");
    } catch {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
        try { document.execCommand("copy"); } catch {}
      }
    }
    setCopied(id);
    setTimeout(() => setCopied((c) => (c === id ? "" : c)), 1600);
  };
  return (
    <span className="fieldbtns">
      <button type="button" className="btn small" onClick={() => { inputRef.current?.focus(); inputRef.current?.select(); }}>Sob select</button>
      <button type="button" className="btn small" onClick={doCopy}>{copied === id ? "Copied ✓" : "Copy"}</button>
    </span>
  );
}

// Type-the-code colour field (owner's ask, 2026-12-09): sits next to
// the colour picker box — type or paste a hex code (#0B0F12) and it
// applies as soon as the code is complete; the picker still works too.
function HexInput({ value, onCommit }) {
  const [txt, setTxt] = useState(value || "");
  useEffect(() => { setTxt(value || ""); }, [value]);
  return (
    <input type="text" className="hexin" value={txt} placeholder="#0B0F12" spellCheck={false}
      onChange={(e) => {
        setTxt(e.target.value);
        let s = e.target.value.trim();
        if (!s.startsWith("#")) s = "#" + s;
        if (/^#[0-9a-fA-F]{6}$/.test(s)) onCommit(s.toUpperCase());
      }}
      onBlur={() => setTxt(value || "")} />
  );
}

function Toggle({ label, on, onClick }) {
  return (
    <div className="srow">
      <label>{label}</label>
      <button className={`tgl${on ? " on" : ""}`} onClick={onClick} aria-label={label} />
      <span className="val">{on ? "On" : "Off"}</span>
    </div>
  );
}

const svgP = { width: 21, height: 21, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" };
const CATS = [
  { id: "template", label: "Template", icon: (<svg {...svgP}><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" /></svg>) },
  { id: "photo", label: "Media", icon: (<svg {...svgP}><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5-9 9" /></svg>) },
  { id: "text", label: "Text", icon: (<svg {...svgP}><path d="M5 6V4h14v2" /><path d="M12 4v16" /><path d="M9 20h6" /></svg>) },
  { id: "handle", label: "Handle Line", icon: (<svg {...svgP}><path d="M3 12h5" /><path d="M16 12h5" /><circle cx="12" cy="12" r="2.4" /></svg>) },
  { id: "style", label: "Style", icon: (<svg {...svgP}><path d="M12 3s6 6.3 6 11a6 6 0 0 1-12 0c0-4.7 6-11 6-11z" /></svg>) },
  { id: "slide", label: "Slide", icon: (<svg {...svgP}><rect x="3" y="6" width="13" height="13" rx="2" /><path d="M8 6V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1" /></svg>) },
];

function EditorInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tplParam = Number(params.get("tpl") || 0);
  const idParam = params.get("id");
  const histParam = params.get("history");

  const [slides, setSlides] = useState(null);
  const [current, setCurrent] = useState(0);
  const [accent, setAccent] = useState("blue");
  const [projectId, setProjectId] = useState(null);
  const [name, setName] = useState("");
  const [toast, setToast] = useState("");
  const [guides, setGuides] = useState(false);
  const [cat, setCat] = useState(null); // template | photo | text | handle | style | slide
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const mainRef = useRef(null);
  const prevRef = useRef(null);
  const restoringRef = useRef(false);
  const slide = slides?.[current];
  // Canvas size is a template property (Reel Frame = 1080×1920).
  const cdims = canvasSize(slide?.template, slide ? styleOf(slide) : undefined);

  // ---- Canva-style direct canvas editing ----
  const [sel, setSel] = useState(null); // photo | headline | handle | inset | card
  const [vidPlaying, setVidPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [cutoutBusy, setCutoutBusy] = useState(false);
  const [dlVideoMode, setDlVideoMode] = useState("video"); // video | poster
  const [dlEngine, setDlEngine] = useState("server"); // server | phone (video bake route)
  const [serverState, setServerState] = useState("unknown"); // unknown | ok | no
  const serverRef = useRef(null); // { url, token, exp } | { dead: true }
  const rafRef = useRef(0);
  const [sheetH, setSheetH] = useState(86); // mobile bottom-sheet height, dvh (opens FULL)
  const [sheetDrag, setSheetDrag] = useState(false);
  const sheetRef = useRef(null);
  const [dlOpen, setDlOpen] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [versions, setVersions] = useState(null);
  const [histBusy, setHistBusy] = useState("");
  const [dlFormat, setDlFormat] = useState("png");
  const [dlQualityMode, setDlQualityMode] = useState("high"); // high=92 | compress=70
  const [dlScale, setDlScale] = useState(1); // 0.5×–2× output scale
  const [dlSel, setDlSel] = useState(new Set());
  const [dlBusy, setDlBusy] = useState("");
  const dlCacheRef = useRef(new Map()); // pre-rendered export files, by slide+settings key
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  const uploadRef = useRef(null);
  const headlineRef = useRef(null);
  const bodyRef = useRef(null);
  const ctaRef = useRef(null);
  const subRef = useRef(null);
  const [copied, setCopied] = useState("");
  const loadedRef = useRef(false);
  const verRef = useRef(0);
  const [thumbMenu, setThumbMenu] = useState(null);
  useEffect(() => {
    if (!slides) return;
    if (!loadedRef.current) { loadedRef.current = true; return; }
    verRef.current++;
    setDirty(true);
  }, [slides]);

  // Autosave: persist ~1s after the last edit (debounced).
  useEffect(() => {
    if (!dirty || !slides || saving) return;
    const t = setTimeout(() => { persist(); }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, slides, saving]);

  // Version history: (re)load the list whenever the sheet opens.
  useEffect(() => {
    if (histOpen) loadVersions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [histOpen, projectId]);
  useEffect(() => { if (slides) setDlSel(new Set(slides.map((_, i) => i))); }, [slides]);
  // Pre-render the selected slides' export files while the download sheet
  // is open, so the Download tap can fire inside the user gesture (see
  // dlFileCached). Video bakes stay on-demand — they take the video's full
  // duration and shouldn't start just because the sheet opened.
  useEffect(() => {
    if (!dlOpen || !slides) return;
    for (const i of dlSel) {
      const s = slides[i];
      if (!s) continue;
      if (s.mediaType === "video" && s.image && dlVideoMode === "video") continue;
      dlFileCached(i);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dlOpen, dlSel, dlFormat, dlScale, dlQualityMode, dlVideoMode, slides, accent]);
  // Probe the render server when the download sheet opens, so the
  // engine chips can show whether "Server" is really available.
  useEffect(() => {
    if (!dlOpen || serverState !== "unknown") return;
    getServerAuth()
      .then(() => setServerState("ok"))
      .catch(() => setServerState("no"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dlOpen, serverState]);
  const dragRef = useRef(null);
  const tapRef = useRef(null);
  const swipeRef = useRef(null);
  const pointersRef = useRef(new Map()); // active pointers on canvas (pinch)
  const pinchRef = useRef(null); // { dist0, zoom0 } while two fingers zoom the photo
  const dimsRef = useRef(null);
  useEffect(() => { setSel(null); }, [current]);
  useEffect(() => {
    dimsRef.current = null;
    if (!slide?.image) return;
    if (slide.mediaType === "video") {
      getVideoEl(slide.image).then((v) => {
        if (v) dimsRef.current = { w: v.videoWidth, h: v.videoHeight };
      });
      return;
    }
    const im = new Image();
    im.onload = () => { dimsRef.current = { w: im.naturalWidth, h: im.naturalHeight }; };
    im.src = slide.image;
  }, [slide?.image, slide?.mediaType]);

  function elBox(el, s = slide) {
    if (!s) return null;
    if (typeof el === "string" && el.startsWith("free:")) {
      const fe = (s.elements || []).find((e) => e.id === el.slice(5));
      if (!fe) return null;
      if (fe.kind === "text") {
        const m = measureFreeText(fe);
        return { x: fe.x, y: fe.y, w: m.w, h: m.h };
      }
      return { x: fe.cx - fe.w / 2, y: fe.cy - fe.h / 2, w: fe.w, h: fe.h };
    }
    const st = styleOf(s);
    if (el === "body" && Number(s.template) === 5) return { x: 70, y: 80, w: 940, h: 430 };
    if (el === "cta" && Number(s.template) === 5) return { x: 70, y: 520, w: 940, h: 190 };
    const t = Number(s.template);
    if (t === 9) {
      // Reel Frame boxes (measured layout — see render.js reel section).
      const L = measureReel(s);
      if (el === "handle") return { x: 48, y: L.headerTop - 8, w: 640, h: 122 };
      if (el === "headline") {
        const hg9 = headlineGeom(9, st);
        return { x: hg9.x + headlineXClamp(9, st) - 18, y: L.capTop - 22, w: hg9.maxW + 36, h: L.blockH + 34 };
      }
      if (el === "photo") {
        const d = dimsRef.current;
        const mh = d?.w ? reelMediaH(st, d.w, d.h) : 860;
        return { x: 29, y: reelMediaTop(L, mh), w: 1022, h: mh };
      }
    }
    if (el === "photo" && t === 10) return cardRect(10, st); // locked card = the media's frame
    if (el === "photo" && (t === 7 || t === 11)) return { x: 0, y: 0, w: 1080, h: Math.round(1350 * (Math.min(85, Math.max(10, st.endPhotoH ?? 46)) / 100)) };
    // Template 12 excluded: its photo box is the preset's media frame
    // (the t === 12 branch below) — this generic full-canvas box used
    // to shadow that branch, so T12 pan drags computed their focal
    // math against a 1080x1350 frame that doesn't exist on canvas.
    if (el === "photo" && t !== 12) return { x: 0, y: 0, w: 1080, h: 1350 };
    if (el === "inset" && t === 2) {
      const [cx, cy] = insetCenter(st);
      const r = st.insetSize;
      return { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
    }
    if (el === "handle" && (t === 1 || t === 2)) {
      const L = measureCover(s);
      return { x: 16, y: L.handleY - 6, w: 1048, h: 68 };
    }
    if (el === "headline" && (t === 1 || t === 2)) {
      const L = measureCover(s);
      const hg = headlineGeom(t, st);
      return { x: hg.x + headlineXClamp(t, st) - 18, y: L.topY - 6, w: hg.maxW + 36, h: L.blockH + 18 };
    }
    if (el === "headline" && t === 3) {
      // The box IS the painted block (measureNews shares the renderer's
      // geometry incl. its on-canvas clamp) — the old fixed box (y=800+,
      // h=380) drifted from the painted text and followed headlineY off
      // the canvas, so a dragged-down headline could never be grabbed back.
      const hg = headlineGeom(3, st);
      const m = measureNews(s);
      return { x: hg.x + headlineXClamp(3, st) - 14, y: m.top - 15, w: hg.maxW + 28, h: m.blockH + 30 };
    }
    if (el === "headline" && (t === 7 || t === 11)) {
      // The hit-box IS the painted block (measureEndCard shares the
      // renderer's geometry, incl. its on-canvas clamp) — the old fixed
      // 660/640 box drifted away from the drawn text, and once headlineY
      // pushed the text off the bottom the box shrank to an unreachable
      // sliver: the text could never be grabbed back.
      const hg = headlineGeom(7, st);
      const g = measureEndCard(s);
      return { x: hg.x + headlineXClamp(7, st) - 20, y: g.y - 6, w: hg.maxW + 40, h: g.total + 12 };
    }
    if (el === "headline" && t === 8) {
      // Measured box (measureTextOnly shares the renderer's clamped
      // geometry) — the old fixed box (y=250+, h=700) was much taller
      // than the painted title and followed headlineY off the top.
      const hg = headlineGeom(8, st);
      const m = measureTextOnly(s);
      return { x: hg.x + headlineXClamp(8, st) - 10, y: m.top - 33, w: hg.maxW + 20, h: m.titleH + 66 };
    }
    if (t === 12) {
      // Video Text: the frame is LOCKED at TRICKS_RECT (owner's spec) —
      // the photo box is that fixed rect and drags pan the media inside
      // it; only the headline box is free.
      if (el === "photo") {
        if (st.preset === "empire") { const L = measureEmpire(s); return { ...L.photo }; }
        if (st.preset === "xcard") { const L = measureXCard(s, dimsRef.current?.w || 0, dimsRef.current?.h || 0); return { ...L.media }; }
        if (st.preset === "double") { const L = measureDouble(s, dimsRef.current?.w || 0, dimsRef.current?.h || 0, 0, 0); return { ...L.media1 }; }
        if (st.preset === "dcard") { const d2 = mediaDimsSync(s.image4, s.mediaType4); const L = measureDoubleCard(s, dimsRef.current?.w || 0, dimsRef.current?.h || 0, d2.w, d2.h); return L.c1 ? { ...L.c1.media } : { x: 0, y: 0, w: 0, h: 0 }; }
        return { ...tricksRect(canvasSize(12, st).h, dimsRef.current?.w || 0, dimsRef.current?.h || 0, st) };
      }
      if (el === "headline") {
        if (st.preset === "empire") { const L = measureEmpire(s); return { x: L.head.x - 14, y: L.head.top - 15, w: 984 + 28, h: L.head.blockH + 30 }; }
        const m = measureTricks(s);
        return { x: m.hg.x + headlineXClamp(12, st) - 14, y: m.capTop - 15, w: m.hg.maxW + 28, h: m.blockH + 30 };
      }
      if (st.preset === "empire" && (el === "quote" || el === "wordmark" || el === "attribution")) {
        // Hit boxes from the shared layout (measureEmpire) — null
        // when the element isn't painted (quote off / no attribution
        // text), so it can't be grabbed or selected.
        const L = measureEmpire(s);
        return el === "quote" ? L.quoteBox : el === "wordmark" ? L.wmBox : L.attrBox;
      }
    }
    if (el === "watermark" && t === 10) {
      // Card Reel watermark (measured spot inside the card — render.js).
      const m = measureCardReel(s);
      return { x: m.wm.cx - m.wm.w / 2, y: m.wm.top, w: m.wm.w, h: m.wm.size };
    }
    if (el === "card") return cardRect(t, st);
    return null;
  }

  function hitTest(px, py) {
    const t = Number(slide.template);
    const inside = (b, pad = 0) => b && px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad;
    // Free elements draw on top — test them first, topmost (last) first.
    const els = slide.elements || [];
    for (let i = els.length - 1; i >= 0; i--) {
      if (inside(elBox(`free:${els[i].id}`), 6)) return `free:${els[i].id}`;
    }
    if (t === 2 && inside(elBox("inset"), 10)) return "inset";
    if (t === 1 || t === 2) {
      if (inside(elBox("handle"))) return "handle";
      if (inside(elBox("headline"))) return "headline";
      return "photo";
    }
    if (t === 9) {
      // Headline BEFORE handle: the painter draws the brand header first
      // and the headline over it, and the header's hit-box (y 336–458)
      // overlaps the headline box whenever the headline is dragged up —
      // with handle first, that whole band selected/dragged the header
      // and the headline became ungrabbable at its top.
      if (inside(elBox("headline"))) return "headline";
      if (inside(elBox("handle"))) return "handle";
      if (inside(elBox("photo"))) return "photo";
      return null;
    }
    if (t === 10) {
      // Card Reel: the card frame is LOCKED — a hit on the card area is a
      // hit on the MEDIA inside it ("photo"), so drags pan the media and
      // the corner handle zooms it; the card itself never moves.
      if (inside(elBox("watermark"), 8)) return "watermark";
      if (inside(elBox("photo"))) return "photo";
      return null;
    }
    if (t === 12) {
      // Video Text: headline first (it's the only free element), then
      // the locked frame (hit = the media inside it).
      if (styleOf(slide).preset === "empire") {
        // Empire Card: the quote and wordmark sit ON the photo band
        // and the attribution under the headline — all three must be
        // tested before the elements they overlap, or their drags
        // would pan the photo / move the headline instead.
        if (inside(elBox("quote"), 4)) return "quote";
        if (inside(elBox("wordmark"), 4)) return "wordmark";
        if (inside(elBox("headline"))) return "headline";
        if (inside(elBox("attribution"), 4)) return "attribution";
        if (inside(elBox("photo"))) return "photo";
        return null;
      }
      if (inside(elBox("headline"))) return "headline";
      if (inside(elBox("photo"))) return "photo";
      return null;
    }
    if (inside(elBox("card"))) return "card";
    if (t === 3 && inside(elBox("headline"))) return "headline";
    if (t === 5) {
      if (inside(elBox("cta"))) return "cta";
      if (inside(elBox("body"))) return "body";
    }
    if (t === 7 || t === 11) {
      if (inside(elBox("headline"))) return "headline";
      if (inside(elBox("photo"))) return "photo";
    }
    if (t === 8 && inside(elBox("headline"))) return "headline";
    return null;
  }

  function toCanvasPt(e) {
    const rect = mainRef.current.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (cdims.w / rect.width), y: (e.clientY - rect.top) * (cdims.h / rect.height) };
  }

  // The headline's effective (auto-fitted) size for drag starts. In Auto
  // mode style.headlineSize is 0, so templates whose size comes from a
  // fit must read their measured layout — starting a corner-resize from
  // (0 || 100) made the text JUMP to the wrong size on the first move.
  function headSizeOf(s) {
    const t = Number(s?.template);
    if (t === 1 || t === 2) return measureCover(s).size;
    if (t === 3) return measureNews(s).size;
    if (t === 7 || t === 11) return measureEndCard(s).size;
    if (t === 8) return measureTextOnly(s).size;
    if (t === 9) return measureReel(s).size;
    if (t === 12) return styleOf(s).preset === "empire" ? measureEmpire(s).head.size : measureTricks(s).size;
    return styleOf(s).headlineSize;
  }

  // Absolute headlineX/headlineY bounds for a drag starting from the
  // slide's current style: the block (and, on covers, the Handle Line
  // glued above it) must stay fully on-canvas across the whole drag —
  // the same bounds the renderers clamp to, so the editor and the export
  // can never disagree and no drag can lose the block off an edge.
  // baseY is the value the drag starts from: on templates whose renderer
  // clamps the stored offset (7, 9) that's the clamped (painted) value,
  // so a legacy out-of-range slide responds immediately instead of
  // eating a dead zone before it moves.
  function headBounds(s, st0) {
    const t = Number(s.template);
    const hg = headlineGeom(t, st0);
    const b = { minX: -hg.x, maxX: 1080 - hg.x - hg.maxW, baseY: st0.headlineY || 0, minY: -600, maxY: 600 };
    if (t === 1 || t === 2) {
      const L = measureCover(s);
      const capTop = L.topY + L.size * 0.28;
      // Rise limit: the Handle Line (capTop − gap − ~40) pins at y=6 in
      // the renderer — stop the rise where the glue would break and the
      // line would start crossing the headline's first line.
      const rise = Math.max(0, capTop - ((st0.handleGap ?? 54) + 46));
      b.minY = (st0.headlineY || 0) - rise;
      b.maxY = (st0.headlineY || 0) + ((st0.swipeShow ? 1288 : 1350) - (L.topY + L.blockH));
    } else if (t === 3) {
      const m = measureNews(s);
      b.minY = (st0.headlineY || 0) - (m.top - 8);
      b.maxY = (st0.headlineY || 0) + (1350 - 8 - (m.top + m.blockH));
    } else if (t === 7 || t === 11) {
      const g = measureEndCard(s);
      b.minY = g.minY;
      b.maxY = g.maxY;
      b.baseY = clamp(st0.headlineY || 0, g.minY, g.maxY);
    } else if (t === 8) {
      const m = measureTextOnly(s);
      b.minY = (st0.headlineY || 0) - (m.top - 8);
      b.maxY = (st0.headlineY || 0) + (1350 - 8 - (m.top + m.titleH));
    } else if (t === 9) {
      b.minY = -120;
      b.maxY = 700;
      b.baseY = clamp(st0.headlineY || 0, -120, 700);
    } else if (t === 12 && st0.preset === "empire") {
      const L = measureEmpire(s);
      const topBase = L.head.top - (st0.headlineY || 0);
      b.minY = (st0.headlineY || 0) - (topBase - 8);
      b.maxY = (st0.headlineY || 0) + (canvasSize(12, st0).h - 8 - (topBase + L.head.blockH));
    } else if (t === 12) {
      // Free text (owner's spec): anywhere on-canvas, but the block
      // itself always stays fully inside so it can never be lost.
      const m = measureTricks(s);
      b.minY = (st0.headlineY || 0) - (m.capTop - 8);
      b.maxY = (st0.headlineY || 0) + (canvasSize(12, st0).h - 8 - (m.capTop + m.blockH));
    }
    return b;
  }

  // "Upor-nich" slider bounds: exactly the range where the headline
  // block stays fully on-canvas (the renderers' own clamps), so the
  // slider can never park the block off an edge or over the SWIPE chip.
  // Its old fixed ±260 overshot the covers' real downward slack (0 with
  // the chip on) and Template 3's bottom — dead/lost positions again.
  // (top − headlineY is invariant, so the bounds don't move as the
  // slider itself changes headlineY.)
  function uporNichBounds() {
    if (!slide) return { min: -260, max: 260 };
    const t = Number(slide.template);
    const st0 = styleOf(slide);
    const y0 = st0.headlineY || 0;
    if (t === 1 || t === 2) {
      const L = measureCover(slide);
      const capTop = L.topY + L.size * 0.28;
      const rise = Math.max(0, capTop - ((st0.handleGap ?? 54) + 46));
      return {
        min: Math.max(-600, Math.round(y0 - rise)),
        max: Math.min(600, Math.round(y0 + ((st0.swipeShow ? 1288 : 1350) - (L.topY + L.blockH)))),
      };
    }
    if (t === 3) {
      const m = measureNews(slide);
      return { min: Math.round(y0 - (m.top - 8)), max: Math.round(y0 + (1350 - 8 - (m.top + m.blockH))) };
    }
    if (t === 8) {
      const m = measureTextOnly(slide);
      return { min: Math.round(y0 - (m.top - 8)), max: Math.round(y0 + (1350 - 8 - (m.top + m.titleH))) };
    }
    if (t === 9) return { min: -120, max: 260 };
    if (t === 12 && st0.preset === "empire") {
      const L = measureEmpire(slide);
      const topBase = L.head.top - y0;
      return { min: Math.round(y0 - (topBase - 8)), max: Math.round(y0 + (canvasSize(12, st0).h - 8 - (topBase + L.head.blockH))) };
    }
    if (t === 12) {
      const m = measureTricks(slide);
      return { min: Math.round(y0 - (m.capTop - 8)), max: Math.round(y0 + (canvasSize(12, st0).h - 8 - (m.capTop + m.blockH))) };
    }
    if (t === 6) return { min: -48, max: 260 };
    return { min: -260, max: 260 };
  }

  function startDrag(e, mode) {
    const pt = toCanvasPt(e);
    const st = styleOf(slide);
    const t = Number(slide.template);
    dragRef.current = {
      el: sel, mode, sx: pt.x, sy: pt.y, st0: { ...st }, box0: elBox(sel),
      size0: headSizeOf(slide),
      el0: sel?.startsWith("free:") ? { ...(slide.elements || []).find((x) => x.id === sel.slice(5)) } : null,
    };
    const ov = mainRef.current?.parentElement?.querySelector(".cv-overlay");
    if (ov && e.pointerId !== undefined) { try { ov.setPointerCapture(e.pointerId); } catch {} }
  }

  // Contextual panels (Canva-style): a NEW selection made on the canvas
  // opens the panel that edits that element. Triggered only at the moment
  // of selection change inside onCvDown — manually switching panels
  // afterwards doesn't change the selection, so the user is never yanked
  // back, and deselecting (hit = null) never touches the panel.
  function panelForSel(hit) {
    if (!hit) return null;
    if (hit === "headline" || hit === "body" || hit === "cta") return "text";
    if (hit === "quote" || hit === "wordmark" || hit === "attribution") return "slide";
    if (hit === "handle") return "handle";
    if (hit === "photo" || hit === "inset" || hit === "card" || hit === "watermark") return "photo";
    if (hit.startsWith("free:")) {
      const el = (slide.elements || []).find((x) => x.id === hit.slice(5));
      return el?.kind === "image" ? "photo" : "text";
    }
    return null;
  }

  function onCvDown(e) {
    if (!slide) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Two fingers on the photo = pinch zoom (owner: adjust by hand).
    if (pointersRef.current.size === 2 && (sel === "photo" || hitTest(...Object.values(toCanvasPt(e))) === "photo")) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = { dist0: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom0: styleOf(slide).imgZoom || 1 };
      dragRef.current = null;
      tapRef.current = null;
      swipeRef.current = null;
      setSel("photo");
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    const pt = toCanvasPt(e);
    const hit = hitTest(pt.x, pt.y);
    const t0 = Number(slide.template);
    const photoTpl = [1, 2, 7, 9, 10, 11, 12].includes(t0);
    // Finger on the photo = drag the photo, ANYWHERE on it (owner order
    // 2026-12-11: "sobi hat diye adjust, upore niche namate parbo").
    // - Photo already selected: even over the headline/handle bands a
    //   DRAG pans the photo; a clean TAP there still selects that element.
    // - Another element selected: the drag pans the photo immediately
    //   (the old code cleared the selection and ate the whole gesture);
    //   a clean tap still just deselects, as before.
    // - Nothing selected: select + pan in the same gesture, and do NOT
    //   yank the full-height Media sheet over the canvas mid-adjust.
    if (photoTpl && (hit === "photo" || (sel === "photo" && (hit === "headline" || hit === "handle")))) {
      tapRef.current = { x: pt.x, y: pt.y, cx: e.clientX, cy: e.clientY, hit, prevSel: sel };
      swipeRef.current = null;
      setSel("photo");
      const st = styleOf(slide);
      dragRef.current = {
        el: "photo", mode: "move", sx: pt.x, sy: pt.y, st0: { ...st }, box0: elBox("photo"),
        size0: headSizeOf(slide), headB: null, el0: null,
      };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    tapRef.current = null;
    setSel(hit);
    if (hit && hit !== sel) {
      const p = panelForSel(hit);
      if (p) { setCat(p); setSheetH(86); }
    }
    if (!hit) {
      // Safe swipe zone: only where no draggable element was hit, so this
      // can never fight the direct-edit drag system.
      swipeRef.current = { x: pt.x, y: pt.y, fired: false };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    swipeRef.current = null;
    const st = styleOf(slide);
    dragRef.current = {
      el: hit, mode: "move", sx: pt.x, sy: pt.y, st0: { ...st }, box0: elBox(hit),
      size0: headSizeOf(slide),
      headB: hit === "headline" ? headBounds(slide, st) : null,
      el0: hit.startsWith("free:") ? { ...(slide.elements || []).find((x) => x.id === hit.slice(5)) } : null,
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  }

  function onCvMove(e) {
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setStyle({ imgZoom: Math.round(clamp(pinchRef.current.zoom0 * (dist / pinchRef.current.dist0), 1, 2.5) * 100) / 100 });
      return;
    }
    const pt = toCanvasPt(e);
    const sw = swipeRef.current;
    if (sw && !dragRef.current && slide) {
      const dx = pt.x - sw.x;
      const dy = pt.y - sw.y;
      if (!sw.fired && Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        sw.fired = true;
        if (dx < 0 && current < slides.length - 1) setCurrent(current + 1);
        else if (dx > 0 && current > 0) setCurrent(current - 1);
      }
      return;
    }
    const d = dragRef.current;
    if (!d || !slide) return;
    const dx = pt.x - d.sx, dy = pt.y - d.sy;
    const s0 = d.st0;
    if (d.mode === "split") {
      // End Card: the boundary follows the finger — photo height in %.
      setStyle({ endPhotoH: Math.round(clamp((pt.y / 1350) * 100, 15, 80) * 10) / 10 });
      return;
    }
    if (d.mode === "shade") {
      // Covers: the black shade grows/shrinks from the bottom — its height
      // is the canvas bottom minus the finger's Y, clamped to the same
      // range as the "Gradient lomba" slider it shares the value with.
      setStyle({ gradientHeight: Math.round(clamp(1350 - pt.y, 300, 1350)) });
      return;
    }
    if (d.mode === "empfade") {
      // Empire Card: the pill rides the gradient's TOP edge (photoH −
      // fadeH) — dragging it up grows the black shadow, down shrinks
      // it. Writes empireFadeH, the same field as the "Gradient lomba
      // (fade)" slider. pt.y is in canvas px; the style fields live
      // on the 1350-tall base canvas, so convert through k exactly
      // like the layout does. FLOOR 120 (the slider's 0 stays a
      // deliberate choice): the pill is a full-width target sitting
      // mid-photo, so a downward PHOTO pan that catches it would
      // otherwise ride the fade straight to 0 and leave the photo
      // meeting the black block in one hard line — the exact bug the
      // owner screenshotted on 2026-12-10 (his saved project had
      // empireFadeH 0). A pill drag may shrink the shadow, never
      // erase the melt.
      const k = cdims.h / 1350;
      const photoHpx = (d.st0.empirePhotoH ?? 1000) * k;
      setStyle({ empireFadeH: Math.round(clamp((photoHpx - pt.y) / k, 120, 900)) });
      return;
    }
    if (d.mode === "emptopfade") {
      // Empire Card top shadow: the pill rides its bottom edge —
      // the pointer's Y IS the shadow's height (empireTopFadeH,
      // same 0–700 range as its slider).
      const k = cdims.h / 1350;
      setStyle({ empireTopFadeH: Math.round(clamp(pt.y / k, 0, 700)) });
      return;
    }
    if (d.mode === "moveframe") {
      // Reel Frame: drag the media FRAME up/down (Y only — X stays locked
      // to the measured lane). Clamped exactly like the renderer: top
      // never above headline bottom + 8, bottom never past canvas − 8.
      const L0 = measureReel({ ...slide, style: s0 });
      const mh = d.box0?.h || 860;
      const minOff = -16; // (headBottom + 8) − (headBottom + 24 gap)
      const maxOff = Math.max(minOff, 1920 - 8 - mh - (L0.headBottom + 24));
      setStyle({ reelMediaY: Math.round(clamp((s0.reelMediaY || 0) + dy, minOff, maxOff)) });
      return;
    }
    if (d.mode === "width") {
      if (d.el?.startsWith("free:") && d.el0) {
        const id = d.el.slice(5);
        const mw0 = d.el0.maxW || 972;
        if (d.side === "r") {
          updateEl(id, { maxW: Math.round(clamp(mw0 + dx, 200, 1060)) });
        } else {
          updateEl(id, {
            x: Math.round(clamp(d.el0.x + dx, -200, 900)),
            maxW: Math.round(clamp(mw0 - dx, 200, 1060)),
          });
        }
      } else {
        const dPct = (((d.side === "r" ? dx : -dx) * 2) / 1080) * 100;
        setStyle({ headlineWidth: Math.round(clamp(d.width0 + dPct, 30, 100)) });
      }
      return;
    }
    if (d.mode === "rotate") {
      // Angle of the pointer around the box centre, relative to the grab
      // angle. Canvas coords (y down) match canvas rotation direction, so
      // the delta applies directly. Snap to 0 within 3 degrees so straight
      // text is easy to recover.
      let deg = d.rot0 + ((Math.atan2(pt.y - d.cy, pt.x - d.cx) - d.a0) * 180) / Math.PI;
      deg = ((deg + 540) % 360) - 180;
      if (Math.abs(deg) < 3) deg = 0;
      deg = Math.round(deg);
      if (d.el?.startsWith("free:")) updateEl(d.el.slice(5), { rotate: deg });
      else setStyle({ rotate: deg });
      return;
    }
    if (d.mode === "resize") {
      if (d.el?.startsWith("free:") && d.el0 && d.box0) {
        const id = d.el.slice(5);
        if (d.el0.kind === "text") {
          updateEl(id, { size: Math.round(clamp(d.el0.size + dy, 20, 240)) });
        } else {
          const nw = Math.max(60, pt.x - d.box0.x);
          const ratio = nw / d.box0.w;
          const w = Math.round(clamp(d.el0.w * ratio, 60, 1600));
          updateEl(id, { w, h: d.el0.shape === "circle" ? w : Math.round(clamp(d.el0.h * ratio, 60, 2000)) });
        }
        return;
      }
      if (d.el === "inset") {
        const [cx, cy] = insetCenter(s0);
        setStyle({ insetSize: Math.round(clamp(Math.hypot(pt.x - cx, pt.y - cy), 40, 420)) });
      } else if (d.el === "photo") {
        // End Card photo corner drag = zoom (bounded frame, like the media
        // card's corner): down = zoom in, up = out. Focal point unchanged.
        setStyle({ imgZoom: Math.round(clamp((s0.imgZoom || 1) + dy / 400, 1, 2.5) * 100) / 100 });
      } else if (d.el === "card" && d.box0) {
        const nw = Math.max(60, pt.x - d.box0.x);
        // Same range as the panel's "Card size" slider (0.6–1.05 — the
        // range that keeps the card inside the layout). The drag used to
        // allow 0.3–2: at ~1.5+ the Template 3 card covers the headline
        // zone and, being hit-tested first, makes the headline
        // unselectable; at 2 it spills past the canvas edges.
        setStyle({ cardScale: Math.round(clamp(s0.cardScale * (nw / d.box0.w), 0.6, 1.05) * 100) / 100 });
      } else if (d.el === "watermark") {
        setStyle({ wmSize: Math.round(clamp((s0.wmSize || 47) + dy, 16, 320)) });
      } else if (d.el === "headline") {
        setStyle({ headlineSize: Math.round(clamp((d.size0 || 100) + dy, 30, 240)) });
      }
      return;
    }
    if (d.el?.startsWith("free:") && d.el0) {
      const id = d.el.slice(5);
      // Keep at least 40px of the element's box on-canvas on every side:
      // the old clamps (text x up to 1080 = its left edge AT the canvas
      // edge) let a drag park the element fully off-canvas, where its
      // hit-box is unreachable and it can never be grabbed back.
      const b0 = d.box0;
      if (d.el0.kind === "text") {
        updateEl(id, {
          x: Math.round(clamp(d.el0.x + dx, b0 ? -b0.w + 40 : -200, 1080 - 40)),
          y: Math.round(clamp(d.el0.y + dy, b0 ? -b0.h + 40 : -80, cdims.h - 40)),
        });
      } else {
        // Images: centre clamped to the canvas — at least half the box
        // always stays visible, so it can never be lost. Unchanged.
        updateEl(id, {
          cx: Math.round(clamp(d.el0.cx + dx, 0, 1080)),
          cy: Math.round(clamp(d.el0.cy + dy, 0, cdims.h)),
        });
      }
      return;
    }
    if (d.el === "photo") {
      const dims = dimsRef.current;
      if (!dims) return;
      // Pan inside the media frame: full canvas on covers, the photo strip
      // (endPhotoH) on the End Card, the measured media rect on the Reel
      // Frame — same focal-point model as coverDraw.
      const tt = Number(slide.template);
      const fh = tt === 7 || tt === 11
        ? Math.round(1350 * ((s0.endPhotoH ?? 46) / 100))
        : tt === 9 || tt === 10 || tt === 12 ? (d.box0?.h || 860) : 1350;
      const fw = tt === 9 ? 1022 : tt === 10 || tt === 12 ? (d.box0?.w || 1002) : 1080;
      const sc = Math.max(fw / dims.w, fh / dims.h) * (s0.imgZoom || 1);
      const ow = Math.max(0, dims.w * sc - fw), oh = Math.max(0, dims.h * sc - fh);
      // 1:1 finger follow in drawn-offset space. Inside the cover crop
      // the offset maps to the focal % (imgX/imgY) as before; past the
      // crop — including axes with ZERO overflow, where the old code
      // silently did nothing and a landscape cover photo could never
      // move up/down — the excess becomes the free pan offset
      // (imgOffX/Y, blurred backdrop fill in coverDraw). Clamped to
      // 45% of the frame so the photo can't be lost off-canvas.
      const axis = (overflow, focal, off, delta, frame) => {
        const cur = -overflow * ((focal ?? 50) / 100) + (off || 0);
        const want = clamp(cur + delta, -overflow - frame * 0.45, frame * 0.45);
        const inCrop = clamp(want, -overflow, 0);
        return {
          focal: overflow > 1 ? Math.round((-inCrop / overflow) * 1000) / 10 : (focal ?? 50),
          off: Math.round(want - inCrop),
        };
      };
      const ax = axis(ow, s0.imgX, s0.imgOffX, dx, fw);
      const ay = axis(oh, s0.imgY, s0.imgOffY, dy, fh);
      setStyle({ imgX: ax.focal, imgOffX: ax.off, imgY: ay.focal, imgOffY: ay.off });
    } else if (d.el === "headline") {
      // Bounds computed at drag start (headBounds): the block stays fully
      // on-canvas horizontally and vertically on every template, matching
      // the renderer's own clamps. The old ±500 X / ±600 Y clamps let a
      // drag slide the block off the edges — text clipped at the canvas
      // edge ("WANT" losing its W), the SWIPE chip covered on covers,
      // and on Template 3 the block + hit-box ended up fully below the
      // canvas, lost with no way to grab it back.
      const b = d.headB;
      if (b) {
        setStyle({
          headlineX: Math.round(clamp((s0.headlineX || 0) + dx, b.minX, b.maxX)),
          headlineY: Math.round(clamp(b.baseY + dy, b.minY, b.maxY)),
        });
      } else {
        setStyle({ headlineX: Math.round(clamp((s0.headlineX || 0) + dx, -500, 500)), headlineY: Math.round(clamp((s0.headlineY || 0) + dy, -600, 600)) });
      }
    } else if (d.el === "quote") {
      // Empire Card quote mark: free X/Y drag — the same style fields
      // (and clamp ranges) as the Slide panel's Quote X/Y sliders.
      setStyle({
        empireQuoteX: Math.round(clamp((s0.empireQuoteX || 0) + dx, -300, 600)),
        empireQuoteY: Math.round(clamp((s0.empireQuoteY || 0) + dy, -700, 700)),
      });
    } else if (d.el === "wordmark") {
      setStyle({
        empireWmX: Math.round(clamp((s0.empireWmX || 0) + dx, -300, 600)),
        empireWmY: Math.round(clamp((s0.empireWmY || 0) + dy, -200, 600)),
      });
    } else if (d.el === "attribution") {
      setStyle({
        empireAttrX: Math.round(clamp((s0.empireAttrX || 0) + dx, -300, 600)),
        empireAttrY: Math.round(clamp((s0.empireAttrY || 0) + dy, -400, 400)),
      });
    } else if (d.el === "handle") {
      setStyle({ handleOffset: Math.round(clamp((s0.handleOffset || 0) + dy, -200, 200)) });
    } else if (d.el === "inset") {
      const [cx0, cy0] = insetCenter(s0);
      setStyle({ insetCX: Math.round(clamp(cx0 + dx, 0, 1080)), insetCY: Math.round(clamp(cy0 + dy, 0, 1350)) });
    } else if (d.el === "card") {
      setStyle({ cardX: Math.round(clamp((s0.cardX || 0) + dx, -500, 500)), cardY: Math.round(clamp((s0.cardY || 0) + dy, -700, 700)) });
    } else if (d.el === "watermark") {
      setStyle({ wmX: Math.round(clamp((s0.wmX || 0) + dx, -520, 520)), wmY: Math.round(clamp((s0.wmY || 0) + dy, -820, 820)) });
    }
  }

  function onCvUp(e) {
    if (e && e.pointerId !== undefined) pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    const tap = tapRef.current;
    tapRef.current = null;
    if (tap && sel) {
      // Clean tap (screen px — canvas px made the threshold ~4 screen px
      // at phone scale and real taps never qualified) vs a real drag:
      // - tap on headline/handle while photo selected -> select it
      // - tap on photo with another element previously selected -> deselect
      // - tap on photo with photo already selected -> deselect
      // - tap that selected the photo from nothing -> keep it selected
      // A drag keeps the photo selected and moved.
      let isTap = true;
      if (e && typeof e.clientX === "number" && typeof tap.cx === "number") {
        isTap = Math.hypot(e.clientX - tap.cx, e.clientY - tap.cy) < 12;
      }
      if (isTap) {
        if (tap.hit && tap.hit !== "photo") {
          setSel(tap.hit);
          const p = panelForSel(tap.hit);
          if (p) { setCat(p); setSheetH(86); }
        } else if (tap.prevSel) {
          setSel(null);
        }
      }
    }
    dragRef.current = null;
    swipeRef.current = null;
  }

  function onHandleDown(e) {
    e.stopPropagation();
    if (!sel || !slide) return;
    startDrag(e, "resize");
  }

  function captureOv(e) {
    const ov = mainRef.current?.parentElement?.querySelector(".cv-overlay");
    if (ov && e.pointerId !== undefined) { try { ov.setPointerCapture(e.pointerId); } catch {} }
  }

  // Width drag (left/right middle handles). Headline: the block is centred,
  // so one edge moving dx widens/narrows the whole block by 2*dx. Free text
  // is left-anchored: the right edge drags maxW by dx; the left edge moves
  // x along with it (the right edge stays put).
  function onWidthDown(e, side) {
    e.stopPropagation();
    if (!slide) return;
    const pt = toCanvasPt(e);
    tapRef.current = null;
    if (sel === "headline") {
      const st = styleOf(slide);
      const hg = headlineGeom(Number(slide.template), st);
      dragRef.current = {
        el: "headline", mode: "width", side, sx: pt.x, sy: pt.y, st0: { ...st },
        width0: st.headlineWidth || Math.round((hg.maxW / 1080) * 100),
      };
    } else if (freeSel?.kind === "text") {
      dragRef.current = {
        el: sel, mode: "width", side, sx: pt.x, sy: pt.y, st0: { ...styleOf(slide) },
        el0: { ...freeSel },
      };
    } else return;
    captureOv(e);
  }

  // Rotate drag (Canva-style circular-arrow handle below the box): the
  // element rotates around its box centre, following the pointer's angle.
  // Headline -> style.rotate; free text -> el.rotate. Degrees, default 0.
  function onRotateDown(e) {
    e.stopPropagation();
    if (!slide || !sel) return;
    const box = elBox(sel);
    if (!box) return;
    const pt = toCanvasPt(e);
    tapRef.current = null;
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const a0 = Math.atan2(pt.y - cy, pt.x - cx);
    if (sel === "headline") {
      dragRef.current = { el: "headline", mode: "rotate", cx, cy, a0, rot0: styleOf(slide).rotate || 0 };
    } else if (freeSel?.kind === "text") {
      dragRef.current = { el: sel, mode: "rotate", cx, cy, a0, rot0: freeSel.rotate || 0, el0: { ...freeSel } };
    } else return;
    captureOv(e);
  }

  // Reel Frame: drag the media frame up/down (wide pill on the photo
  // box's TOP edge). dragRef mode "moveframe" — only the Y offset
  // (reelMediaY) changes; the media's own pan/zoom is untouched.
  function onMoveFrameDown(e) {
    e.stopPropagation();
    if (sel !== "photo" || !slide) return;
    const pt = toCanvasPt(e);
    tapRef.current = null;
    const st0 = { ...styleOf(slide) };
    const box0 = elBox("photo");
    // With reelMediaY = 0 the lane sits AUTO-CENTRED; bake that centre
    // into the drag's starting offset so the frame doesn't jump to the
    // top-anchored base the moment the drag begins.
    if (Number(slide.template) === 9 && !(st0.reelMediaY || 0) && box0) {
      const L0 = measureReel({ ...slide, style: st0 });
      st0.reelMediaY = box0.y - (L0.headBottom + 24);
    }
    dragRef.current = { el: "photo", mode: "moveframe", sx: pt.x, sy: pt.y, st0, box0 };
    captureOv(e);
  }

  // Covers (Template 1/2): drag the black shade's top edge (wide pill ON
  // the shade boundary). dragRef mode "shade" — the move handler maps the
  // pointer's canvas Y straight to gradientHeight, the same style value
  // the "Gradient lomba" slider edits.
  function onShadeDown(e) {
    e.stopPropagation();
    if (!slide) return;
    const pt = toCanvasPt(e);
    tapRef.current = null;
    dragRef.current = { el: "shade", mode: "shade", sx: pt.x, sy: pt.y, st0: { ...styleOf(slide) } };
    captureOv(e);
  }

  // Empire Card: drag the bottom gradient's top edge (wide pill on the
  // blend boundary, always shown on Empire slides). dragRef mode
  // "empfade" — the move handler maps the pointer's canvas Y to
  // empireFadeH, the same value the "Gradient lomba (fade)" slider edits.
  function onEmpireFadeDown(e) {
    e.stopPropagation();
    if (!slide) return;
    const pt = toCanvasPt(e);
    tapRef.current = null;
    dragRef.current = { el: "photo", mode: "empfade", sx: pt.x, sy: pt.y, st0: { ...styleOf(slide) } };
    captureOv(e);
  }

  // Empire Card: drag the top shadow's bottom edge. dragRef mode
  // "emptopfade" — the pointer's canvas Y becomes empireTopFadeH.
  function onEmpireTopFadeDown(e) {
    e.stopPropagation();
    if (!slide) return;
    const pt = toCanvasPt(e);
    tapRef.current = null;
    dragRef.current = { el: "photo", mode: "emptopfade", sx: pt.x, sy: pt.y, st0: { ...styleOf(slide) } };
    captureOv(e);
  }

  // End Card: drag the photo/black boundary (wide pill on the photo box's
  // bottom edge). dragRef mode "split" — the move handler maps the pointer's
  // canvas Y straight to endPhotoH %.
  function onSplitDown(e) {
    e.stopPropagation();
    if (sel !== "photo" || !slide) return;
    const pt = toCanvasPt(e);
    tapRef.current = null;
    dragRef.current = { el: "photo", mode: "split", sx: pt.x, sy: pt.y, st0: { ...styleOf(slide) } };
    captureOv(e);
  }

  // ---- Mobile bottom sheet (Canva-style) ----
  // Snap heights in dvh: peek 16 / mid 45 / FULL 86. Sujon's rule
  // (2026-12-02): tapping ANY bottom tab opens its panel FULLY (86);
  // the sheet is then pulled down by its handle to give the canvas
  // room, and pulled back up to full. Tapping the active tab — or
  // tapping the handle — steps DOWN through the snaps
  // 86 -> 45 -> 16 -> 86 (same rule for all 6 panels); switching
  // panels always opens the new one fully. Dragging the handle moves
  // the sheet freely and snaps to the nearest point on release.
  const SHEET_SNAPS = [16, 45, 86];
  function cycleSheet() {
    setSheetH((h) => (h > 60 ? 45 : h > 25 ? 16 : 86));
  }
  function onSheetDown(e) {
    const y0 = e.clientY;
    const h0 = sheetH;
    const track = { moved: false };
    sheetRef.current = track;
    setSheetDrag(true);
    // Pointer capture on the handle is LOAD-BEARING: when the panel
    // content is scrollable (any height below full), Chrome otherwise
    // hijacks the gesture for scrolling after the first move —
    // pointercancel fires, no pointerup ever arrives, and the sheet
    // froze mid-drag (Sujon's phone: the handle "didn't work", the
    // panel just scrolled). Capture + touch-action:none on the handle
    // and its pill keep the gesture ours; pointercancel is funnelled
    // into the same finalize as pointerup as a safety net.
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const move = (ev) => {
      if (Math.abs(ev.clientY - y0) > 6) track.moved = true;
      const dh = ((y0 - ev.clientY) / window.innerHeight) * 100;
      setSheetH(Math.min(88, Math.max(12, h0 + dh)));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setSheetDrag(false);
      sheetRef.current = null;
      if (!track.moved) cycleSheet();
      else setSheetH((h) => SHEET_SNAPS.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a)));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2400);
  };

  useEffect(() => {
    (async () => {
      await ensureFonts();
      if (idParam) {
        const r = await fetch(`/api/projects/${idParam}`);
        if (r.ok) {
          const d = await r.json();
          setSlides(d.project.slides?.length ? d.project.slides : demoSlides());
          setName(d.project.name || "");
          setProjectId(d.project.id);
          if (histParam) setHistOpen(true);
          return;
        }
      }
      if (tplParam >= 1 && tplParam <= 16) {
        // ALL ten templates must be reachable from the Templates page's
        // "Use koro" links — 7 and 8 used to be missing from this list,
        // so their links silently opened the demo carousel instead.
        const s = tplParam === 7 ? endCardSlide() : blankSlide(tplParam);
        if (tplParam === 1) {
          s.image = "/demo/demo-cover.jpg";
          s.headline = "ANTHROPIC JUST PUT A *SPEED LIMIT* ON ITS OWN AI";
        } else if (tplParam === 2) {
          s.image = "/demo/demo-cover.jpg";
          s.image2 = "/demo/demo-news.jpg";
          s.headline = "BORED RICH PEOPLE *PAY YOUR BILLS* WITH ONE SWIPE";
        } else if (tplParam === 3) {
          s.image = "/demo/demo-news.jpg";
          s.headline = "100+ ENGINEERS MOVED FROM BUILDING AI TO *GUARDING IT*";
        } else if (tplParam === 4) {
          s.image = "/demo/demo-media.jpg";
        } else if (tplParam === 5) {
          s.image = "/demo/demo-text.jpg";
          s.bodyText = "Anthropic moved more than 100 of its best engineers off the frontier team.\n\nTheir new job is not building stronger AI.\n\nIt is guarding it.";
          s.ctaText = 'Follow & comment "BRAKE" if this was the smart move.';
        } else if (tplParam === 6) {
          s.headline = "THE LAST *24 HOURS* IN TECH";
          s.rows = ["NEURALINK GETS FDA NOD FOR *BRAIN IMPLANT* TRIAL", "CHINA BUILDS LED WALLS THAT *MOVE IN 3D*", "NOTHING LAUNCHES *AI EARBUDS* ON DEC 8"];
          s.rowImages = ["/demo/demo-news.jpg", "/demo/demo-cover.jpg", "/demo/demo-media.jpg"];
        } else if (tplParam === 8) {
          s.headline = "5 AI TOOLS YOU WILL *ACTUALLY* USE EVERY DAY";
          s.bodyText = "Most AI tools are fun for one day and forgotten the next.\n\nThese five stayed in the daily workflow — writing, research, images, notes and automation.";
        } else if (tplParam === 9) {
          s.image = "/demo/demo-media.jpg";
          s.headline = "China is turning LED screens into *real moving 3D* displays";
        } else if (tplParam === 10) {
          s.image = "/demo/demo-media.jpg";
        } else if (tplParam === 11) {
          s.image = "/demo/demo-cover.jpg";
          s.headline = "THIS ROBOT JUST LEARNED TO *COOK DINNER* ON ITS OWN";
        } else if (tplParam === 12) {
          s.image = "/demo/demo-media.jpg";
          s.headline = "Senators press Jensen Huang on AI *chip exports*";
        } else if (tplParam === 13) {
          s.xName = "Binkg";
          s.xHandle = "@dummerspast39";
          s.bodyText = "🚨BREAKING: Anthropic caught an unreleased model inventing its own secret language so Anthropic couldn't read its thoughts.\n\nThen it kept thinking in Gaberil. NOBODY can read what it thought after that.";
          s.xTime = "4:26 PM · Dec 9, 2026";
          s.xViews = "2.9M";
          s.xReplies = "841"; s.xReposts = "1.8K"; s.xLikes = "15K"; s.xBookmarks = "7.6K";
        } else if (tplParam === 15) {
          applyQcProfile(s);
          s.bodyText = "You don't need to be an expert to post about AI.\n\nPost what you learned today.\n\nIn six months, your old posts become proof that you were building while everyone else was waiting to feel ready.";
        } else if (tplParam === 16) {
          s.image = "/demo/demo-cover.jpg";
          s.headline = "Claude can now draw history cartoons with one skill. One page got 8M views. Brands pay $500 for one video.";
        } else if (tplParam === 14) {
          s.headline = "PICK A STORY WITH A MAP AND MONEY";
          s.subheadline = "Turn on web search. Stories about a place, a price and a twist get the most views.";
          s.bodyText = "I run a faceless page with 60 second map stories. Use web search to find 10 true stories where a place and a price tell the whole story, like the US buying Alaska for $7.2 million. For each one give me the year, the place, the price and the twist. Pick the best one and write the script as 12 beats. Each beat: one caption under 6 words, what the map shows and how many seconds it stays. Check every date and number.";
        }
        setSlides([s]);
      } else {
        setSlides(demoSlides());
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // history snapshots
  useEffect(() => {
    if (!slides) return;
    if (prevRef.current === null) { prevRef.current = slides; return; }
    if (restoringRef.current) {
      restoringRef.current = false;
      prevRef.current = slides;
      return;
    }
    if (prevRef.current !== slides) {
      setPast((p) => [...p.slice(-59), prevRef.current]);
      setFuture([]);
      prevRef.current = slides;
    }
  }, [slides]);

  function undo() {
    if (!past.length || !slides) return;
    const prev = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture((f) => [slides, ...f]);
    restoringRef.current = true;
    setSlides(prev);
    setCurrent((c) => Math.min(c, prev.length - 1));
  }
  function redo() {
    if (!future.length || !slides) return;
    const next = future[0];
    setFuture(future.slice(1));
    setPast((p) => [...p, slides]);
    restoringRef.current = true;
    setSlides(next);
    setCurrent((c) => Math.min(c, next.length - 1));
  }

  // Desktop keyboard shortcuts: Ctrl/Cmd+Z undo, Ctrl+Shift+Z / Ctrl+Y redo.
  useEffect(() => {
    function onKey(e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.target?.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redo(); }
      else if (k === "c" && sel) { clipRef.current = sel; }
      else if (k === "v" && clipRef.current) { e.preventDefault(); duplicateSelection(clipRef.current); }
      else if (k === "d" && sel) { e.preventDefault(); duplicateSelection(sel); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (slide && mainRef.current) renderSlide(mainRef.current, slide, accent);
  }, [slide, accent, slides]);

  // Video preview: while the current slide carries a video (main slot or
  // gol inset), play it and repaint the canvas on rAF through the SAME
  // renderSlide path (per-canvas sequence guard intact). One render in
  // flight at a time; leaving the slide / pausing stops the loop.
  const hasVideo = !!slide && ((slide.mediaType === "video" && !!slide.image) || (slide.mediaType2 === "video" && !!slide.image2) || (slide.elements || []).some((e) => e.kind === "image" && e.mediaType === "video" && e.src));
  useEffect(() => { setVidPlaying(true); }, [current]);
  useEffect(() => {
    if (!hasVideo || !slide) return;
    let stop = false;
    let busy = false;
    (async () => {
      const els = [];
      let mainV = null;
      if (slide.mediaType === "video" && slide.image) { const v = await getVideoEl(slide.image); if (v) { els.push(v); mainV = v; } }
      if (slide.mediaType2 === "video" && slide.image2) { const v = await getVideoEl(slide.image2); if (v) els.push(v); }
      for (const fe of slide.elements || []) {
        if (fe.kind === "image" && fe.mediaType === "video" && fe.src) { const vf = await getVideoEl(fe.src); if (vf) els.push(vf); }
      }
      if (stop || !els.length) return;
      for (const v of els) {
        v.loop = slide.videoLoop !== false;
        // Preview sound (owner's ask, 2026-12-09): elements are born
        // muted (autoplay rule) — the Sound toggle unmutes ONLY the
        // main media of the current slide; inset/free videos stay mute.
        v.muted = !(soundOn && v === mainV);
        if (vidPlaying) { try { await v.play(); } catch {} } else v.pause();
      }
      if (!vidPlaying) return;
      const tick = async () => {
        if (stop) return;
        if (!busy && mainRef.current) {
          busy = true;
          try { await renderSlide(mainRef.current, slide, accent); } catch {}
          busy = false;
        }
        if (!stop) rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(rafRef.current);
      if (slide.mediaType === "video" && slide.image) getVideoEl(slide.image).then((v) => v && v.pause());
      if (slide.mediaType2 === "video" && slide.image2) getVideoEl(slide.image2).then((v) => v && v.pause());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasVideo, slide, accent, vidPlaying, soundOn]);

  const update = useCallback(
    (patch) => {
      setSlides((prev) => prev.map((s, i) => (i === current ? { ...s, ...patch } : s)));
    },
    [current]
  );

  const st = styleOf(slide);
  const setStyle = (patch) => update({ style: { ...styleOf(slide), ...patch } });

  // ---- Free elements (duplication layer) ----
  const elCounter = useRef(0);
  const newElId = () => `f${Date.now().toString(36)}${(elCounter.current += 1)}`;
  const freeEls = (s) => (s?.elements || []);
  const freeSel = sel?.startsWith("free:") ? freeEls(slide).find((e) => e.id === sel.slice(5)) : null;
  const selName = sel?.startsWith("free:")
    ? (freeSel?.kind === "text" ? "Free Text" : "Free Image")
    : ELNAMES[sel];
  function updateEl(id, patch) {
    setSlides((prev) => prev.map((s, i) => (i === current
      ? { ...s, elements: freeEls(s).map((el) => (el.id === id ? { ...el, ...patch } : el)) }
      : s)));
  }
  function addEl(el) {
    setSlides((prev) => prev.map((s, i) => (i === current
      ? { ...s, elements: [...freeEls(s), el] }
      : s)));
    setSel(`free:${el.id}`);
  }
  function deleteEl(id) {
    setSlides((prev) => prev.map((s, i) => (i === current
      ? { ...s, elements: freeEls(s).filter((el) => el.id !== id) }
      : s)));
    setSel(null);
  }

  // ---- Copy / duplicate (Canva behaviour): a copy becomes a FREE element ----
  const clipRef = useRef(null);
  const uploadTargetRef = useRef(null);
  const quickUploadRef = useRef(null);

  function duplicateSelection(target = sel) {
    if (!target || !slide) return;
    const stl = styleOf(slide);
    if (target.startsWith("free:")) {
      const src = freeEls(slide).find((e) => e.id === target.slice(5));
      if (!src) return;
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = newElId();
      if (copy.kind === "text") {
        // Offset by a full block height, never +36px: a smaller offset than
        // one line step interleaves the copy's lines with the original's.
        const h = measureFreeText(copy).h;
        let ny = src.y + h + 24;
        if (ny + h > cdims.h - 16) ny = src.y - h - 24;
        copy.y = ny >= 16 ? ny : src.y + 36;
      }
      else { copy.cx += 36; copy.cy += 36; }
      addEl(copy);
      showToast("Copy hoiche ✓");
      return;
    }
    if (target === "headline") {
      // The copy must NEVER land interleaved with the original: the old +36px
      // offset is smaller than one line step, so the copy's lines painted into
      // the original's line gaps (the "lines overlapping" bug). Place the copy
      // a FULL block height away — below the original if it fits on canvas,
      // else above it, else centred — so the two blocks can never overlap.
      // Placement reads the SAME measured layout the painter uses, per
      // template family (Template 7 used to read the COVER layout here,
      // so End Card copies landed at cover-geometry positions).
      const tN = Number(slide.template);
      const isT3 = tN === 3;
      const isT9 = tN === 9;
      const isT12 = tN === 12;
      const isT7 = tN === 7 || tN === 11;
      const mNews = isT3 ? measureNews(slide) : null;
      const mEnd = isT7 ? measureEndCard(slide) : null;
      const mTricks = isT12 ? measureTricks(slide) : null;
      const L = isT3 || isT7 || isT12 ? null : isT9 ? measureReel(slide) : measureCover(slide);
      const fitSize = isT3 ? mNews.size : isT7 ? mEnd.size : isT12 ? mTricks.size : L.size;
      const origTop = isT3 ? mNews.top : isT7 ? mEnd.y : isT9 ? L.capTop - 16 : isT12 ? mTricks.capTop - 16 : L.topY;
      const origBlockH = isT3 ? mNews.blockH : isT7 ? mEnd.total : isT12 ? mTricks.blockH : L.blockH;
      const el = {
        id: newElId(), kind: "text", text: slide.headline || "",
        x: headlineGeom(tN, stl).x + headlineXClamp(tN, stl),
        y: 0,
        size: fitSize,
        color: stl.headlineColor || "#FFFFFF", opacity: 100, caps: !!stl.uppercase,
        fontFamily: stl.fontFamily || "Anton",
        maxW: headlineGeom(tN, stl).maxW,
      };
      const copyH = measureFreeText(el).h;
      const blockH = Math.max(origBlockH, copyH);
      const GAP = 40, EDGE = 16, CH = cdims.h;
      let y = origTop + blockH + GAP;
      if (y + copyH > CH - EDGE) y = origTop - copyH - GAP;
      if (y < EDGE) y = Math.max(EDGE, Math.round((CH - copyH) / 2));
      el.y = y;
      addEl(el);
      showToast("Headline copy hoiche ✓");
      return;
    }
    if (target === "handle") {
      addEl({ id: newElId(), kind: "text", text: stl.handle || "", x: 320, y: 260, size: stl.handleSize || 46, color: "#F2F0EB", opacity: 100, caps: false, fontFamily: "SerifIt", maxW: 700 });
      showToast("Handle Line copy hoiche ✓");
      return;
    }
    if (target === "body") {
      addEl({ id: newElId(), kind: "text", text: slide.bodyText || "", x: 90, y: 140, size: stl.bodySize || 41, color: "#F2F2F0", opacity: 100, caps: false, fontFamily: "LSans", maxW: 940 });
      showToast("Body copy hoiche ✓");
      return;
    }
    if (target === "cta") {
      addEl({ id: newElId(), kind: "text", text: slide.ctaText || "", x: 90, y: 580, size: (stl.bodySize || 41) + 2, color: "#FFFFFF", opacity: 100, caps: false, fontFamily: "LSansB", maxW: 940 });
      showToast("CTA copy hoiche ✓");
      return;
    }
    if (target === "inset") {
      if (!slide.image2) { showToast("Gol chobi nai — age upload koro"); return; }
      const [cx, cy] = insetCenter(stl);
      addEl({ id: newElId(), kind: "image", src: slide.image2, mediaType: slide.mediaType2 || "image", shape: "circle", cx: cx + 44, cy: cy + 44, w: stl.insetSize * 2, h: stl.insetSize * 2, corner: 28, ring: !!stl.insetRing });
      showToast("Gol chobi copy hoiche ✓");
      return;
    }
    if (target === "photo" || target === "card") {
      if (!slide.image) { showToast("Media nai — age upload koro"); return; }
      if (target === "photo") {
        addEl({ id: newElId(), kind: "image", src: slide.image, mediaType: slide.mediaType || "image", shape: "rect", cx: 540, cy: 675, w: 560, h: 700, corner: 28, ring: false });
      } else {
        const r = cardRect(Number(slide.template), stl);
        if (!r) return;
        addEl({ id: newElId(), kind: "image", src: slide.image, mediaType: slide.mediaType || "image", shape: "rect", cx: r.x + r.w / 2 + 36, cy: r.y + r.h / 2 + 36, w: r.w, h: r.h, corner: stl.cardRadius, ring: false });
      }
      showToast("Media copy hoiche ✓");
    }
  }

  function duplicateSub() {
    if (!slide) return;
    const stl = styleOf(slide);
    const y = Number(slide.template) === 3
      ? measureNews(slide).top + measureNews(slide).blockH + 28
      : Number(slide.template) === 9
        ? measureReel(slide).mediaY + 900
        : measureCover(slide).topY + measureCover(slide).blockH + 28;
    addEl({ id: newElId(), kind: "text", text: slide.subheadline || "", x: 70, y, size: stl.subSize || 52, color: stl.subColor || "#FFFFFF", opacity: stl.subOpacity ?? 85, caps: !!stl.subCaps, fontFamily: stl.fontFamily || "Anton", maxW: 940 });
    showToast("Subheadline copy hoiche ✓");
  }

  // Inset layer "behind": generate a subject cutout of the cover photo ONCE
  // (on-device, @imgly/background-removal), cache it on the slide keyed to
  // the photo. Any failure leaves the inset on top with a plain note.
  async function enableBehind() {
    if (!slide?.image) { showToast("Age cover photo dao"); return; }
    if (slide.mediaType === "video") { showToast("Video cover a pichone layer hobe na"); return; }
    const key = mediaKey(slide.image);
    if (slide.cutout && slide.cutoutKey === key) { setStyle({ insetLayer: "behind" }); return; }
    setCutoutBusy(true);
    try {
      const { removeBackground } = await import("@imgly/background-removal");
      const srcBlob = await (await fetch(slide.image)).blob();
      // Model files are served locally from /imgly-data (no CDN download —
      // works offline and in restricted networks); small model + CPU.
      const out = await removeBackground(srcBlob, {
        publicPath: `${window.location.origin}/imgly-data/`,
        model: "small",
        device: "cpu",
        output: { format: "image/png", quality: 1 },
      });
      const dataUrl = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = rej;
        r.readAsDataURL(out);
      });
      update({ cutout: dataUrl, cutoutKey: key });
      setStyle({ insetLayer: "behind" });
      showToast("Character cutout ready ✓");
    } catch (err) {
      console.error("cutout failed", err);
      showToast("Cutout holo na — inset uporei thaklo");
    } finally {
      setCutoutBusy(false);
    }
  }

  // Quick-bar upload: one hidden input, target decided by the button pressed.
  function openQuickUpload(kind, id) {
    uploadTargetRef.current = { kind, id };
    quickUploadRef.current?.click();
  }
  function onQuickUpload(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const t = uploadTargetRef.current;
    const mt = f.type?.startsWith("video/") ? "video" : "image";
    readFile(f, (d) => {
      if (!t) return;
      if (t.kind === "main") update({ image: d, mediaType: mt });
      else if (t.kind === "inset") update({ image2: d, mediaType2: mt });
      else if (t.kind === "free") updateEl(t.id, { src: d, mediaType: mt });
      showToast("Media bodlaiche ✓");
    });
  }

  function readFile(file, cb) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => cb(String(reader.result));
    reader.readAsDataURL(file);
  }

  function addSlide() {
    setSlides((prev) => [...prev, blankSlide(prev[current]?.template || 1)]);
    setCurrent(slides.length);
  }
  function addEndCard() {
    setSlides((prev) => [...prev, endCardSlide()]);
    setCurrent(slides.length);
    setCat(null);
    showToast("End card jog hoiche ✓");
  }
  function dupSlide(i = current) {
    setSlides((prev) => {
      const copy = [...prev];
      copy.splice(i + 1, 0, JSON.parse(JSON.stringify(prev[i])));
      return copy;
    });
    setCurrent(i + 1);
  }
  function delSlide(i = current) {
    if (slides.length <= 1) return;
    setSlides((prev) => prev.filter((_, x) => x !== i));
    setCurrent(i === current ? Math.max(0, current - 1) : i < current ? current - 1 : current);
  }
  function moveSlide(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= slides.length) return;
    setSlides((prev) => {
      if (!prev[i] || !prev[j]) return prev;
      const copy = [...prev];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
    setCurrent(j);
  }
  function move(dir) {
    moveSlide(current, dir);
  }
  function applyStyleToAll() {
    const style = JSON.parse(JSON.stringify(styleOf(slide)));
    setSlides((prev) => prev.map((s) => ({ ...s, style: { ...style } })));
    showToast("Style sob slide e boshaiche ✓");
  }

  // ---- Canva-style download flow ----
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    // Attached to the DOM: a detached anchor's synthetic click is
    // unreliable for downloads on Android Chrome.
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // Export files are rendered AHEAD of the tap (see the pre-render effect
  // near the download state) and cached here. Why: rendering after the tap takes seconds on
  // a slow phone — longer than Chrome's ~5s user-activation window — so
  // by the time a.click() fires the download no longer counts as
  // user-initiated. Chrome allows the first such "automatic" download and
  // then silently blocks every later one until the page is refreshed.
  // With the blob already rendered, the tap can fire the download
  // synchronously, inside the gesture.
  function dlKey(i) {
    const quality = dlQualityMode === "high" ? 92 : 70;
    return [i, dlFormat, dlScale, quality, dlVideoMode, dlEngine, accent, JSON.stringify(slides?.[i] || null)].join("|");
  }

  function dlFileCached(i) {
    const cache = dlCacheRef.current;
    const key = dlKey(i);
    let entry = cache.get(key);
    if (!entry) {
      entry = { file: null, promise: null };
      entry.promise = slideFile(i, dlQualityMode === "high" ? 92 : 70)
        .then((f) => { entry.file = f; return f; })
        .catch((e) => { cache.delete(key); throw e; });
      entry.promise.catch(() => {}); // pre-render failures surface on tap, not as unhandled rejections
      cache.set(key, entry);
      while (cache.size > 12) cache.delete(cache.keys().next().value);
    }
    return entry;
  }

  async function renderScaled(slide) {
    const tmp = document.createElement("canvas");
    await renderSlide(tmp, slide, accent);
    if (dlScale === 1) return tmp;
    const out = document.createElement("canvas");
    out.width = Math.round(tmp.width * dlScale);
    out.height = Math.round(tmp.height * dlScale);
    const ctx = out.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tmp, 0, 0, out.width, out.height);
    return out;
  }

  const isVidSlide = (s) => s?.mediaType === "video" && !!s?.image;

  // ---- Server-side video render (render worker on the Lightsail box) ----
  // The phone bake below plays the clip in real time through
  // MediaRecorder — slow, and the file can balloon. The worker instead
  // gets: the source video, a transparent overlay PNG of the slide's
  // static art (headline/shade/frame, media window knocked out) and a
  // geometry spec; ffmpeg cover-fits the video into the window exactly
  // like coverDraw does and lays the overlay on top. Any failure falls
  // back to the phone bake.
  async function getServerAuth() {
    const cur = serverRef.current;
    if (cur?.dead) throw new Error("render server off");
    if (cur && cur.exp > Date.now() + 60_000) return cur;
    try {
      const r = await fetch("/api/render/sign", { method: "POST" });
      if (!r.ok) throw new Error("sign fail");
      const j = await r.json();
      serverRef.current = { url: j.url, token: j.token, exp: j.exp };
      return serverRef.current;
    } catch (e) {
      serverRef.current = { dead: true };
      throw e;
    }
  }

  // Server route limits (V1): native scale only, the main media slot
  // must be the slide's ONLY video (inset / free-element videos stay on
  // the phone bake), and the template must expose a media window.
  function serverEligible(s) {
    if (dlScale !== 1) return false;
    if (![1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 16].includes(Number(s?.template))) return false;
    if (s.mediaType2 === "video" && s.image2) return false;
    if (Number(s.template) === 12 && styleOf(s).preset === "dcard" && s.mediaType4 === "video" && s.image4) return false;
    if ((s.elements || []).some((e) => e.kind === "image" && e.mediaType === "video" && e.src)) return false;
    return true;
  }

  function roundRectPath2(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // Render the slide WITHOUT its main media, then knock the media
  // window out to transparency so the worker's video shows through.
  async function buildOverlayBlob(s) {
    if (Number(s.template) === 12 && styleOf(s).preset === "double" && s.image2) await loadMedia(s.image2, s.mediaType2);
    if (Number(s.template) === 12 && styleOf(s).preset === "dcard" && s.image4) await loadMedia(s.image4, s.mediaType4);
    const v = await getVideoEl(s.image);
    const win = videoWindow(s, v);
    if (!win) throw new Error("no media window");
    const c = document.createElement("canvas");
    await renderSlide(c, s, accent, { omitMainMedia: true });
    const ctx = c.getContext("2d");
    if (win.punch === "rect") {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000";
      ctx.fillRect(win.rect.x, win.rect.y, win.rect.w, win.rect.h);
      ctx.restore();
    } else if (win.punch === "round") {
      const ins = win.inset || 0;
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000";
      roundRectPath2(ctx, win.rect.x + ins, win.rect.y + ins,
        win.rect.w - ins * 2, win.rect.h - ins * 2, (win.radius || 0) - ins);
      ctx.fill();
      ctx.restore();
    }
    // The Card Reel punch erases the in-card watermark; repaint it.
    if (win.watermark) await paintCardWatermark(ctx, s);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    if (!blob) throw new Error("overlay fail");
    return { win, blob };
  }

  async function serverVideoSlide(s, idx) {
    const auth = await getServerAuth();
    const { win, blob: overlayBlob } = await buildOverlayBlob(s);
    const st = styleOf(s);
    const spec = {
      canvas: win.canvas,
      rect: win.rect,
      zoom: st.imgZoom || 1,
      fx: (st.imgX ?? 50) / 100,
      fy: (st.imgY ?? 50) / 100,
      offX: st.imgOffX || 0,
      offY: st.imgOffY || 0,
      brightness: st.brightness ?? 1,
      saturation: st.saturation ?? 1,
      contrast: st.contrast ?? 1,
      flipX: !!st.flipX,
      fit: st.mediaFit === "fit" ? "contain" : "cover",
    };
    const vBlob = await (await fetch(s.image)).blob();
    const fd = new FormData();
    fd.append("spec", JSON.stringify(spec));
    fd.append("video", vBlob, `slide-${idx + 1}-src.mp4`);
    fd.append("overlay", overlayBlob, "overlay.png");
    setDlBusy(`Slide ${idx + 1} — server e upload hoiteche…`);
    const r = await fetch(`${auth.url}/jobs`, {
      method: "POST",
      headers: { "x-worker-token": auth.token },
      body: fd,
    });
    if (!r.ok) throw new Error(`server job fail (${r.status})`);
    const { id } = await r.json();
    const deadline = Date.now() + 9 * 60 * 1000;
    for (;;) {
      await new Promise((res) => setTimeout(res, 2500));
      const pr = await fetch(`${auth.url}/jobs/${id}`, {
        headers: { "x-worker-token": auth.token },
      });
      if (!pr.ok) throw new Error("server status fail");
      const pj = await pr.json();
      if (pj.status === "done") break;
      if (pj.status === "error") throw new Error(pj.error || "render error");
      if (Date.now() > deadline) throw new Error("server timeout");
      setDlBusy(`Slide ${idx + 1} — server e render hoiteche…`);
    }
    const fr = await fetch(`${auth.url}/jobs/${id}/file`, {
      headers: { "x-worker-token": auth.token },
    });
    if (!fr.ok) throw new Error("server download fail");
    const blob = await fr.blob();
    return { blob, name: `slide-${idx + 1}.mp4` };
  }

  // Bake a video slide into a real video file: play the source once (no
  // loop) while the slide renderer paints every frame onto a stream canvas.
  async function exportVideoSlide(s) {
    const v = await getVideoEl(s.image);
    if (!v) throw new Error("video load fail");
    const wasLoop = v.loop;
    v.loop = false;
    const slideC = document.createElement("canvas");
    v.pause();
    try { v.currentTime = 0; } catch {}
    await new Promise((r) => {
      const t = setTimeout(r, 700);
      v.onseeked = () => { clearTimeout(t); r(); };
    });
    // Render once first: the output canvas takes the SLIDE's canvas size
    // (1080×1920 for the Reel Frame, 1080×1350 for carousels).
    await renderSlide(slideC, s, accent);
    // Fast path (Reel Frame with no free elements): everything in the
    // frame is static except the media window. A full renderSlide per
    // frame costs ~130 ms on a slow device — the bake dropped to ~7 fps
    // on a 65 s test. So: keep this first render as the static base and
    // per frame repaint ONLY the media lane with the live video frame.
    const fastReel = Number(s.template) === 9 && !(s.elements && s.elements.length);
    // Card Reel fast path: the black frame is static too — per frame only
    // the card's media + watermark are repainted (paintCardMediaFrame).
    const fastCard = Number(s.template) === 10 && !(s.elements && s.elements.length);
    let cardWmImg = null;
    if (fastCard && styleOf(s).wmImage) {
      try { cardWmImg = await loadMedia(styleOf(s).wmImage, "image"); } catch {}
    }
    let baseC = null;
    if (fastReel || fastCard) {
      baseC = document.createElement("canvas");
      baseC.width = slideC.width;
      baseC.height = slideC.height;
      baseC.getContext("2d").drawImage(slideC, 0, 0);
    }
    const out = document.createElement("canvas");
    out.width = Math.round(slideC.width * dlScale);
    out.height = Math.round(slideC.height * dlScale);
    const octx = out.getContext("2d");
    const mime = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"]
      .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
    // Quality (owner's rule, 2026-12-02: any-length video must download
    // in HIGH resolution and stay intact): without an explicit bitrate
    // MediaRecorder defaults to ~0.25 Mbps at 1080×1920 — measured on a
    // 65s test clip: mush. 20 Mbps keeps the bake near source quality.
    const recOpts = { videoBitsPerSecond: 20_000_000 };
    if (mime) recOpts.mimeType = mime;
    const rec = new MediaRecorder(out.captureStream(30), recOpts);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    octx.drawImage(slideC, 0, 0, out.width, out.height);
    rec.start(250);
    // The recording is driven by the media element's OWN end — an
    // 'ended' listener + a wall-clock safety net on a timer. (The old
    // code checked both inside the rAF paint loop; if frames stall,
    // the check stalls with them and the ending can be cut or hang.)
    const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 10;
    const ended = new Promise((resolve) => {
      if (v.ended) return resolve();
      v.addEventListener("ended", resolve, { once: true });
      setTimeout(resolve, (dur + 3) * 1000);
    });
    try { await v.play(); } catch {}
    const paintFrame = async () => {
      if (baseC) {
        octx.setTransform(dlScale, 0, 0, dlScale, 0, 0);
        octx.drawImage(baseC, 0, 0);
        if (fastCard) paintCardMediaFrame(octx, s, v, cardWmImg);
        else paintReelMediaFrame(octx, s, v);
        octx.setTransform(1, 0, 0, 1, 0, 0);
      } else {
        await renderSlide(slideC, s, accent);
        octx.drawImage(slideC, 0, 0, out.width, out.height);
      }
    };
    let painting = true;
    (async () => {
      let busy = false;
      while (painting) {
        if (!busy) {
          busy = true;
          try { await paintFrame(); } catch {}
          busy = false;
        }
        await new Promise((r) => requestAnimationFrame(r));
      }
    })();
    await ended;
    painting = false;
    // Final paint of the last frame + a short settle so the recorder
    // flushes the tail before stopping (no dropped ending).
    try { await paintFrame(); } catch {}
    await new Promise((r) => setTimeout(r, 200));
    rec.stop();
    await stopped;
    v.loop = wasLoop;
    v.pause();
    const type = rec.mimeType || mime || "video/webm";
    return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm" };
  }

  async function slideFile(i, quality) {
    const s = slides[i];
    if (isVidSlide(s) && dlVideoMode === "video" && typeof window !== "undefined") {
      // Server chosen + eligible: server ONLY. The phone bake freezes
      // on long videos (canvas/MediaRecorder stalls on the phone), so
      // a silent fallback handed the owner a frozen file (2026-12-10).
      // Retry once, then fail loudly — never bake on the phone unless
      // the owner explicitly picked Phone.
      if (dlEngine === "server" && serverEligible(s)) {
        try {
          return await serverVideoSlide(s, i);
        } catch (e) {
          setDlBusy(`Slide ${i + 1} — server abar try hoiteche…`);
          serverRef.current = null;
          return await serverVideoSlide(s, i);
        }
      }
      if (window.MediaRecorder) {
        setDlBusy(`Slide ${i + 1} — video render hoiteche…`);
        const { blob, ext } = await exportVideoSlide(s);
        return { blob, name: `slide-${i + 1}.${ext}` };
      }
    }
    const c = await renderScaled(s);
    const bytes = await canvasToBytes(c, dlFormat, quality);
    return {
      blob: new Blob([bytes], { type: dlFormat === "jpg" ? "image/jpeg" : "image/png" }),
      name: `slide-${i + 1}.${dlFormat}`,
    };
  }

  async function doDownload() {
    const idxs = [...dlSel].sort((a, b) => a - b);
    if (!idxs.length || dlBusy) return;
    try {
      if (idxs.length === 1) {
        const entry = dlFileCached(idxs[0]);
        if (entry.file) {
          // Already pre-rendered: fire NOW, synchronously in the tap, so
          // the download keeps its user-gesture status.
          triggerDownload(entry.file.blob, entry.file.name);
        } else {
          setDlBusy(`Slide ${idxs[0] + 1} render hoiteche…`);
          const f = await entry.promise;
          triggerDownload(f.blob, f.name);
        }
      } else {
        const entries = idxs.map((i) => dlFileCached(i));
        let rendered;
        if (entries.every((e) => e.file)) {
          rendered = entries.map((e) => e.file);
        } else {
          rendered = [];
          for (let k = 0; k < idxs.length; k++) {
            setDlBusy(`Slide ${idxs[k] + 1} of ${slides.length}…`);
            rendered.push(await entries[k].promise);
          }
        }
        const files = [];
        for (const f of rendered) {
          files.push({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) });
        }
        const base = (name || "carousel").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "carousel";
        triggerDownload(makeZip(files), `${base}.zip`);
      }
      setDlBusy("Done ✓");
      showToast("Download hoiche ✓");
      setTimeout(() => { setDlOpen(false); setDlBusy(""); }, 800);
    } catch {
      setDlBusy("");
      showToast("Download fail hoiche");
    }
  }

  // Core persist used by BOTH manual save and autosave. No prompts.
  async function persist(finalName = name || "Notun carousel") {
    const v = verRef.current;
    setSaving(true);
    try {
      if (projectId) {
        const r = await fetch(`/api/projects/${projectId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: finalName, slides }),
        });
        if (!r.ok) return false;
        setName(finalName);
      } else {
        const r = await fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: finalName, slides }),
        });
        if (!r.ok) return false;
        const d = await r.json();
        setProjectId(d.project.id);
        setName(finalName);
        router.replace(`/editor?id=${d.project.id}`);
      }
      // Only clear dirty if nothing newer was edited while we were saving.
      if (verRef.current === v) setDirty(false);
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    let finalName = name;
    if (!projectId || !finalName) {
      finalName = window.prompt("Carousel er nam daw:", finalName || "Notun carousel");
      if (!finalName) return false;
    }
    const ok = await persist(finalName);
    showToast(ok ? "Save hoiche ✓" : "Save holo na");
    return ok;
  }

  // ---- "…" menu actions ----
  async function goHome() {
    if (dirty) {
      const ok = window.confirm("Save hoy nai emon change ache. OK dile age save kore home jabo; Cancel dile save na korei jabo.");
      if (ok) {
        const s = await save();
        if (!s) return; // save cancel/fail hole home jabo na
      }
    }
    router.push("/");
  }

  async function commitRename() {
    const v = renameVal.trim();
    setRenaming(false);
    if (!v || v === name) return;
    setName(v);
    if (projectId) {
      await fetch(`/api/projects/${projectId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: v, slides }),
      });
    }
    showToast("Nam bodle geche ✓");
  }

  function newProject() {
    if (dirty && !window.confirm("Save hoy nai emon change ache. Notun carousel khulba?")) return;
    const s = blankSlide(1);
    s.image = "/demo/demo-cover.jpg";
    s.headline = "ANTHROPIC JUST PUT A *SPEED LIMIT* ON ITS OWN AI";
    loadedRef.current = false;
    setSlides([s]);
    setCurrent(0);
    setProjectId(null);
    setName("");
    setDirty(false);
    setMenuOpen(false);
    router.replace("/editor");
    showToast("Notun carousel ✓");
  }

  async function makeCopy() {
    const r = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `${name || "Notun carousel"} (copy)`, slides }),
    });
    if (!r.ok) { showToast("Copy holo na"); return; }
    const d = await r.json();
    loadedRef.current = false;
    setProjectId(d.project.id);
    setName(d.project.name);
    setSlides(d.project.slides);
    setDirty(false);
    setMenuOpen(false);
    router.replace(`/editor?id=${d.project.id}`);
    showToast("Copy khula hoiche ✓");
  }

  async function deleteProject() {
    if (!window.confirm("Ei carousel delete korba? Undo hobe na.")) return;
    if (projectId) await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
    setMenuOpen(false);
    router.push("/library");
  }

  // ---- Version history ----
  async function loadVersions() {
    if (!projectId) { setVersions([]); return; }
    try {
      const r = await fetch(`/api/projects/${projectId}/versions`);
      if (r.ok) {
        const d = await r.json();
        setVersions(d.versions || []);
        return;
      }
    } catch { /* fall through */ }
    setVersions([]);
  }

  async function restoreVer(v) {
    if (!window.confirm("Ei version restore korba? Ekhon kar obostha history te save hoye jabe, pore ferot ana jabe.")) return;
    setHistBusy(v.id);
    try {
      const r = await fetch(`/api/projects/${projectId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: v.id }),
      });
      if (!r.ok) { showToast("Restore holo na"); return; }
      const d = await r.json();
      loadedRef.current = false;
      setSlides(d.project.slides?.length ? d.project.slides : demoSlides());
      setName(d.project.name || "");
      setCurrent(0);
      setDirty(false);
      showToast("Restore hoiche ✓");
      loadVersions();
    } finally {
      setHistBusy("");
    }
  }

  async function deleteVer(v) {
    if (!window.confirm("Ei version muche felba? Ferot ana jabe na.")) return;
    setHistBusy(v.id);
    try {
      const r = await fetch(`/api/projects/${projectId}/versions?versionId=${v.id}`, { method: "DELETE" });
      if (!r.ok) { showToast("Delete holo na"); return; }
      showToast("Version muchha hoiche ✓");
      loadVersions();
    } finally {
      setHistBusy("");
    }
  }

  function onMenuUpload(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const mt = f.type?.startsWith("video/") ? "video" : "image";
    readFile(f, (d) => {
      setMenuOpen(false);
      if (!slide.image) {
        update({ image: d, mediaType: mt });
        showToast("Media boshaiche ✓");
      } else {
        const s = blankSlide(Number(slide.template));
        s.image = d;
        s.mediaType = mt;
        setSlides((prev) => {
          const nx = [...prev];
          nx.splice(current + 1, 0, s);
          return nx;
        });
        setCurrent(current + 1);
        showToast("Notun slide e media geche ✓");
      }
    });
  }

  if (!slides || !slide) {
    return (
      <Shell>
        <div className="sub">Loading editor...</div>
      </Shell>
    );
  }

  const tpl = TEMPLATES.find((t) => t.id === Number(slide.template)) || TEMPLATES[0];
  const needs = tpl.needs;
  const isCover = [1, 2].includes(Number(slide.template));
  const isReel = Number(slide.template) === 9;
  const isCardReel = Number(slide.template) === 10;
  const hasHandle = isCover || isReel; // covers: Handle Line · reel: post header
  // Reel Frame: the frame-move slider shows the EFFECTIVE offset — with
  // reelMediaY = 0 the lane auto-centres under the headline, so the
  // slider starts from that centred spot instead of the top base.
  const reelEff = isReel ? (() => {
    const d = dimsRef.current;
    const mh = d?.w ? reelMediaH(st, d.w, d.h) : 860;
    const L = measureReel(slide);
    const centred = reelMediaTop(L, mh) - (L.headBottom + 24);
    return { off: (st.reelMediaY || 0) || centred, max: Math.max(600, 1920 - 8 - mh - (L.headBottom + 24)) };
  })() : null;
  const isInner = [3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16].includes(Number(slide.template));
  const dlRefSlide = dlSel.size ? slides[Math.min(...dlSel)] : slide;
  const dlDims = canvasSize(dlRefSlide?.template, dlRefSlide ? styleOf(dlRefSlide) : undefined);
  const catLabel = CATS.find((c) => c.id === cat)?.label || "";
  const saveStatus = saving ? "Saving…" : dirty ? "Tap to save" : projectId ? "All changes saved" : "Tap to save";
  const topStatus = saving || dirty ? "Saving…" : projectId ? "All changes saved ✓" : "Not saved yet";
  const selBox = sel ? elBox(sel) : null;
  const yBounds = cat === "text" && needs.includes("headline") ? uporNichBounds() : { min: -260, max: 260 };
  // Cover shade pill position: the shade's painted top edge, shown while
  // the photo or headline is selected on a cover slide (Template 1/2).
  const shadeTop = isCover && (sel === "photo" || sel === "headline")
    ? coverShadeTop(st, measureCover(slide)) : null;
  // Empire Card shadow-edge pills (canvas px, from the shared layout):
  // the bottom gradient's top edge and the top shadow's bottom edge.
  // ALWAYS visible while an Empire Card slide is being edited — the
  // owner kept demanding the adjust option and could not find it when
  // it only appeared with the photo selected (2026-12-10). Same
  // wide-pill treatment as the covers' shade edge.
  const empireFade = Number(slide.template) === 12 && st.preset === "empire"
    ? (() => { const L = measureEmpire(slide); return { fadeY: L.photoH - L.fadeH, topY: Math.round((st.empireTopFadeH ?? 220) * L.k) }; })()
    : null;

  return (
    <Shell>
      <div className="topbar">
        <button className="iconbtn" onClick={goHome} aria-label="Home" title="Home">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></svg>
        </button>
        <div className="tb-title">
          <h1 style={{ fontSize: 21 }}>Editor — {tpl.name}</h1>
          <div className="sub">{name || "Notun carousel"} · {slides.length} slide</div>
        </div>
        <div className={`savestatus${saving || dirty ? " busy" : ""}`} title="Autosave">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.5 18a4.5 4.5 0 0 0 .9-8.8A6 6 0 0 0 6.7 8.6 4.8 4.8 0 0 0 7 18z" />{!saving && !dirty && projectId && <path d="M9.5 14.5l2 2 3.5-4" />}</svg>
          <span>{topStatus}</span>
        </div>
        <div className="spacer" />
        <button className="btn tb-act" onClick={undo} disabled={!past.length}>↩ Undo</button>
        <button className="btn tb-act" onClick={redo} disabled={!future.length}>↪ Redo</button>
        <button className="btn tb-act" onClick={() => setHistOpen(true)}>History</button>
        <button className={`btn tb-act${guides ? " btn-main" : ""}`} onClick={() => setGuides(!guides)}>Guides</button>
        <div className="toggle tb-act">
          <button className={accent === "blue" ? "on" : ""} onClick={() => setAccent("blue")}>Nil</button>
          <button className={accent === "yellow" ? "on" : ""} onClick={() => setAccent("yellow")}>Holud</button>
        </div>
        <button className="iconbtn tb-act" onClick={save} aria-label="Save" title="Save">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v5h7V3" /><rect x="8" y="14" width="8" height="7" /></svg>
        </button>
        <button className="iconbtn tb-act" onClick={() => setDlOpen(true)} aria-label="Download" title="Download">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12" /><path d="M6 10l6 6 6-6" /><path d="M4 21h16" /></svg>
        </button>
        <button className="iconbtn iconbtn-main" onClick={() => setDlOpen(true)} aria-label="Export" title="Export">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3" /><path d="M6 9l6-6 6 6" /><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" /></svg>
        </button>
        <div className="menuwrap">
          <button className="iconbtn" onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu" title="Menu">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
          </button>
          {menuOpen && (<>
            <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
            <div className="menu-sheet">
              <div className="menu-name">
                {renaming ? (
                  <span className="menu-rename">
                    <input value={renameVal} autoFocus
                      onChange={(e) => setRenameVal(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") commitRename(); }} />
                    <button className="iconbtn" onClick={commitRename} aria-label="Rename save">✓</button>
                  </span>
                ) : (<>
                  <b>{name || "Notun carousel"}</b>
                  <button className="menu-pencil" onClick={() => { setRenameVal(name || ""); setRenaming(true); }} aria-label="Rename">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3l4 4L8 20l-5 1 1-5z" /></svg>
                  </button>
                </>)}
              </div>
              <div className="menu-info">{isReel || isCardReel ? "Instagram Reel (9:16)" : "Instagram Post (4:5)"} • {cdims.w}px × {cdims.h}px • {slides.length} slides</div>
              <div className="menu-list">
                <button className="menu-row" disabled={!past.length} onClick={() => { setMenuOpen(false); undo(); }}>
                  <svg {...svgP} width={19} height={19}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg><span>Undo</span>
                </button>
                <button className="menu-row" disabled={!future.length} onClick={() => { setMenuOpen(false); redo(); }}>
                  <svg {...svgP} width={19} height={19}><path d="m15 14 5-5-5-5" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></svg><span>Redo</span>
                </button>
                <button className="menu-row" onClick={newProject}>
                  <svg {...svgP} width={19} height={19}><path d="M12 5v14M5 12h14" /></svg><span>Create new carousel</span>
                </button>
                <button className="menu-row" onClick={() => uploadRef.current?.click()}>
                  <svg {...svgP} width={19} height={19}><path d="M12 17V5" /><path d="M6 11l6-6 6 6" /><path d="M4 21h16" /></svg><span>Upload files</span>
                </button>
                <button className="menu-row" onClick={makeCopy}>
                  <svg {...svgP} width={19} height={19}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg><span>Make a copy</span>
                </button>
                <button className="menu-row" onClick={() => { setMenuOpen(false); setGridOpen(true); }}>
                  <svg {...svgP} width={19} height={19}><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" /></svg><span>View all slides</span>
                </button>
                <button className="menu-row" onClick={() => { setMenuOpen(false); setHistOpen(true); }}>
                  <svg {...svgP} width={19} height={19}><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3 3" /></svg><span>Version history</span>
                </button>
                <button className="menu-row" onClick={() => setGuides(!guides)}>
                  <svg {...svgP} width={19} height={19}><path d="M4 3v18" /><path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" /></svg><span>Rulers and guides</span><span className="menu-right">{guides ? "On" : "Off"}</span>
                </button>
                <button className="menu-row" onClick={async () => { await save(); }}>
                  <svg {...svgP} width={19} height={19}><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v5h7V3" /><rect x="8" y="14" width="8" height="7" /></svg><span>Save</span><span className="menu-right">{saveStatus}</span>
                </button>
                <button className="menu-row" onClick={() => { setMenuOpen(false); setDlOpen(true); }}>
                  <svg {...svgP} width={19} height={19}><path d="M12 3v12" /><path d="M6 10l6 6 6-6" /><path d="M4 21h16" /></svg><span>Download</span>
                </button>
                <button className="menu-row danger" onClick={deleteProject}>
                  <svg {...svgP} width={19} height={19}><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></svg><span>Delete project</span>
                </button>
              </div>
            </div>
          </>)}
        </div>
        <input ref={uploadRef} type="file" accept="image/*,video/*" style={{ display: "none" }} onChange={onMenuUpload} />
        <input ref={quickUploadRef} type="file" accept="image/*,video/*" style={{ display: "none" }} onChange={onQuickUpload} />
      </div>

      <nav className="catbar">
        {CATS.map((c) => (
          <button key={c.id} className={`catbtn${cat === c.id ? " on" : ""}`}
            onClick={() => { if (cat === c.id) cycleSheet(); else { setCat(c.id); setSheetH(86); } }}>
            {c.icon}<span>{c.label}</span>
          </button>
        ))}
      </nav>

      <div className={`ed-layout${cat ? " panel-open" : ""}${sheetDrag ? " sheet-drag" : ""}`} style={{ "--sheet-h": `${sheetH}dvh` }}>
        <div className="stage">
          <div className="preview" style={{ aspectRatio: `${cdims.w} / ${cdims.h}`, ...(isReel || isCardReel ? { width: "min(400px, 100%)" } : {}) }}>
            <canvas ref={mainRef} width={cdims.w} height={cdims.h} />
            {guides && (
              <div className="guides">
                <div className="g-box" /><div className="g-v" /><div className="g-h" />
              </div>
            )}
            <div className="cv-overlay"
              onPointerDown={onCvDown} onPointerMove={onCvMove}
              onPointerUp={onCvUp} onPointerCancel={onCvUp}>
              {sel && selBox && (
                <div className="selbox" style={{
                  left: `${(selBox.x / cdims.w) * 100}%`, top: `${(selBox.y / cdims.h) * 100}%`,
                  width: `${(selBox.w / cdims.w) * 100}%`, height: `${(selBox.h / cdims.h) * 100}%`,
                }}>
                  <span className="selname" style={selBox.y < cdims.h * 0.14 ? { top: "auto", bottom: -27 } : undefined}>{selName}</span>
                  <span className="selbar" style={sel === "photo" ? { top: 6, left: 6 } : selBox.y < cdims.h * 0.14 ? { top: "auto", bottom: -64 } : undefined}
                    onPointerDown={(e) => e.stopPropagation()}>
                    <button onClick={() => duplicateSelection()}>Copy</button>
                    {sel === "headline" && st.subShow && !!(slide.subheadline || "").trim() && (
                      <button onClick={duplicateSub}>Copy sub</button>
                    )}
                    {sel === "photo" && (<>
                      <button onClick={() => setStyle({ imgX: 50, imgY: 50, imgOffX: 0, imgOffY: 0 })}>Reset position</button>
                      <button onClick={() => openQuickUpload("main")}>Upload</button>
                    </>)}
                    {sel === "headline" && <button onClick={() => setStyle({ headlineX: 0, headlineY: 0 })}>Reset position</button>}
                    {sel === "quote" && <button onClick={() => setStyle({ empireQuoteX: 0, empireQuoteY: 0 })}>Reset position</button>}
                    {sel === "wordmark" && <button onClick={() => setStyle({ empireWmX: 0, empireWmY: 0 })}>Reset position</button>}
                    {sel === "attribution" && <button onClick={() => setStyle({ empireAttrX: 0, empireAttrY: 0 })}>Reset position</button>}
                    {sel === "handle" && (<>
                      <button onClick={() => setStyle({ handleOffset: 0 })}>Reset position</button>
                    </>)}
                    {sel === "inset" && (<>
                      <button onClick={() => setStyle({ insetCX: null, insetCY: null })}>Reset position</button>
                      <button onClick={() => openQuickUpload("inset")}>Image upload</button>
                      {slide.image2 && <button onClick={() => update({ image2: "", mediaType2: "image" })}>Delete</button>}
                    </>)}
                    {sel === "card" && (<>
                      <button onClick={() => setStyle({ cardX: 0, cardY: 0 })}>Reset position</button>
                      <button onClick={() => openQuickUpload("main")}>Upload</button>
                      {slide.image && <button onClick={() => update({ image: "", mediaType: "image" })}>Clear</button>}
                    </>)}
                    {sel === "watermark" && (<>
                      <button onClick={() => setStyle({ wmX: 0, wmY: 0 })}>Reset position</button>
                      <button onClick={() => setStyle({ wmShow: false })}>Hide</button>
                    </>)}
                    {freeSel && (<>
                      {freeSel.kind === "image" && <button onClick={() => openQuickUpload("free", freeSel.id)}>Upload</button>}
                      <button onClick={() => deleteEl(freeSel.id)}>Delete</button>
                    </>)}
                  </span>
                  {(sel === "inset" || sel === "card" || sel === "headline" || sel === "watermark" || sel?.startsWith("free:")) && (
                    <span className="selhandle" onPointerDown={onHandleDown} />
                  )}
                  {sel === "photo" && [1, 2, 7, 9, 10, 11].includes(Number(slide.template)) && (
                    <span className="selhandle" onPointerDown={onHandleDown} />
                  )}
                  {sel === "photo" && (Number(slide.template) === 7 || Number(slide.template) === 11) && (
                    <span className="selhandle-wide" onPointerDown={onSplitDown} />
                  )}
                  {sel === "photo" && Number(slide.template) === 9 && (
                    <span className="selhandle-wide top" onPointerDown={onMoveFrameDown} />
                  )}
                  {(sel === "headline" || freeSel?.kind === "text") && (<>
                    <span className="selhandle tl" onPointerDown={onHandleDown} />
                    <span className="selhandle tr" onPointerDown={onHandleDown} />
                    <span className="selhandle bl" onPointerDown={onHandleDown} />
                    <span className="selhandle-mid l" onPointerDown={(e) => onWidthDown(e, "l")} />
                    <span className="selhandle-mid r" onPointerDown={(e) => onWidthDown(e, "r")} />
                    <span className="selhandle-rot" onPointerDown={onRotateDown} role="button" aria-label="Rotate">
                      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 4.5a7.5 7.5 0 1 1-6.9 4.6" fill="none" stroke="#6C3CE9" strokeWidth="2.6" strokeLinecap="round" /><path d="M4.6 4.4v5.2h5.2" fill="none" stroke="#6C3CE9" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </span>
                  </>)}
                </div>
              )}
              {shadeTop != null && (
                <span className="selhandle-wide shade" style={{ top: `${(shadeTop / cdims.h) * 100}%` }}
                  onPointerDown={onShadeDown} role="button" aria-label="Kalo shade upor-nich" />
              )}
              {empireFade && (<>
                <span className="selhandle-wide shade emp" style={{ top: `${(empireFade.fadeY / cdims.h) * 100}%` }}
                  onPointerDown={onEmpireFadeDown} role="button" aria-label="Kalo shade upor-nich" />
                <span className="selhandle-wide shade emp" style={{ top: `${(empireFade.topY / cdims.h) * 100}%` }}
                  onPointerDown={onEmpireTopFadeDown} role="button" aria-label="Uporer shade upor-nich" />
              </>)}
            </div>
          </div>
          <div className="slides">
            {slides.map((s, i) => (
              <Thumb key={i} slide={s} accent={accent} active={i === current}
                onClick={() => { setCurrent(i); setThumbMenu(null); }}
                menuOpen={thumbMenu === i}
                onMenuToggle={() => setThumbMenu(thumbMenu === i ? null : i)}
                onDup={() => { setThumbMenu(null); dupSlide(i); }}
                onDel={() => { setThumbMenu(null); delSlide(i); }}
                onDownloadOne={() => { setThumbMenu(null); setDlSel(new Set([i])); setDlOpen(true); }} />
            ))}
            <button className="add" onClick={addSlide}>+</button>
          </div>
          <button type="button" className="slide-dots" onClick={() => { setCat("slide"); setSheetH(86); }} aria-label="Slides khulo">
            <span className="dots" aria-hidden="true">
              {slides.map((_, i) => <span key={i} className={`dot${i === current ? " on" : ""}`} />)}
            </span>
          </button>
        </div>

        {cat && (
        <aside className="catpanel">
          <div className="sheet-handle" onPointerDown={onSheetDown}><span /></div>
          <div className="catpanel-head">
            <strong>{catLabel} — Slide {current + 1}</strong>
            <button className="catpanel-x" onClick={() => setCat(null)} aria-label="close">✕</button>
          </div>
          <div className="sheet-scroll">

          {cat === "template" && (<>
            <div className="tplgrid">
              {TEMPLATES.map((t) => (
                <button key={t.id} className={`tplcard${Number(slide.template) === t.id ? " on" : ""}`}
                  onClick={() => {
                    if (t.id === 15) {
                      const p = loadQcProfile();
                      update({
                        template: 15,
                        xName: p.name || slide.xName || "Md Sujon Islam",
                        xHandle: p.handle || slide.xHandle || "@sujonnext",
                        qcBio: p.bio ?? slide.qcBio ?? "",
                        image2: p.photo || slide.image2 || "/demo/quotecard-avatar.jpg",
                      });
                    } else update({ template: t.id });
                  }}>
                  <img src={t.thumb} alt="" />
                  <span>{t.name}</span>
                </button>
              ))}
            </div>
            <div className="sub">Card e tap korle ei slide er template bodle jabe</div>
          </>)}

          {cat === "text" && (<>
            {freeSel?.kind === "text" && (
              <div className="field">
                <label>Free Text (copy kora element)</label>
                <textarea rows={3} value={freeSel.text} onChange={(e) => updateEl(freeSel.id, { text: e.target.value })} />
                <NumSlider label="Size" min={20} max={240} step={2} value={freeSel.size}
                  onChange={(v) => updateEl(freeSel.id, { size: v })} display="px" />
                <div className="srow">
                  <label>Rong</label>
                  <input type="color" value={freeSel.color || "#FFFFFF"} onChange={(e) => updateEl(freeSel.id, { color: e.target.value })} />
                  <span className="val">{freeSel.color}</span>
                </div>
                <NumSlider label="Opacity" min={10} max={100} step={1} value={freeSel.opacity ?? 100}
                  onChange={(v) => updateEl(freeSel.id, { opacity: v })} display="%" />
                <Toggle label="SOB CAPS" on={!!freeSel.caps} onClick={() => updateEl(freeSel.id, { caps: !freeSel.caps })} />
                <button className="btn danger" style={{ width: "100%" }} onClick={() => deleteEl(freeSel.id)}>Delete element</button>
              </div>
            )}
            {needs.includes("headline") && (
              <div className="field">
                <label>{Number(slide.template) === 8 ? "Title (puropuri nil rong)" : "Headline"}</label>
                <textarea ref={headlineRef} rows={3} value={slide.headline} onChange={(e) => update({ headline: e.target.value })} />
                <FieldBtns inputRef={headlineRef} text={slide.headline} id="headline" copied={copied} setCopied={setCopied} />
                <div className="hint"><i>*tara*</i> diye ghera shobdo {isReel ? "BOLD hobe (reel format — rong na)" : "accent rong hobe"}</div>
              </div>
            )}
            {[1, 2, 3, 7, 9].includes(Number(slide.template)) && (
              <div className="field">
                <label>Subheadline</label>
                <Toggle label="Subheadline" on={st.subShow} onClick={() => setStyle({ subShow: !st.subShow })} />
                <textarea ref={subRef} rows={2} value={slide.subheadline || ""} placeholder="Headline er niche choto line…"
                  onChange={(e) => update({ subheadline: e.target.value })} />
                <span className="fieldbtns">
                  <button type="button" className="btn small" onClick={() => update({ subheadline: slide.headline || "" })}>Headline theke naw</button>
                </span>
                <FieldBtns inputRef={subRef} text={slide.subheadline || ""} id="sub" copied={copied} setCopied={setCopied} />
                <NumSlider label="Sub size" min={0} max={120} step={2} value={st.subSize}
                  onChange={(v) => setStyle({ subSize: v })} display={st.subSize === 0 ? "Auto" : ""} />
                <div className="srow">
                  <label>Sub rong</label>
                  <input type="color" value={st.subColor || "#FFFFFF"}
                    onChange={(e) => setStyle({ subColor: e.target.value })} />
                  <span className="val">{st.subColor || "#FFFFFF"}</span>
                </div>
                <NumSlider label="Sub opacity" min={30} max={100} step={1} value={st.subOpacity}
                  onChange={(v) => setStyle({ subOpacity: v })} display="%" />
                <Toggle label="Sub SOB CAPS" on={st.subCaps} onClick={() => setStyle({ subCaps: !st.subCaps })} />
              </div>
            )}
            {needs.includes("body") && (
              <div className="field">
                <label>Lekha (body text)</label>
                <textarea ref={bodyRef} rows={6} value={slide.bodyText} onChange={(e) => update({ bodyText: e.target.value })} />
                <FieldBtns inputRef={bodyRef} text={slide.bodyText} id="body" copied={copied} setCopied={setCopied} />
              </div>
            )}
            {needs.includes("cta") && (
              <div className="field">
                <label>CTA line (bold)</label>
                <input ref={ctaRef} type="text" value={slide.ctaText} onChange={(e) => update({ ctaText: e.target.value })} />
                <FieldBtns inputRef={ctaRef} text={slide.ctaText} id="cta" copied={copied} setCopied={setCopied} />
              </div>
            )}
            {needs.includes("rows") && (
              <div className="field">
                <label>Roundup rows (5 porjonto)</label>
                {(slide.rows || []).map((row, i) => (
                  <div key={i} style={{ marginBottom: 10 }}>
                    <textarea rows={2} value={row} placeholder={`Row ${i + 1} headline`}
                      onChange={(e) => {
                        const rows = [...(slide.rows || [])];
                        rows[i] = e.target.value;
                        update({ rows });
                      }} />
                    <label className={`drop${slide.rowImages?.[i] ? " filled" : ""}`} style={{ marginTop: 6, padding: 9 }}>
                      <b>{slide.rowImages?.[i] ? "Thumb ache" : `Row ${i + 1} thumb`}</b>
                      <input type="file" accept="image/*" onChange={(e) => readFile(e.target.files[0], (d) => {
                        const rowImages = [...(slide.rowImages || [])];
                        rowImages[i] = d;
                        update({ rowImages });
                      })} />
                    </label>
                  </div>
                ))}
                {(slide.rows || []).length < 5 && (
                  <button className="btn small" onClick={() => update({ rows: [...(slide.rows || []), ""], rowImages: [...(slide.rowImages || []), ""] })}>
                    + Row jog koro
                  </button>
                )}
              </div>
            )}
            {needs.includes("headline") && (<>
              <NumSlider label="Headline size" min={0} max={120} step={2} value={st.headlineSize}
                onChange={(v) => setStyle({ headlineSize: v })} display={st.headlineSize === 0 ? "Auto" : ""} />
              <NumSlider label="Headline width" min={30} max={100} step={1}
                value={st.headlineWidth || Math.round(headlineGeom(Number(slide.template), st).maxW / 10.8)}
                onChange={(v) => setStyle({ headlineWidth: v })} display="%" />
              <NumSlider label="Line height" min={0.95} max={1.5} step={0.01} value={st.lineHeight}
                onChange={(v) => setStyle({ lineHeight: v })} />
              <NumSlider label="Letter spacing" min={-2} max={20} step={0.5} value={st.letterSpacing}
                onChange={(v) => setStyle({ letterSpacing: v })} display="px" />
              <NumSlider label="Upor-nich" min={yBounds.min} max={yBounds.max} step={4} value={st.headlineY}
                onChange={(v) => setStyle({ headlineY: v })} display="px" />
              <NumSlider label="Text shadow" min={0} max={100} step={1} value={st.shadowStrength}
                onChange={(v) => setStyle({ shadowStrength: v })} display="%" />
              <div className="srow">
                <label>Alignment</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  {[["left", "Left"], ["center", "Center"], ["right", "Right"]].map(([v, lbl]) => (
                    <button key={v}
                      className={`chipbtn${(st.align || ([3, 6, 7].includes(Number(slide.template)) ? "center" : "left")) === v ? " on" : ""}`}
                      onClick={() => setStyle({ align: v })}>{lbl}</button>
                  ))}
                </div>
              </div>
              {!isReel && (<>
              <div className="srow">
                <label>Font</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  {[["Anton", "Anton"], ["Bebas", "Bebas Neue"], ["Oswald", "Oswald"], ["Archivo", "Archivo Black"], ["Fjalla", "Fjalla One"], ["Montserrat", "Montserrat"], ["Poppins", "Poppins"], ["RobotoCond", "Roboto Condensed"], ["Rubik", "Rubik"], ["Playfair", "Playfair Display"], ["Inter", "Inter"]].map(([f, lbl]) => (
                    <button key={f} className={`chipbtn${st.fontFamily === f ? " on" : ""}`} onClick={() => setStyle({ fontFamily: f })}>{lbl}</button>
                  ))}
                </div>
              </div>
              <Toggle label="SOB CAPS" on={st.uppercase} onClick={() => setStyle({ uppercase: !st.uppercase })} />
              </>)}
              {isReel && <div className="sub">Reel headline er font format ei fixed (Tech Skills reel er moto) — sentence case, *mark* kora ongsho bold.</div>}
            </>)}
            {needs.includes("body") && (<>
              <NumSlider label="Body size" min={28} max={60} step={1} value={st.bodySize}
                onChange={(v) => setStyle({ bodySize: v })} display="px" />
              {needs.includes("cta") && <Toggle label="CTA dekhao" on={st.ctaShow} onClick={() => setStyle({ ctaShow: !st.ctaShow })} />}
            </>)}
            <div className="srow">
              <label>Headline rong</label>
              <input type="color" value={st.headlineColor}
                onChange={(e) => setStyle({ headlineColor: e.target.value })} />
              <HexInput value={st.headlineColor} onCommit={(v) => setStyle({ headlineColor: v })} />
            </div>
          </>)}

          {cat === "style" && (<>
            <div className="srow">
              <label>Accent</label>
              <div className="toggle">
                <button className={accent === "blue" ? "on" : ""} onClick={() => setAccent("blue")}>Nil</button>
                <button className={accent === "yellow" ? "on" : ""} onClick={() => setAccent("yellow")}>Holud</button>
              </div>
            </div>
            <div className="srow">
              <label>Accent rong</label>
              <input type="color" value={st.accentCustom || "#5C8CF0"}
                onChange={(e) => setStyle({ accentCustom: e.target.value })} />
              {st.accentCustom
                ? <button className="btn small" onClick={() => setStyle({ accentCustom: "" })}>Nil/Holud e ferot</button>
                : <span className="val">Nil/Holud</span>}
            </div>
            {isInner && (
              <div className="srow">
                <label>Background</label>
                <input type="color" value={st.bgColor}
                  onChange={(e) => setStyle({ bgColor: e.target.value })} />
                <HexInput value={st.bgColor} onCommit={(v) => setStyle({ bgColor: v })} />
              </div>
            )}
            {isCover && (<>
              <NumSlider label="Kalo gradient" min={0} max={1} step={0.05} value={st.gradientOpacity}
                onChange={(v) => setStyle({ gradientOpacity: v })} display="%" />
              <NumSlider label="Gradient lomba" min={300} max={1350} step={10} value={st.gradientHeight}
                onChange={(v) => setStyle({ gradientHeight: v })} display="px" />
              <div className="sub">Canvas e photo/headline select korle kalo shade er upor ekta handle asbe — hat diye upor-nich tan dilei shade boro/choto hobe (ei slider er value-i bodlay)।</div>
              <Toggle label="Swipe chip (SWIPE FOR MORE)" on={st.swipeShow} onClick={() => setStyle({ swipeShow: !st.swipeShow })} />
            </>)}
            <div className="srow">
              <label>Guides</label>
              <button className={`tgl${guides ? " on" : ""}`} onClick={() => setGuides(!guides)} aria-label="guides toggle" />
              <span className="val">{guides ? "On" : "Off"}</span>
            </div>
            <button className="btn" style={{ width: "100%" }} onClick={applyStyleToAll}>
              Style sob slide e lagaw
            </button>
          </>)}

          {cat === "photo" && (<>
            {freeSel?.kind === "image" && (
              <div className="field">
                <label>Free Image (copy kora element)</label>
                <div className="chiprow" style={{ marginBottom: 10 }}>
                  <button className={`chipbtn${freeSel.shape === "circle" ? " on" : ""}`} onClick={() => updateEl(freeSel.id, { shape: "circle", h: freeSel.w })}>Gol</button>
                  <button className={`chipbtn${freeSel.shape === "rect" ? " on" : ""}`} onClick={() => updateEl(freeSel.id, { shape: "rect" })}>Rect</button>
                  <button className="chipbtn" onClick={() => openQuickUpload("free", freeSel.id)}>Replace image</button>
                </div>
                <NumSlider label="Size (width)" min={60} max={1400} step={4} value={freeSel.w}
                  onChange={(v) => updateEl(freeSel.id, freeSel.shape === "circle" ? { w: v, h: v } : { w: v })} display="px" />
                {freeSel.shape === "rect" && (
                  <NumSlider label="Height" min={60} max={1800} step={4} value={freeSel.h}
                    onChange={(v) => updateEl(freeSel.id, { h: v })} display="px" />
                )}
                <NumSlider label="Centre X" min={0} max={1080} step={2} value={freeSel.cx}
                  onChange={(v) => updateEl(freeSel.id, { cx: v })} display="px" />
                <NumSlider label="Centre Y" min={0} max={cdims.h} step={2} value={freeSel.cy}
                  onChange={(v) => updateEl(freeSel.id, { cy: v })} display="px" />
                {freeSel.shape === "circle" && (
                  <Toggle label="White ring" on={!!freeSel.ring} onClick={() => updateEl(freeSel.id, { ring: !freeSel.ring })} />
                )}
                {freeSel.shape === "rect" && (
                  <NumSlider label="Kona (radius)" min={0} max={80} step={2} value={freeSel.corner ?? 28}
                    onChange={(v) => updateEl(freeSel.id, { corner: v })} display="px" />
                )}
                <button className="btn danger" style={{ width: "100%" }} onClick={() => deleteEl(freeSel.id)}>Delete element</button>
              </div>
            )}
            {needs.includes("image") && (
              <div className="field">
                <label>{Number(slide.template) === 2 ? "Main media" : "Media"}</label>
                <label className={`drop${slide.image ? " filled" : ""}`}>
                  <b>{slide.image ? (slide.mediaType === "video" ? "Video ache — bodlate tap koro" : "Chobi ache — bodlate tap koro") : "Photo / video upload koro"}</b>
                  <br />tap kore gallery theke nao — mp4 / webm / mov o cholbe
                  <input type="file" accept="image/*,video/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image: d, mediaType: f?.type?.startsWith("video/") ? "video" : "image" })); }} />
                </label>
                {slide.image && (
                  <button className="btn danger" style={{ width: "100%", marginTop: 8 }} onClick={() => update({ image: "", mediaType: "image" })}>Remove photo</button>
                )}
              </div>
            )}
            {isCardReel && (
              <div className="field">
                <label>Watermark (card er bhitore, niche majhe)</label>
                <Toggle label="Watermark dekhao" on={st.wmShow !== false} onClick={() => setStyle({ wmShow: st.wmShow === false })} />
                <div className="srow">
                  <label>Text</label>
                  <input type="text" style={{ flex: 1 }} value={st.wmText ?? "RBZ"}
                    onChange={(e) => setStyle({ wmText: e.target.value })} />
                </div>
                <label className={`drop${st.wmImage ? " filled" : ""}`}>
                  <b>{st.wmImage ? "Logo ache — bodlate tap koro" : "Logo chobi upload koro (chaile)"}</b>
                  <br />logo dile text er bodle logo bosbe
                  <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => setStyle({ wmImage: d })); }} />
                </label>
                {st.wmImage && (
                  <button className="btn danger" style={{ width: "100%", marginTop: 8 }} onClick={() => setStyle({ wmImage: "" })}>Logo muchho (text bosbe)</button>
                )}
                <NumSlider label="Watermark size" min={16} max={320} step={1} value={st.wmSize ?? 47}
                  onChange={(v) => setStyle({ wmSize: v })} display="px" />
                <NumSlider label="Watermark opacity" min={10} max={100} step={1} value={st.wmOpacity ?? 90}
                  onChange={(v) => setStyle({ wmOpacity: v })} display="%" />
                <div className="sub">Canvas e watermark drag kore sorano jay, corner handle diye boro/choto hoy।</div>
              </div>
            )}
            {slide.mediaType === "video" && slide.image && (<>
              <div className="row" style={{ marginBottom: 9 }}>
                <button className="btn" onClick={() => setVidPlaying(!vidPlaying)}>{vidPlaying ? "⏸ Pause" : "▶ Play"}</button>
                <button className="btn" onClick={() => setSoundOn(!soundOn)}>{soundOn ? "🔊 Sound on" : "🔇 Sound off"}</button>
              </div>
              <div className="sub" style={{ marginBottom: 10 }}>Editor preview te sound shunte Sound on koro. Download er sound: Server (fast) engine e sound shoho-i ashe — Phone engine e sound ashe na।</div>
              <Toggle label="Video loop" on={slide.videoLoop !== false}
                onClick={() => update({ videoLoop: slide.videoLoop === false ? true : false })} />
              <div className="sub" style={{ marginBottom: 10 }}>Zoom / X / Y / brightness — sob e video frame eo kaj kore. Download e video hisebe export hobe (niche dekho).</div>
            </>)}
            {needs.includes("image2") && (
              <div className="field">
                <label>{isReel ? "Avatar photo (header er gol jayga)" : "Gol media"}</label>
                <label className={`drop${slide.image2 ? " filled" : ""}`}>
                  <b>{slide.image2 ? (slide.mediaType2 === "video" ? "Gol video ache — bodlate tap koro" : "Gol chobi ache — bodlate tap koro") : "Gol chobi / video upload koro"}</b>
                  <br />{isReel ? "header er gol jaygay bosbe — khali thakle page er nam er logo dekhabe" : "circle er vitore bosbe — video dile cholteo thakbe"}
                  <input type="file" accept="image/*,video/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image2: d, mediaType2: f?.type?.startsWith("video/") ? "video" : "image" })); }} />
                </label>
              </div>
            )}
            {(Number(slide.template) === 7 || Number(slide.template) === 11) && (
              <NumSlider label={Number(slide.template) === 11 ? "Video height" : "Photo height"} min={15} max={80} step={1} value={st.endPhotoH ?? (Number(slide.template) === 11 ? 68 : 46)}
                onChange={(v) => setStyle({ endPhotoH: v })} display="%" />
            )}
            {needs.includes("image") && (<>
              <NumSlider label="Chobi zoom" min={1} max={2.5} step={0.05} value={st.imgZoom}
                onChange={(v) => setStyle({ imgZoom: v })} display="x" />
              <NumSlider label="Chobi X" min={0} max={100} step={1} value={st.imgX}
                onChange={(v) => setStyle({ imgX: v })} display="%" />
              <NumSlider label="Chobi Y" min={0} max={100} step={1} value={st.imgY}
                onChange={(v) => setStyle({ imgY: v })} display="%" />
              <NumSlider label="Brightness" min={0.4} max={1.3} step={0.05} value={st.brightness}
                onChange={(v) => setStyle({ brightness: v })} />
              <NumSlider label="Saturation" min={0} max={2} step={0.05} value={st.saturation}
                onChange={(v) => setStyle({ saturation: v })} />
              <NumSlider label="Contrast" min={0.5} max={1.6} step={0.05} value={st.contrast}
                onChange={(v) => setStyle({ contrast: v })} />
              <Toggle label="Ulta (flip)" on={st.flipX} onClick={() => setStyle({ flipX: !st.flipX })} />
            </>)}
            {isReel && (<>
              <div className="dl-label">Video ratio</div>
              <div className="chiprow" style={{ margin: 0 }}>
                {["auto", "16:9", "4:3", "1:1", "4:5", "9:16"].map((r) => (
                  <button key={r} className={`chipbtn${(st.mediaRatio || "auto") === r ? " on" : ""}`} onClick={() => setStyle({ mediaRatio: r })}>{r === "auto" ? "Auto" : r}</button>
                ))}
              </div>
              <div className="sub">Auto = video r nijer ratio। Onno ratio bechle media lane shei map er hobe — video crop hoye lane fill korbe।</div>
              <NumSlider label="Frame upor-nich" min={-16} max={reelEff?.max || 600} step={2} value={reelEff?.off || 0}
                onChange={(v) => setStyle({ reelMediaY: v })} display="px" />
              <div className="sub">Default obosthay frame nije nije majhkhane boshe (upor-niche soman khali jayga)। Sorate chaile canvas e media select kore frame er UPOREr handle ta dhore tan daw, ba ei slider use koro। Pasapashi (X) map onujayi lock thakbe। Frame soraleo headline er upor uthbe na, canvas er baireo jabe na।</div>
            </>)}
          </>)}

          {cat === "handle" && (<>
            {hasHandle && (<>
              {isReel && (
                <div className="srow">
                  <label>Page name</label>
                  <input type="text" style={{ flex: 1 }} value={st.reelName ?? "The Algorithm AI"}
                    onChange={(e) => setStyle({ reelName: e.target.value })} />
                </div>
              )}
              {isReel && (
                <div className="field">
                  <label>Header logo (gol jayga)</label>
                  <label className={`drop${slide.image2 ? " filled" : ""}`}>
                    <b>{slide.image2 ? "Logo ache — bodlate tap koro" : "Logo chobi upload koro"}</b>
                    <br />header er gol jaygay bosbe — khali thakle page er nam er logo dekhabe
                    <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image2: d, mediaType2: "image" })); }} />
                  </label>
                  {slide.image2 && <button className="btn" style={{ marginTop: 6 }} onClick={() => update({ image2: "", mediaType2: "image" })}>Logo shorao</button>}
                </div>
              )}
              <div className="srow">
                <label>{isReel ? "@Handle" : "Handle Line"}</label>
                <input type="text" style={{ flex: 1 }} value={st.handle}
                  onChange={(e) => setStyle({ handle: e.target.value })} />
                <button className={`tgl${st.handleShow ? " on" : ""}`} onClick={() => setStyle({ handleShow: !st.handleShow })} aria-label="handle toggle" />
              </div>
              <NumSlider label={isReel ? "Header size" : "Handle Line size"} min={28} max={72} step={1} value={st.handleSize}
                onChange={(v) => setStyle({ handleSize: v })} display="px" />
              <NumSlider label="Handle Line gap" min={10} max={200} step={1} value={st.handleGap ?? 54}
                onChange={(v) => setStyle({ handleGap: v })} display="px" />
              <NumSlider label="Handle Line offset" min={-200} max={200} step={1} value={st.handleOffset ?? 0}
                onChange={(v) => setStyle({ handleOffset: v })} display="px" />
              {!isReel && (<>
                <Toggle label="Swipe chip" on={st.swipeShow} onClick={() => setStyle({ swipeShow: !st.swipeShow })} />
                <NumSlider label="Swipe size" min={18} max={48} step={1} value={st.swipeSize}
                  onChange={(v) => setStyle({ swipeSize: v })} display="px" />
              </>)}
              {isReel && <div className="sub">Header logo ekhanei bodlano jay (upore) — Media panel er Gol media o eki jayga। Size slider diye puro header (logo + nam + handle) boro/choto hoy।</div>}
            </>)}
            {!hasHandle && <div className="sub">{isCardReel ? "Card Reel e Handle Line nai — watermark pabe Media panel e" : "Handle Line sudhu cover template (1 / 2) ar Reel Frame (9) e thake"}</div>}
          </>)}

          {cat === "slide" && (<>
            <div className="mobile-slides-view">
              <div className="slides-view-head">
                <span>{slides.length} slides</span>
                <span>Card e tap korle jump korbe</span>
              </div>
              <div className="slidecards">
                {slides.map((s, i) => (
                  <Thumb key={i} slide={s} accent={accent} active={i === current} card n={i + 1}
                    onClick={() => { setCurrent(i); setThumbMenu(null); setCat(null); }}
                    menuOpen={thumbMenu === i}
                    onMenuToggle={() => setThumbMenu(thumbMenu === i ? null : i)}
                    onDup={() => { setThumbMenu(null); dupSlide(i); }}
                    onDel={() => { setThumbMenu(null); delSlide(i); }}
                    onDownloadOne={() => { setThumbMenu(null); setCat(null); setDlSel(new Set([i])); setDlOpen(true); }}
                    onMoveLeft={i > 0 ? () => { setThumbMenu(null); moveSlide(i, -1); } : null}
                    onMoveRight={i < slides.length - 1 ? () => { setThumbMenu(null); moveSlide(i, 1); } : null} />
                ))}
                <button type="button" className="slideaddcard" onClick={addSlide}>
                  <span className="slideadd-plus">+</span>
                  <span>Add slide</span>
                  <small>Notun slide</small>
                </button>
              </div>
              <button type="button" className="btn primary" style={{ width: "100%", marginTop: 10 }} onClick={addEndCard}>
                End card jog koro
              </button>
            </div>
            {Number(slide.template) === 16 && (<>
              <div className="sub" style={{ marginBottom: 10 }}>Video Cover er prottekta jinish ekhan thekei bodlano jay — video/image, badge logo, lekha, rong sob. Headline boro korle line nijei bhenge bosbe ar dorkar hole size nijei choto hoye jabe।</div>
              <div className="srow">
                <label>Slide number</label>
                <input type="text" style={{ flex: 1 }} value={slide.vcNum || ""} placeholder="01/09"
                  onChange={(e) => update({ vcNum: e.target.value })} />
                <div className="toggle">
                  <button className={st.vcNumShow !== false ? "on" : ""} onClick={() => setStyle({ vcNumShow: true })}>Ache</button>
                  <button className={st.vcNumShow === false ? "on" : ""} onClick={() => setStyle({ vcNumShow: false })}>Nai</button>
                </div>
              </div>
              <div className="field">
                <label>Headline</label>
                <textarea rows={3} style={{ width: "100%" }} value={slide.headline || ""} placeholder="Claude can now draw history cartoons with one skill…"
                  onChange={(e) => update({ headline: e.target.value })} />
              </div>
              <NumSlider label="Headline size" min={28} max={90} step={2} value={st.headlineSize || 54}
                onChange={(v) => setStyle({ headlineSize: v })} display="px" />
              <div className="srow">
                <label>Accent line (nil lekha)</label>
                <input type="text" style={{ flex: 1 }} value={slide.vcAccent || ""} placeholder="Steal the skill →"
                  onChange={(e) => update({ vcAccent: e.target.value })} />
                <div className="toggle">
                  <button className={st.vcAccentShow !== false ? "on" : ""} onClick={() => setStyle({ vcAccentShow: true })}>Ache</button>
                  <button className={st.vcAccentShow === false ? "on" : ""} onClick={() => setStyle({ vcAccentShow: false })}>Nai</button>
                </div>
              </div>
              <NumSlider label="Accent line size" min={24} max={80} step={2} value={st.vcAccentSize || 50}
                onChange={(v) => setStyle({ vcAccentSize: v })} display="px" />
              <div className="srow">
                <label>Badge logo (video r upor dan dike)</label>
                <div className="toggle">
                  <button className={st.vcBadgeShow !== false ? "on" : ""} onClick={() => setStyle({ vcBadgeShow: true })}>Ache</button>
                  <button className={st.vcBadgeShow === false ? "on" : ""} onClick={() => setStyle({ vcBadgeShow: false })}>Nai</button>
                </div>
              </div>
              <div className="field">
                <label>Badge er nijer logo chobi (chaile)</label>
                <label className={`drop${slide.image2 ? " filled" : ""}`}>
                  <b>{slide.image2 ? "Logo ache — bodlate tap koro" : "Logo chobi upload koro"}</b>
                  <br />logo dile badge er bhitore sei chobi bosbe, na dile nil badge e sada mark thakbe
                  <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image2: d, mediaType2: "image" })); }} />
                </label>
                {slide.image2 && <button className="btn" style={{ marginTop: 6 }} onClick={() => update({ image2: "", mediaType2: "image" })}>Logo shorao (mark bosbe)</button>}
              </div>
              <div className="srow">
                <label>Badge er lekha (logo na dile)</label>
                <input type="text" style={{ flex: 1 }} value={slide.vcBadgeText || ""} placeholder="Khali rakhle sada mark"
                  onChange={(e) => update({ vcBadgeText: e.target.value })} />
              </div>
              <div className="srow">
                <label>Badge rong</label>
                <input type="color" value={st.vcBadgeColor || "#4D8DFF"}
                  onChange={(e) => setStyle({ vcBadgeColor: e.target.value })} />
                <HexInput value={st.vcBadgeColor || "#4D8DFF"} onCommit={(v) => setStyle({ vcBadgeColor: v })} />
              </div>
              <NumSlider label="Badge size" min={60} max={220} step={2} value={st.vcBadgeSize || 120}
                onChange={(v) => setStyle({ vcBadgeSize: v })} display="px" />
              <NumSlider label="Badge upor-niche" min={0} max={1100} step={2} value={st.vcBadgeY ?? 470}
                onChange={(v) => setStyle({ vcBadgeY: v })} display="px" />
              <NumSlider label="Nicher kalo fade (lomba)" min={0} max={600} step={10} value={st.vcGradientH ?? 200}
                onChange={(v) => setStyle({ vcGradientH: v })} display="px" />
              <NumSlider label="Fade er jor" min={0} max={100} step={5} value={st.vcGradientStrength ?? 100}
                onChange={(v) => setStyle({ vcGradientStrength: v })} display="%" />
              <div className="srow">
                <label>Footer username</label>
                <input type="text" style={{ flex: 1 }} value={slide.vcHandle || ""} placeholder="@thealgorithm.ai"
                  onChange={(e) => update({ vcHandle: e.target.value })} />
                <div className="toggle">
                  <button className={st.vcHandleShow !== false ? "on" : ""} onClick={() => setStyle({ vcHandleShow: true })}>Ache</button>
                  <button className={st.vcHandleShow === false ? "on" : ""} onClick={() => setStyle({ vcHandleShow: false })}>Nai</button>
                </div>
              </div>
              <div className="srow">
                <label>Swipe lekha (dan dike)</label>
                <input type="text" style={{ flex: 1 }} value={slide.vcSwipe || ""} placeholder="SWIPE →"
                  onChange={(e) => update({ vcSwipe: e.target.value })} />
                <div className="toggle">
                  <button className={st.vcSwipeShow !== false ? "on" : ""} onClick={() => setStyle({ vcSwipeShow: true })}>Ache</button>
                  <button className={st.vcSwipeShow === false ? "on" : ""} onClick={() => setStyle({ vcSwipeShow: false })}>Nai</button>
                </div>
              </div>
              <div className="srow">
                <label>Accent rong (nil line)</label>
                <input type="color" value={st.accentCustom || "#4D8DFF"}
                  onChange={(e) => setStyle({ accentCustom: e.target.value })} />
                <HexInput value={st.accentCustom || "#4D8DFF"} onCommit={(v) => setStyle({ accentCustom: v })} />
              </div>
              <div className="srow">
                <label>Background rong (media na thakle)</label>
                <input type="color" value={st.bgColor || "#000000"}
                  onChange={(e) => setStyle({ bgColor: e.target.value })} />
                <HexInput value={st.bgColor || "#000000"} onCommit={(v) => setStyle({ bgColor: v })} />
              </div>
            </>)}
            {Number(slide.template) === 15 && (<>
              <div className="sub" style={{ marginBottom: 10 }}>Quote Card — Dan Koe style. Nam, username, bio ar photo ekbar bodlale save hoye thakbe, porer bar nije nijei ashbe. Bio khali rakhle dekhabe na।</div>
              <div className="field">
                <label>Profile photo (gol chobi)</label>
                <label className={`drop${slide.image2 ? " filled" : ""}`}>
                  <b>{slide.image2 ? "Photo ache — bodlate tap koro" : "Photo upload koro"}</b>
                  <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => { update({ image2: d, mediaType2: "image" }); saveQcProfile({ photo: d }); }); }} />
                </label>
              </div>
              <div className="srow">
                <label>Nam</label>
                <input type="text" style={{ flex: 1 }} value={slide.xName || ""} placeholder="Md Sujon Islam"
                  onChange={(e) => { update({ xName: e.target.value }); saveQcProfile({ name: e.target.value }); }} />
              </div>
              <div className="srow">
                <label>Username</label>
                <input type="text" style={{ flex: 1 }} value={slide.xHandle || ""} placeholder="@sujonnext"
                  onChange={(e) => { update({ xHandle: e.target.value }); saveQcProfile({ handle: e.target.value }); }} />
              </div>
              <div className="field">
                <label>Bio (khali rakhle dekhabe na)</label>
                <textarea rows={2} style={{ width: "100%" }} value={slide.qcBio || ""} placeholder="Bio likhle username er niche ashbe"
                  onChange={(e) => { update({ qcBio: e.target.value }); saveQcProfile({ bio: e.target.value }); }} />
              </div>
              <div className="srow">
                <label>Blue tick</label>
                <div className="toggle">
                  <button className={st.xVerified !== false ? "on" : ""} onClick={() => setStyle({ xVerified: true })}>Ache</button>
                  <button className={st.xVerified === false ? "on" : ""} onClick={() => setStyle({ xVerified: false })}>Nai</button>
                </div>
              </div>
              <div className="field">
                <label>Post er lekha</label>
                <textarea rows={7} style={{ width: "100%" }} value={slide.bodyText || ""} placeholder="Quote card er lekha ta ekhane daw"
                  onChange={(e) => update({ bodyText: e.target.value })} />
              </div>
              <NumSlider label="Text size (0 = auto)" min={0} max={90} step={1} value={st.qcTextSize || 0}
                onChange={(v) => setStyle({ qcTextSize: v })} display={(st.qcTextSize || 0) === 0 ? "Auto" : "px"} />
              <NumSlider label="Line spacing" min={1.05} max={1.7} step={0.01} value={st.qcLineHeight ?? 1.26}
                onChange={(v) => setStyle({ qcLineHeight: v })} />
              <NumSlider label="Text upor-niche" min={-200} max={400} step={2} value={st.qcTextY || 0}
                onChange={(v) => setStyle({ qcTextY: v })} display="px" />
              <div className="srow">
                <label>Background rong</label>
                <input type="color" value={st.qcBg || "#0B0F12"}
                  onChange={(e) => setStyle({ qcBg: e.target.value })} />
                <HexInput value={st.qcBg || "#0B0F12"} onCommit={(v) => setStyle({ qcBg: v })} />
              </div>
            </>)}
            {Number(slide.template) === 14 && (<>
              <div className="sub" style={{ marginBottom: 10 }}>Prompt Slide er prottekta jinish ekhan thekei bodlano jay. Text boro korle line nijei bhenge bosbe ar dorkar hole size nijei choto hoye jabe — card er baire jabe na।</div>
              <div className="srow">
                <label>Slide number</label>
                <input type="text" style={{ flex: 1 }} value={slide.psNum || ""} placeholder="02/09"
                  onChange={(e) => update({ psNum: e.target.value })} />
                <div className="toggle">
                  <button className={st.psNumShow !== false ? "on" : ""} onClick={() => setStyle({ psNumShow: true })}>Ache</button>
                  <button className={st.psNumShow === false ? "on" : ""} onClick={() => setStyle({ psNumShow: false })}>Nai</button>
                </div>
              </div>
              <div className="srow">
                <label>Label (nil lekha)</label>
                <input type="text" style={{ flex: 1 }} value={slide.psLabel || ""} placeholder="PROMPT 1/7 · THE STORY"
                  onChange={(e) => update({ psLabel: e.target.value })} />
                <div className="toggle">
                  <button className={st.psLabelShow !== false ? "on" : ""} onClick={() => setStyle({ psLabelShow: true })}>Ache</button>
                  <button className={st.psLabelShow === false ? "on" : ""} onClick={() => setStyle({ psLabelShow: false })}>Nai</button>
                </div>
              </div>
              <div className="field">
                <label>Headline</label>
                <textarea rows={2} style={{ width: "100%" }} value={slide.headline || ""} placeholder="PICK A STORY WITH A MAP AND MONEY"
                  onChange={(e) => update({ headline: e.target.value })} />
              </div>
              <NumSlider label="Shudu label upor-niche" min={-200} max={200} step={2} value={st.psLabelOffsetY || 0}
                onChange={(v) => setStyle({ psLabelOffsetY: v })} display="px" />
              <NumSlider label="Puro block upor-niche" min={-300} max={300} step={2} value={st.psOffsetY || 0}
                onChange={(v) => setStyle({ psOffsetY: v })} display="px" />
              <NumSlider label="Headline size" min={30} max={110} step={2} value={st.headlineSize || 66}
                onChange={(v) => setStyle({ headlineSize: v })} display="px" />
              <div className="field">
                <label>Sub-line (headline er niche)</label>
                <textarea rows={2} style={{ width: "100%" }} value={slide.subheadline || ""} placeholder="Turn on web search…"
                  onChange={(e) => update({ subheadline: e.target.value })} />
              </div>
              <NumSlider label="Sub-line size" min={24} max={70} step={1} value={st.psSubSize || 40}
                onChange={(v) => setStyle({ psSubSize: v })} display="px" />
              <div className="srow">
                <label>Card label</label>
                <input type="text" style={{ flex: 1 }} value={slide.psCardLabel || ""} placeholder="prompt.md"
                  onChange={(e) => update({ psCardLabel: e.target.value })} />
              </div>
              <div className="field">
                <label>Prompt lekha (card er vitore) — [bracket] er ongsho nil hobe</label>
                <textarea rows={7} style={{ width: "100%" }} value={slide.bodyText || ""} placeholder="Prompt ta ekhane daw, faka jayga [topic] evabe likho"
                  onChange={(e) => update({ bodyText: e.target.value })} />
              </div>
              <NumSlider label="Prompt text size (0 = auto)" min={0} max={56} step={1} value={st.psPromptSize || 0}
                onChange={(v) => setStyle({ psPromptSize: v })} display={(st.psPromptSize || 0) === 0 ? "Auto" : "px"} />
              <div className="srow">
                <label>Nicher logo + nam</label>
                <div className="toggle">
                  <button className={st.psFooterShow !== false ? "on" : ""} onClick={() => setStyle({ psFooterShow: true })}>Ache</button>
                  <button className={st.psFooterShow === false ? "on" : ""} onClick={() => setStyle({ psFooterShow: false })}>Nai</button>
                </div>
              </div>
              <div className="srow">
                <label>Footer nam</label>
                <input type="text" style={{ flex: 1 }} value={slide.psFooterName ?? ""} placeholder="The Algorithm AI · "
                  onChange={(e) => update({ psFooterName: e.target.value })} />
              </div>
              <div className="srow">
                <label>Footer nil lekha</label>
                <input type="text" style={{ flex: 1 }} value={slide.psFooterAccent ?? ""} placeholder="more in the newsletter"
                  onChange={(e) => update({ psFooterAccent: e.target.value })} />
              </div>
              <div className="srow">
                <label>Save lekha (dan dike)</label>
                <input type="text" style={{ flex: 1 }} value={slide.psSave || ""} placeholder="Save this"
                  onChange={(e) => update({ psSave: e.target.value })} />
                <div className="toggle">
                  <button className={st.psSaveShow !== false ? "on" : ""} onClick={() => setStyle({ psSaveShow: true })}>Ache</button>
                  <button className={st.psSaveShow === false ? "on" : ""} onClick={() => setStyle({ psSaveShow: false })}>Nai</button>
                </div>
              </div>
              <div className="srow">
                <label>Background rong</label>
                <input type="color" value={st.bgColor || "#333333"}
                  onChange={(e) => setStyle({ bgColor: e.target.value })} />
                <HexInput value={st.bgColor || "#333333"} onCommit={(v) => setStyle({ bgColor: v })} />
              </div>
              <div className="srow">
                <label>Accent rong (label + nil ongsho)</label>
                <input type="color" value={st.accentCustom || "#4D8DFF"}
                  onChange={(e) => setStyle({ accentCustom: e.target.value })} />
                <HexInput value={st.accentCustom || "#4D8DFF"} onCommit={(v) => setStyle({ accentCustom: v })} />
              </div>
              <div className="srow">
                <label>Background grain</label>
                <div className="toggle">
                  <button className={st.psGrain !== false ? "on" : ""} onClick={() => setStyle({ psGrain: true })}>Ache</button>
                  <button className={st.psGrain === false ? "on" : ""} onClick={() => setStyle({ psGrain: false })}>Nai</button>
                </div>
              </div>
            </>)}
            {Number(slide.template) === 13 && (<>
              <div className="srow">
                <label>Name</label>
                <input type="text" style={{ flex: 1 }} value={slide.xName || ""} placeholder="Binkg"
                  onChange={(e) => update({ xName: e.target.value })} />
              </div>
              <div className="srow">
                <label>Handle</label>
                <input type="text" style={{ flex: 1 }} value={slide.xHandle || ""} placeholder="@dummerspast39"
                  onChange={(e) => update({ xHandle: e.target.value })} />
              </div>
              <div className="srow">
                <label>Verified</label>
                <div className="toggle">
                  <button className={st.xVerified !== false ? "on" : ""} onClick={() => setStyle({ xVerified: true })}>Badge ache</button>
                  <button className={st.xVerified === false ? "on" : ""} onClick={() => setStyle({ xVerified: false })}>Badge nai</button>
                </div>
              </div>
              <div className="field">
                <label>Post er lekha</label>
                <textarea rows={6} style={{ width: "100%" }} value={slide.bodyText || ""} placeholder="X post er lekha ta ekhane daw"
                  onChange={(e) => update({ bodyText: e.target.value })} />
              </div>
              <div className="field">
                <label>Avatar (gol chobi)</label>
                <label className={`drop${slide.image2 ? " filled" : ""}`}>
                  <b>{slide.image2 ? "Avatar ache — bodlate tap koro" : "Avatar chobi upload koro"}</b>
                  <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image2: d, mediaType2: "image" })); }} />
                </label>
                {slide.image2 && <button className="btn" style={{ marginTop: 6 }} onClick={() => update({ image2: "", mediaType2: "image" })}>Avatar shorao</button>}
              </div>
              <NumSlider label="Text size (0 = auto)" min={0} max={60} step={1} value={st.xTextSize || 0}
                onChange={(v) => setStyle({ xTextSize: v })} display={(st.xTextSize || 0) === 0 ? "Auto" : ""} />
              <NumSlider label="Text upor-niche" min={-300} max={300} step={2} value={st.xTextY || 0}
                onChange={(v) => setStyle({ xTextY: v })} />
              <div className="srow">
                <label>The Algorithm nam/username (upor dan e)</label>
                <div className="toggle">
                  <button className={st.xWatermark !== false ? "on" : ""} onClick={() => setStyle({ xWatermark: true })}>Ache</button>
                  <button className={st.xWatermark === false ? "on" : ""} onClick={() => setStyle({ xWatermark: false })}>Nai</button>
                </div>
              </div>
              <div className="srow">
                <label>Footer time</label>
                <input type="text" style={{ flex: 1 }} value={slide.xTime || ""} placeholder="4:26 PM · Dec 9, 2026"
                  onChange={(e) => update({ xTime: e.target.value })} />
              </div>
              <div className="srow">
                <label>Views</label>
                <input type="text" style={{ flex: 1 }} value={slide.xViews || ""} placeholder="2.9M"
                  onChange={(e) => update({ xViews: e.target.value })} />
              </div>
              <div className="srow">
                <label>Reply / Repost</label>
                <input type="text" style={{ flex: 1 }} value={slide.xReplies || ""} placeholder="841"
                  onChange={(e) => update({ xReplies: e.target.value })} />
                <input type="text" style={{ flex: 1 }} value={slide.xReposts || ""} placeholder="1.8K"
                  onChange={(e) => update({ xReposts: e.target.value })} />
              </div>
              <div className="srow">
                <label>Like / Bookmark</label>
                <input type="text" style={{ flex: 1 }} value={slide.xLikes || ""} placeholder="15K"
                  onChange={(e) => update({ xLikes: e.target.value })} />
                <input type="text" style={{ flex: 1 }} value={slide.xBookmarks || ""} placeholder="7.6K"
                  onChange={(e) => update({ xBookmarks: e.target.value })} />
              </div>
            </>)}
            {Number(slide.template) === 12 && (<>
              <div className="srow">
                <label>Style</label>
                <div className="toggle">
                  <button className={!st.preset || st.preset === "video" ? "on" : ""} onClick={() => setStyle({ preset: "video", headlineSize: 50 })}>Video Text</button>
                  <button className={st.preset === "xcard" ? "on" : ""} onClick={() => setStyle({ preset: "xcard", headlineSize: 64, mediaFit: "fit", cardHeader: true })}>X Card</button>
                  <button className={st.preset === "double" ? "on" : ""} onClick={() => setStyle({ preset: "double", headlineSize: 64 })}>Double Media</button>
                  <button className={st.preset === "dcard" ? "on" : ""} onClick={() => setStyle({ preset: "dcard", mediaFit: "fit", cardHeader: false, cardHeader2: false })}>Double Card</button>
                  <button className={st.preset === "empire" ? "on" : ""} onClick={() => setStyle({ preset: "empire", headlineSize: 90, mediaFit: "crop" })}>Empire Card</button>
                </div>
              </div>
              <div className="srow">
                <label>Media fit</label>
                <div className="toggle">
                  <button className={st.mediaFit !== "fit" ? "on" : ""} onClick={() => setStyle({ mediaFit: "crop" })}>Crop (fill)</button>
                  <button className={st.mediaFit === "fit" ? "on" : ""} onClick={() => setStyle({ mediaFit: "fit" })}>Fit (screenshot)</button>
                </div>
              </div>
              {(st.preset === "xcard" || st.preset === "dcard") && (<>
                <div className="srow">
                  <label>Card header (gol logo + nam)</label>
                  <div className="toggle">
                    <button className={st.cardHeader !== false ? "on" : ""} onClick={() => setStyle({ cardHeader: true })}>Ache</button>
                    <button className={st.cardHeader === false ? "on" : ""} onClick={() => setStyle({ cardHeader: false })}>Nai (SS mode)</button>
                  </div>
                </div>
                <div className="srow">
                  <label>Name</label>
                  <input type="text" style={{ flex: 1 }} value={slide.xName || ""} placeholder="Sogen Handa"
                    onChange={(e) => update({ xName: e.target.value })} />
                </div>
                <div className="srow">
                  <label>Handle</label>
                  <input type="text" style={{ flex: 1 }} value={slide.xHandle || ""} placeholder="@sogen_handa"
                    onChange={(e) => update({ xHandle: e.target.value })} />
                </div>
                <div className="srow">
                  <label>Verified</label>
                  <div className="toggle">
                    <button className={st.xVerified !== false ? "on" : ""} onClick={() => setStyle({ xVerified: true })}>Badge ache</button>
                    <button className={st.xVerified === false ? "on" : ""} onClick={() => setStyle({ xVerified: false })}>Badge nai</button>
                  </div>
                </div>
                <div className="field">
                  <label>Post er lekha (card er vitore)</label>
                  <textarea rows={4} style={{ width: "100%" }} value={slide.bodyText || ""} placeholder="X post er lekha ta ekhane daw"
                    onChange={(e) => update({ bodyText: e.target.value })} />
                </div>
                <div className="field">
                  <label>Avatar (gol chobi)</label>
                  <label className={`drop${slide.image2 ? " filled" : ""}`}>
                    <b>{slide.image2 ? "Avatar ache — bodlate tap koro" : "Avatar chobi upload koro"}</b>
                    <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image2: d, mediaType2: "image" })); }} />
                  </label>
                  {slide.image2 && <button className="btn" style={{ marginTop: 6 }} onClick={() => update({ image2: "", mediaType2: "image" })}>Avatar shorao</button>}
                </div>
                <NumSlider label="Text size (0 = auto)" min={0} max={60} step={1} value={st.xTextSize || 0}
                  onChange={(v) => setStyle({ xTextSize: v })} display={(st.xTextSize || 0) === 0 ? "Auto" : ""} />
                <NumSlider label="Text upor-niche" min={-300} max={300} step={2} value={st.xTextY || 0}
                  onChange={(v) => setStyle({ xTextY: v })} />
                <div className="srow">
                  <label>The Algorithm nam/username (upor dan e)</label>
                  <div className="toggle">
                    <button className={st.xWatermark !== false ? "on" : ""} onClick={() => setStyle({ xWatermark: true })}>Ache</button>
                    <button className={st.xWatermark === false ? "on" : ""} onClick={() => setStyle({ xWatermark: false })}>Nai</button>
                  </div>
                </div>
                <div className="srow">
                  <label>Footer time</label>
                  <input type="text" style={{ flex: 1 }} value={slide.xTime || ""} placeholder="4:26 PM · Dec 9, 2026"
                    onChange={(e) => update({ xTime: e.target.value })} />
                </div>
                <div className="srow">
                  <label>Views</label>
                  <input type="text" style={{ flex: 1 }} value={slide.xViews || ""} placeholder="2.9M"
                    onChange={(e) => update({ xViews: e.target.value })} />
                </div>
                <div className="srow">
                  <label>Reply / Repost</label>
                  <input type="text" style={{ flex: 1 }} value={slide.xReplies || ""} placeholder="841"
                    onChange={(e) => update({ xReplies: e.target.value })} />
                  <input type="text" style={{ flex: 1 }} value={slide.xReposts || ""} placeholder="1.8K"
                    onChange={(e) => update({ xReposts: e.target.value })} />
                </div>
                <div className="srow">
                  <label>Like / Bookmark</label>
                  <input type="text" style={{ flex: 1 }} value={slide.xLikes || ""} placeholder="15K"
                    onChange={(e) => update({ xLikes: e.target.value })} />
                  <input type="text" style={{ flex: 1 }} value={slide.xBookmarks || ""} placeholder="7.6K"
                    onChange={(e) => update({ xBookmarks: e.target.value })} />
                </div>
                <div className="sub" style={{ marginBottom: 10 }}>Card er media (chobi ba video) Media panel theke upload koro। Lekha lomba hole card nijei lomba hobe; media na dile text-only card hobe। Headline (Text panel) dile card er baire upor e boshe।</div>
              </>)}
              {st.preset === "double" && (<>
                <div className="field">
                  <label>Media 2 (nicher ta)</label>
                  <label className={`drop${slide.image2 ? " filled" : ""}`}>
                    <b>{slide.image2 ? "Media 2 ache — bodlate tap koro" : "Ditiyo chobi / video upload koro"}</b>
                    <br />upor er media Media panel theke, nicher ta ekhan theke
                    <input type="file" accept="image/*,video/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image2: d, mediaType2: f?.type?.startsWith("video/") ? "video" : "image" })); }} />
                  </label>
                  {slide.image2 && <button className="btn" style={{ marginTop: 6 }} onClick={() => update({ image2: "", mediaType2: "image" })}>Media 2 shorao</button>}
                </div>
                <div className="sub" style={{ marginBottom: 10 }}>Dui media por por boshe — protteke nijer ratio te। Headline Text panel theke daw।</div>
              </>)}
              {st.preset === "dcard" && (<>
                <div className="srow">
                  <label>Card 1 (upor)</label>
                  <button className={`chipbtn ${st.card1 !== false ? "on" : ""}`} onClick={() => setStyle({ card1: !(st.card1 !== false) })}>{st.card1 !== false ? "On" : "Off"}</button>
                </div>
                <div className="srow">
                  <label>Card 2 (niche)</label>
                  <button className={`chipbtn ${st.card2 !== false ? "on" : ""}`} onClick={() => setStyle({ card2: !(st.card2 !== false) })}>{st.card2 !== false ? "On" : "Off"}</button>
                </div>
                <div className="sub" style={{ marginBottom: 10 }}>Ekta off korle arekta nijei majhkhane adjust hoye boshe। Card 1 er nam/handle/lekha/avatar upor er X Card field gulo theke ashe।</div>
                <div className="field">
                  <label>Card 2 — Nam</label>
                  <input value={slide.xName2 || ""} onChange={(e) => update({ xName2: e.target.value })} placeholder="Wesley Blomquist" />
                </div>
                <div className="field">
                  <label>Card 2 — Handle</label>
                  <input value={slide.xHandle2 || ""} onChange={(e) => update({ xHandle2: e.target.value })} placeholder="@Chief1496" />
                </div>
                <div className="srow">
                  <label>Card 2 — Header (gol logo + nam)</label>
                  <div className="toggle">
                    <button className={st.cardHeader2 !== false ? "on" : ""} onClick={() => setStyle({ cardHeader2: true })}>Ache</button>
                    <button className={st.cardHeader2 === false ? "on" : ""} onClick={() => setStyle({ cardHeader2: false })}>Nai (SS mode)</button>
                  </div>
                </div>
                <div className="srow">
                  <label>Card 2 — Verified badge</label>
                  <button className={`chipbtn ${st.xVerified2 !== false ? "on" : ""}`} onClick={() => setStyle({ xVerified2: !(st.xVerified2 !== false) })}>{st.xVerified2 !== false ? "On" : "Off"}</button>
                </div>
                <div className="field">
                  <label>Card 2 — Post er lekha</label>
                  <textarea rows={4} value={slide.bodyText2 || ""} onChange={(e) => update({ bodyText2: e.target.value })} placeholder="Post er text ekhane likho…" />
                </div>
                <div className="field">
                  <label>Card 2 — Avatar (gol chobi)</label>
                  <label className={`drop${slide.image3 ? " filled" : ""}`}>
                    <b>{slide.image3 ? "Avatar ache — bodlate tap koro" : "Avatar chobi upload koro"}</b>
                    <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image3: d, mediaType3: "image" })); }} />
                  </label>
                  {slide.image3 && <button className="btn" style={{ marginTop: 6 }} onClick={() => update({ image3: "", mediaType3: "image" })}>Avatar shorao</button>}
                </div>
                <div className="field">
                  <label>Card 2 — Media (chobi / video)</label>
                  <label className={`drop${slide.image4 ? " filled" : ""}`}>
                    <b>{slide.image4 ? "Media ache — bodlate tap koro" : "Chobi ba video upload koro"}</b>
                    <br />ratio onujayi card nijei adjust hobe
                    <input type="file" accept="image/*,video/*" onChange={(e) => { const f = e.target.files[0]; readFile(f, (d) => update({ image4: d, mediaType4: f?.type?.startsWith("video/") ? "video" : "image" })); }} />
                  </label>
                  {slide.image4 && <button className="btn" style={{ marginTop: 6 }} onClick={() => update({ image4: "", mediaType4: "image" })}>Media shorao</button>}
                </div>
              </>)}
              {st.preset === "empire" && (<>
                <div className="srow">
                  <label>Wordmark</label>
                  <input type="text" style={{ flex: 1 }} value={slide.empireWordmark || ""} placeholder="empire."
                    onChange={(e) => update({ empireWordmark: e.target.value })} />
                </div>
                <div className="srow">
                  <label>Attribution (headline er niche)</label>
                  <input type="text" style={{ flex: 1 }} value={slide.attribution || ""} placeholder="Jeff Bezos — Founder, Amazon"
                    onChange={(e) => update({ attribution: e.target.value })} />
                </div>
                <NumSlider label="Wordmark size" min={24} max={120} step={2} value={st.empireWmSize ?? 59}
                  onChange={(v) => setStyle({ empireWmSize: v })} display="px" />
                <NumSlider label="Wordmark X" min={-300} max={600} step={2} value={st.empireWmX || 0}
                  onChange={(v) => setStyle({ empireWmX: v })} display="px" />
                <NumSlider label="Wordmark Y" min={-200} max={600} step={2} value={st.empireWmY || 0}
                  onChange={(v) => setStyle({ empireWmY: v })} display="px" />
                <Toggle label="Quote mark (“)" on={st.empireQuote !== false} onClick={() => setStyle({ empireQuote: st.empireQuote === false })} />
                <NumSlider label="Quote size" min={60} max={440} step={2} value={st.empireQuoteSize ?? 430}
                  onChange={(v) => setStyle({ empireQuoteSize: v })} display="px" />
                <NumSlider label="Quote X" min={-300} max={600} step={2} value={st.empireQuoteX || 0}
                  onChange={(v) => setStyle({ empireQuoteX: v })} display="px" />
                <NumSlider label="Quote Y" min={-700} max={700} step={2} value={st.empireQuoteY || 0}
                  onChange={(v) => setStyle({ empireQuoteY: v })} display="px" />
                <div className="srow">
                  <label>Quote rong</label>
                  <input type="color" value={st.empireQuoteColor || "#01BF61"}
                    onChange={(e) => setStyle({ empireQuoteColor: e.target.value })} />
                  <HexInput value={st.empireQuoteColor || "#01BF61"} onCommit={(v) => setStyle({ empireQuoteColor: v })} />
                </div>
                <NumSlider label="Attribution size" min={16} max={80} step={1} value={st.empireAttrSize ?? 37}
                  onChange={(v) => setStyle({ empireAttrSize: v })} display="px" />
                <NumSlider label="Attribution X" min={-300} max={600} step={2} value={st.empireAttrX || 0}
                  onChange={(v) => setStyle({ empireAttrX: v })} display="px" />
                <NumSlider label="Attribution Y" min={-400} max={400} step={2} value={st.empireAttrY || 0}
                  onChange={(v) => setStyle({ empireAttrY: v })} display="px" />
                <NumSlider label="Photo height (kalo block kotha theke)" min={200} max={1350} step={10} value={st.empirePhotoH ?? 1000}
                  onChange={(v) => setStyle({ empirePhotoH: v })} display="px" />
                <NumSlider label="Gradient lomba (fade)" min={0} max={900} step={10} value={st.empireFadeH ?? 290}
                  onChange={(v) => setStyle({ empireFadeH: v })} display="px" />
                <NumSlider label="Gradient strength" min={0} max={100} step={1} value={st.empireShade ?? 100}
                  onChange={(v) => setStyle({ empireShade: v })} display="%" />
                <NumSlider label="Uporer shadow lomba (wordmark er pichone)" min={0} max={700} step={10} value={st.empireTopFadeH ?? 220}
                  onChange={(v) => setStyle({ empireTopFadeH: v })} display="px" />
                <NumSlider label="Uporer shadow strength" min={0} max={100} step={1} value={st.empireTopShade ?? 55}
                  onChange={(v) => setStyle({ empireTopShade: v })} display="%" />
                <div className="sub" style={{ marginBottom: 10 }}>Headline er lekha Text panel theke, size + upor-nich oikhan thekei (Headline size / Upor-nich)। Chobi r zoom / X / Y / brightness Photo panel theke। Canvas eo chobi tan diye pan, headline / quote / wordmark / naam tan diye sorano jay — ar kalo shade er dharer "SHADE" lekha pill ta sobsomoy dekha jay, oita tan diye shade lomba / choto kora jay।</div>
              </>)}
              <div className="srow">
                <label>Slide size</label>
                <div className="toggle">
                  <button className={!st.canvas34 ? "on" : ""} onClick={() => setStyle({ canvas34: false })}>4:5 · 1350</button>
                  <button className={st.canvas34 ? "on" : ""} onClick={() => setStyle({ canvas34: true })}>3:4 · 1440</button>
                </div>
              </div>
              <div className="sub" style={{ marginBottom: 10 }}>3:4 = reference page er size (ektu beshi lomba)। Puro carousel er sob slide (cover shoho) ek-i size rekho — noile Instagram crop kore dey।</div>
              {st.preset !== "xcard" && st.preset !== "double" && st.preset !== "dcard" && st.preset !== "empire" && (<>
              <div className="srow">
                <label>Video frame</label>
                <div className="toggle">
                  <button className={st.frameAuto !== false ? "on" : ""} onClick={() => setStyle({ frameAuto: true })}>Auto (video ratio)</button>
                  <button className={st.frameAuto === false ? "on" : ""} onClick={() => setStyle({ frameAuto: false })}>16:9 lock</button>
                </div>
              </div>
              </>)}
              <div className="sub" style={{ marginBottom: 10 }}>Auto thakle frame upload kora video r ratio onujayi nije adjust hoy — 16:9 te full chaora, lomba (9:16) video te frame o lomba hoye majhkhane boshe।</div>
            </>)}
            {Number(slide.template) === 2 && (<>
              <NumSlider label="Gol size" min={80} max={230} step={2} value={st.insetSize}
                onChange={(v) => setStyle({ insetSize: v })} display="px" />
              <div className="srow">
                <label>Gol jayga</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  {[["tl", "Upor-Baam"], ["tr", "Upor-Daan"], ["bl", "Nich-Baam"], ["br", "Nich-Daan"]].map(([v, lbl]) => (
                    <button key={v} className={`chipbtn${st.insetPos === v && st.insetCX == null ? " on" : ""}`} onClick={() => setStyle({ insetPos: v, insetCX: null, insetCY: null })}>{lbl}</button>
                  ))}
                </div>
              </div>
              <Toggle label="Gol ring" on={st.insetRing} onClick={() => setStyle({ insetRing: !st.insetRing })} />
              <div className="srow">
                <label>Layer</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  <button className={`chipbtn${st.insetLayer !== "behind" ? " on" : ""}`}
                    onClick={() => setStyle({ insetLayer: "top" })}>Upor</button>
                  <button className={`chipbtn${st.insetLayer === "behind" ? " on" : ""}`}
                    disabled={cutoutBusy} onClick={enableBehind}>
                    {cutoutBusy ? "Character kata hocche…" : "Character er pichone"}
                  </button>
                </div>
              </div>
              {st.insetLayer === "behind" && (
                <p className="sub">Character circle er upore — circle pichon theke ber hoye thakbe. Cover photo bodlaile abar banate hobe.</p>
              )}
            </>)}
            {[3, 4, 5].includes(Number(slide.template)) && (<>
              <NumSlider label="Card size" min={0.6} max={1.05} step={0.01} value={st.cardScale}
                onChange={(v) => setStyle({ cardScale: v })} display="%" />
              <NumSlider label="Card kona" min={0} max={60} step={1} value={st.cardRadius}
                onChange={(v) => setStyle({ cardRadius: v })} display="px" />
            </>)}
            {isCardReel && (
              <div className="sub">Card Reel er card frame LOCKED — map onujayi fixed (39, 540 · 1002×839, kona 100)। Card sorano/resize hobe na; bhitore media pan/zoom hobe, watermark sorano jabe।</div>
            )}
            {Number(slide.template) === 6 && (
              <div className="sub">Roundup template e extra kichu nai।</div>
            )}
            <div className="legacy-slide-actions">
              <button className="btn" style={{ width: "100%", marginBottom: 9 }} onClick={addSlide}>
                + Notun slide jog koro
              </button>
              <div className="row" style={{ marginBottom: 9 }}>
                <button className="btn" onClick={() => move(-1)}>← Age</button>
                <button className="btn" onClick={() => move(1)}>Pore →</button>
              </div>
              <div className="row" style={{ marginBottom: 9 }}>
                <button className="btn" onClick={() => dupSlide()}>Copy</button>
                <button className="btn danger" onClick={() => delSlide()}>Muchho</button>
              </div>
            </div>
            <button className="btn" style={{ width: "100%" }} onClick={() => update({ style: defaultStyle() })}>
              Reset — template default
            </button>
          </>)}
          </div>
        </aside>
        )}
      </div>
      {toast && <div className="toast">{toast}</div>}

      {gridOpen && (
        <div className="dl-backdrop" onClick={() => setGridOpen(false)}>
          <div className="dl-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="dl-head">
              <button className="dl-back" onClick={() => setGridOpen(false)} aria-label="back">←</button>
              <h3>Sob slides</h3>
            </div>
            <div className="dl-thumbs">
              {slides.map((s, i) => (
                <DlThumb key={i} slide={s} accent={accent} n={i + 1} on={i === current} badge={s.mediaType === "video"}
                  onClick={() => { setCurrent(i); setGridOpen(false); }} />
              ))}
            </div>
            <div className="dl-hint">Slide e tap korle oita editor e khulbe</div>
          </div>
        </div>
      )}

      {histOpen && (
        <div className="dl-backdrop" onClick={() => setHistOpen(false)}>
          <div className="dl-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="dl-head">
              <button className="dl-back" onClick={() => setHistOpen(false)} aria-label="back">←</button>
              <h3>History</h3>
            </div>
            <div className="dl-sub">Purono version gula — restore korle ekhon kar obostha o history te save hoye jabe, tai restore o ferot ana jay.</div>
            {!projectId ? (
              <div className="dl-hint">Age carousel ta save koro — tarpor theke history joma hobe.</div>
            ) : versions === null ? (
              <div className="dl-hint">Loading...</div>
            ) : versions.length === 0 ? (
              <div className="dl-hint">Ekhono kono version nai. Edit kore save korle ager obostha ekhane joma hobe (sorbochcho 20 ta).</div>
            ) : (
              <div className="hist-list">
                {versions.map((v) => (
                  <div className="hist-row" key={v.id}>
                    <div className="hist-meta">
                      <b>{new Date(v.createdAt).toLocaleString()}</b>
                      <span>{v.name} · {v.slideCount} slide</span>
                    </div>
                    <button className="btn small" disabled={histBusy === v.id} onClick={() => restoreVer(v)}>Restore</button>
                    <button className="btn small danger" disabled={histBusy === v.id} onClick={() => deleteVer(v)}>Muchho</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {dlOpen && (
        <div className="dl-backdrop" onClick={() => { if (!dlBusy) setDlOpen(false); }}>
          <div className="dl-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="dl-head">
              <button className="dl-back" onClick={() => { if (!dlBusy) setDlOpen(false); }} aria-label="back">←</button>
              <h3>Download</h3>
            </div>
            <div className="dl-label">File type</div>
            <button className="dl-typerow" onClick={() => setDlFormat(dlFormat === "png" ? "jpg" : "png")}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6C3CE9" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5-9 9" /></svg>
              <span className="dl-type-name">{dlFormat.toUpperCase()}</span>
              {dlFormat === "png" && <span className="dl-pill">Suggested</span>}
              <svg className="dl-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#71717E" strokeWidth="2.2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <div className="dl-hint">Row te tap kore PNG / JPG bodlaw</div>
            <div className="dl-label">Size</div>
            <div className="dl-sizepx">{Math.round(dlDims.w * dlScale).toLocaleString("en-US")} × {Math.round(dlDims.h * dlScale).toLocaleString("en-US")} px</div>
            <NumSlider label="Scale" min={0.5} max={2} step={0.25} value={dlScale}
              onChange={setDlScale} display="×" />
            {dlFormat === "jpg" && (<>
              <div className="dl-label">Quality</div>
              <div className="chiprow" style={{ margin: 0 }}>
                <button className={`chipbtn${dlQualityMode === "compress" ? " on" : ""}`} onClick={() => setDlQualityMode("compress")}>Compress</button>
                <button className={`chipbtn${dlQualityMode === "high" ? " on" : ""}`} onClick={() => setDlQualityMode("high")}>High</button>
              </div>
            </>)}
            {[...dlSel].some((i) => isVidSlide(slides[i])) && (<>
              <div className="dl-label">Video slide</div>
              <div className="chiprow" style={{ margin: 0 }}>
                <button className={`chipbtn${dlVideoMode === "video" ? " on" : ""}`} onClick={() => setDlVideoMode("video")}>Video hisebe</button>
                <button className={`chipbtn${dlVideoMode === "poster" ? " on" : ""}`} onClick={() => setDlVideoMode("poster")}>Poster (PNG/JPG)</button>
              </div>
              <div className="dl-hint">Video mode: puropuri video file, lekha shoho bake kora. Poster mode: ek frame er chobi.</div>
              {dlVideoMode === "video" && (<>
                <div className="dl-label">Render engine</div>
                <div className="chiprow" style={{ margin: 0 }}>
                  <button className={`chipbtn${dlEngine === "server" ? " on" : ""}`} disabled={serverState === "no"} onClick={() => setDlEngine("server")}>Server (fast)</button>
                  <button className={`chipbtn${dlEngine === "phone" ? " on" : ""}`} onClick={() => setDlEngine("phone")}>Phone (slow)</button>
                </div>
                <div className="dl-hint">{serverState === "no"
                  ? "Render server ekhon available na — phone ei render hobe."
                  : "Server: video server e bane, phone free thake + audio shoho ashe. Phone: ager motoi, somoy lage."}</div>
              </>)}
            </>)}
            <div className="dl-label">Slides</div>
            <div className="srow">
              <div className="chiprow" style={{ margin: 0 }}>
                <button className={`chipbtn${dlSel.size === slides.length ? " on" : ""}`}
                  onClick={() => setDlSel(new Set(slides.map((_, i) => i)))}>All slides</button>
                <button className="chipbtn" onClick={() => setDlSel(new Set())}>Kono tai na</button>
              </div>
              <span className="val">{dlSel.size} select</span>
            </div>
            <div className="dl-thumbs">
              {slides.map((s, i) => (
                <DlThumb key={i} slide={s} accent={accent} n={i + 1} on={dlSel.has(i)} badge={s.mediaType === "video"}
                  onClick={() => setDlSel((prev) => {
                    const nx = new Set(prev);
                    if (nx.has(i)) nx.delete(i); else nx.add(i);
                    return nx;
                  })} />
              ))}
            </div>
            <button className="btn btn-main dl-big" disabled={!dlSel.size || !!dlBusy} onClick={doDownload}>
              {dlBusy || "Download"}
            </button>
          </div>
        </div>
      )}
    </Shell>
  );
}

export default function EditorPage() {
  return (
    <Suspense fallback={<Shell><div className="sub">Loading...</div></Shell>}>
      <EditorInner />
    </Suspense>
  );
}
