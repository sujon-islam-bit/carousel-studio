"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Shell from "@/components/Shell";
import { TEMPLATES, blankSlide, demoSlides, defaultStyle, styleOf } from "@/lib/templates";
import { renderSlide, ensureFonts } from "@/lib/render";

function Thumb({ slide, accent, active, onClick }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) renderSlide(ref.current, slide, accent);
  }, [slide, accent]);
  return (
    <button className={`thumb${active ? " active" : ""}`} onClick={onClick} aria-label="slide">
      <canvas ref={ref} width={1080} height={1350} />
    </button>
  );
}

function NumSlider({ label, min, max, step, value, onChange, display }) {
  const dec = (String(step).split(".")[1] || "").length;
  const clean = (v) => Number(Math.min(max, Math.max(min, v)).toFixed(dec));
  return (
    <div className="srow">
      <label>{label}</label>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(clean(Number(e.target.value)))} />
      <input className="numin" type="number" min={min} max={max} step={step} value={value}
        onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) onChange(clean(v)); }} />
      {display !== undefined && <span className="val">{display}</span>}
    </div>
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

function Group({ title, open, onToggle, children }) {
  return (
    <div className="acc">
      <button className="acc-head" onClick={onToggle}>
        <span>{title}</span>
        <span className="acc-arrow">{open ? "▾" : "▸"}</span>
      </button>
      {open && <div className="acc-body">{children}</div>}
    </div>
  );
}

function EditorInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tplParam = Number(params.get("tpl") || 0);
  const idParam = params.get("id");

  const [slides, setSlides] = useState(null);
  const [current, setCurrent] = useState(0);
  const [accent, setAccent] = useState("blue");
  const [projectId, setProjectId] = useState(null);
  const [name, setName] = useState("");
  const [toast, setToast] = useState("");
  const [guides, setGuides] = useState(false);
  const [openGroup, setOpenGroup] = useState("text");
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const mainRef = useRef(null);
  const prevRef = useRef(null);
  const restoringRef = useRef(false);
  const slide = slides?.[current];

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
          return;
        }
      }
      if (tplParam >= 1 && tplParam <= 6) {
        const s = blankSlide(tplParam);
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

  useEffect(() => {
    if (slide && mainRef.current) renderSlide(mainRef.current, slide, accent);
  }, [slide, accent, slides]);

  const update = useCallback(
    (patch) => {
      setSlides((prev) => prev.map((s, i) => (i === current ? { ...s, ...patch } : s)));
    },
    [current]
  );

  const st = styleOf(slide);
  const setStyle = (patch) => update({ style: { ...styleOf(slide), ...patch } });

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
  function dupSlide() {
    setSlides((prev) => {
      const copy = [...prev];
      copy.splice(current + 1, 0, JSON.parse(JSON.stringify(prev[current])));
      return copy;
    });
    setCurrent(current + 1);
  }
  function delSlide() {
    if (slides.length <= 1) return;
    setSlides((prev) => prev.filter((_, i) => i !== current));
    setCurrent(Math.max(0, current - 1));
  }
  function move(dir) {
    const j = current + dir;
    if (j < 0 || j >= slides.length) return;
    setSlides((prev) => {
      const copy = [...prev];
      [copy[current], copy[j]] = [copy[j], copy[current]];
      return copy;
    });
    setCurrent(j);
  }
  function applyStyleToAll() {
    const style = JSON.parse(JSON.stringify(styleOf(slide)));
    setSlides((prev) => prev.map((s) => ({ ...s, style: { ...style } })));
    showToast("Style sob slide e boshaiche ✓");
  }

  async function downloadOne(i) {
    const c = document.createElement("canvas");
    await renderSlide(c, slides[i], accent);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `slide-${i + 1}.png`;
    a.click();
  }
  async function downloadAll() {
    for (let i = 0; i < slides.length; i++) {
      await downloadOne(i);
      await new Promise((r) => setTimeout(r, 450));
    }
    showToast("Sob slide download hoiche");
  }

  async function save() {
    let finalName = name;
    if (!projectId || !finalName) {
      finalName = window.prompt("Carousel er nam daw:", finalName || "Notun carousel");
      if (!finalName) return;
    }
    if (projectId) {
      const r = await fetch(`/api/projects/${projectId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: finalName, slides }),
      });
      if (r.ok) { setName(finalName); showToast("Save hoiche ✓"); }
      else showToast("Save holo na");
    } else {
      const r = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: finalName, slides }),
      });
      if (r.ok) {
        const d = await r.json();
        setProjectId(d.project.id);
        setName(finalName);
        router.replace(`/editor?id=${d.project.id}`);
        showToast("Save hoiche ✓");
      } else showToast("Save holo na");
    }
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
  const isInner = [3, 4, 5, 6].includes(Number(slide.template));
  const grp = (id) => openGroup === id;
  const tog = (id) => setOpenGroup(grp(id) ? "" : id);

  return (
    <Shell>
      <div className="topbar">
        <div>
          <h1 style={{ fontSize: 21 }}>Editor — {tpl.name}</h1>
          <div className="sub">{name || "Notun carousel"} · {slides.length} slide</div>
        </div>
        <div className="spacer" />
        <button className="btn" onClick={undo} disabled={!past.length}>↩ Undo</button>
        <button className="btn" onClick={redo} disabled={!future.length}>↪ Redo</button>
        <button className={`btn${guides ? " btn-main" : ""}`} onClick={() => setGuides(!guides)}>Guides</button>
        <div className="toggle">
          <button className={accent === "blue" ? "on" : ""} onClick={() => setAccent("blue")}>Nil</button>
          <button className={accent === "yellow" ? "on" : ""} onClick={() => setAccent("yellow")}>Holud</button>
        </div>
        <button className="btn hide-m" onClick={save}>Save</button>
        <button className="btn btn-main hide-m" onClick={downloadAll}>Download sob</button>
      </div>

      <div className="ed-layout">
        <div className="stage">
          <div className="preview">
            <canvas ref={mainRef} width={1080} height={1350} />
            {guides && (
              <div className="guides">
                <div className="g-box" /><div className="g-v" /><div className="g-h" />
              </div>
            )}
          </div>
          <div className="slides">
            {slides.map((s, i) => (
              <Thumb key={i} slide={s} accent={accent} active={i === current} onClick={() => setCurrent(i)} />
            ))}
            <button className="add" onClick={addSlide}>+</button>
          </div>
          <div className="sub">Slide {current + 1} / {slides.length} · 1080 × 1350 · PNG</div>
        </div>

        <aside className="panel">
          <h3>Slide {current + 1} — Sajaw</h3>

          <Group title="Text" open={grp("text")} onToggle={() => tog("text")}>
            {needs.includes("headline") && (
              <div className="field">
                <label>Headline</label>
                <textarea rows={3} value={slide.headline} onChange={(e) => update({ headline: e.target.value })} />
                <div className="hint"><i>*tara*</i> diye ghera shobdo accent rong hobe</div>
              </div>
            )}
            {needs.includes("body") && (
              <div className="field">
                <label>Lekha (body text)</label>
                <textarea rows={6} value={slide.bodyText} onChange={(e) => update({ bodyText: e.target.value })} />
              </div>
            )}
            {needs.includes("cta") && (
              <div className="field">
                <label>CTA line (bold)</label>
                <input type="text" value={slide.ctaText} onChange={(e) => update({ ctaText: e.target.value })} />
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
              <NumSlider label="Line height" min={0.95} max={1.35} step={0.01} value={st.lineHeight}
                onChange={(v) => setStyle({ lineHeight: v })} />
              <NumSlider label="Letter spacing" min={-2} max={20} step={0.5} value={st.letterSpacing}
                onChange={(v) => setStyle({ letterSpacing: v })} display="px" />
              <NumSlider label="Upor-nich" min={-260} max={260} step={4} value={st.headlineY}
                onChange={(v) => setStyle({ headlineY: v })} display="px" />
              <NumSlider label="Headline shadow" min={0} max={100} step={1} value={st.shadowStrength}
                onChange={(v) => setStyle({ shadowStrength: v })} display="%" />
              <div className="srow">
                <label>Alignment</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  <button className={`chipbtn${st.align === "" ? " on" : ""}`} onClick={() => setStyle({ align: "" })}>Default</button>
                  <button className={`chipbtn${st.align === "left" ? " on" : ""}`} onClick={() => setStyle({ align: "left" })}>Baam</button>
                  <button className={`chipbtn${st.align === "center" ? " on" : ""}`} onClick={() => setStyle({ align: "center" })}>Majhe</button>
                </div>
              </div>
              <div className="srow">
                <label>Font</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  {["Anton", "Oswald", "Archivo", "Inter"].map((f) => (
                    <button key={f} className={`chipbtn${st.fontFamily === f ? " on" : ""}`} onClick={() => setStyle({ fontFamily: f })}>{f}</button>
                  ))}
                </div>
              </div>
              <Toggle label="SOB CAPS" on={st.uppercase} onClick={() => setStyle({ uppercase: !st.uppercase })} />
            </>)}
            {needs.includes("body") && (<>
              <NumSlider label="Body size" min={28} max={60} step={1} value={st.bodySize}
                onChange={(v) => setStyle({ bodySize: v })} display="px" />
              <Toggle label="CTA dekhao" on={st.ctaShow} onClick={() => setStyle({ ctaShow: !st.ctaShow })} />
            </>)}
          </Group>

          <Group title="Colour" open={grp("colour")} onToggle={() => tog("colour")}>
            <div className="srow">
              <label>Accent rong</label>
              <input type="color" value={st.accentCustom || "#5C8CF0"}
                onChange={(e) => setStyle({ accentCustom: e.target.value })} />
              {st.accentCustom
                ? <button className="btn small" onClick={() => setStyle({ accentCustom: "" })}>Nil/Holud e ferot</button>
                : <span className="val">Nil/Holud</span>}
            </div>
            <div className="srow">
              <label>Headline rong</label>
              <input type="color" value={st.headlineColor}
                onChange={(e) => setStyle({ headlineColor: e.target.value })} />
              <span className="val">{st.headlineColor}</span>
            </div>
            {isInner && (
              <div className="srow">
                <label>Background</label>
                <input type="color" value={st.bgColor}
                  onChange={(e) => setStyle({ bgColor: e.target.value })} />
                <span className="val">{st.bgColor}</span>
              </div>
            )}
          </Group>

          <Group title="Photo" open={grp("photo")} onToggle={() => tog("photo")}>
            {needs.includes("image") && (
              <div className="field">
                <label>{Number(slide.template) === 2 ? "Main chobi" : "Chobi"}</label>
                <label className={`drop${slide.image ? " filled" : ""}`}>
                  <b>{slide.image ? "Chobi ache — bodlate tap koro" : "Chobi upload koro"}</b>
                  <br />tap kore gallery theke nao
                  <input type="file" accept="image/*" onChange={(e) => readFile(e.target.files[0], (d) => update({ image: d }))} />
                </label>
              </div>
            )}
            {needs.includes("image2") && (
              <div className="field">
                <label>Gol chobi</label>
                <label className={`drop${slide.image2 ? " filled" : ""}`}>
                  <b>{slide.image2 ? "Gol chobi ache — bodlate tap koro" : "Gol chobi upload koro"}</b>
                  <br />circle er vitore bosbe
                  <input type="file" accept="image/*" onChange={(e) => readFile(e.target.files[0], (d) => update({ image2: d }))} />
                </label>
              </div>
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
            {isCover && (<>
              <NumSlider label="Kalo gradient" min={0} max={1} step={0.05} value={st.gradientOpacity}
                onChange={(v) => setStyle({ gradientOpacity: v })} display="%" />
              <NumSlider label="Gradient lomba" min={300} max={1350} step={10} value={st.gradientHeight}
                onChange={(v) => setStyle({ gradientHeight: v })} display="px" />
            </>)}
          </Group>

          <Group title="Template extras" open={grp("extras")} onToggle={() => tog("extras")}>
            {isCover && (<>
              <div className="srow">
                <label>Handle Line</label>
                <input type="text" style={{ flex: 1 }} value={st.handle}
                  onChange={(e) => setStyle({ handle: e.target.value })} />
                <button className={`tgl${st.handleShow ? " on" : ""}`} onClick={() => setStyle({ handleShow: !st.handleShow })} aria-label="handle toggle" />
              </div>
              <NumSlider label="Handle Line size" min={28} max={72} step={1} value={st.handleSize}
                onChange={(v) => setStyle({ handleSize: v })} display="px" />
              <NumSlider label="Handle Line gap" min={10} max={200} step={1} value={st.handleGap ?? 54}
                onChange={(v) => setStyle({ handleGap: v })} display="px" />
              <NumSlider label="Handle Line offset" min={-200} max={200} step={1} value={st.handleOffset ?? 0}
                onChange={(v) => setStyle({ handleOffset: v })} display="px" />
              <Toggle label="Swipe chip" on={st.swipeShow} onClick={() => setStyle({ swipeShow: !st.swipeShow })} />
              <NumSlider label="Swipe size" min={18} max={48} step={1} value={st.swipeSize}
                onChange={(v) => setStyle({ swipeSize: v })} display="px" />
            </>)}
            {Number(slide.template) === 2 && (<>
              <NumSlider label="Gol size" min={80} max={230} step={2} value={st.insetSize}
                onChange={(v) => setStyle({ insetSize: v })} display="px" />
              <div className="srow">
                <label>Gol jayga</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  {[["tl", "Upor-Baam"], ["tr", "Upor-Daan"], ["bl", "Nich-Baam"], ["br", "Nich-Daan"]].map(([v, lbl]) => (
                    <button key={v} className={`chipbtn${st.insetPos === v ? " on" : ""}`} onClick={() => setStyle({ insetPos: v })}>{lbl}</button>
                  ))}
                </div>
              </div>
              <Toggle label="Gol ring" on={st.insetRing} onClick={() => setStyle({ insetRing: !st.insetRing })} />
            </>)}
            {[3, 4, 5].includes(Number(slide.template)) && (<>
              <NumSlider label="Card size" min={0.6} max={1.05} step={0.01} value={st.cardScale}
                onChange={(v) => setStyle({ cardScale: v })} display="%" />
              <NumSlider label="Card kona" min={0} max={60} step={1} value={st.cardRadius}
                onChange={(v) => setStyle({ cardRadius: v })} display="px" />
            </>)}
            {!isCover && Number(slide.template) !== 2 && ![3, 4, 5].includes(Number(slide.template)) && (
              <div className="sub">Ei template e extra kichu nai।</div>
            )}
          </Group>

          <Group title="Slide" open={grp("slide")} onToggle={() => tog("slide")}>
            <div className="field">
              <label>Template</label>
              <div className="chiprow">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    className={`chipbtn${Number(slide.template) === t.id ? " on" : ""}`}
                    onClick={() => update({ template: t.id })}
                  >
                    {t.id} · {t.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="row" style={{ marginBottom: 9 }}>
              <button className="btn" onClick={() => move(-1)}>← Age</button>
              <button className="btn" onClick={() => move(1)}>Pore →</button>
            </div>
            <div className="row" style={{ marginBottom: 9 }}>
              <button className="btn" onClick={dupSlide}>Copy</button>
              <button className="btn danger" onClick={delSlide}>Muchho</button>
              <button className="btn btn-main" onClick={() => downloadOne(current)}>PNG</button>
            </div>
            <button className="btn" style={{ width: "100%", marginBottom: 9 }} onClick={applyStyleToAll}>
              Style sob slide e lagaw
            </button>
            <button className="btn" style={{ width: "100%" }} onClick={() => update({ style: defaultStyle() })}>
              Reset — template default
            </button>
          </Group>
        </aside>
      </div>

      <div className="mobilebar">
        <button className="btn" onClick={save}>Save</button>
        <button className="btn" onClick={() => downloadOne(current)}>PNG</button>
        <button className="btn btn-main" onClick={downloadAll}>Download sob</button>
      </div>
      {toast && <div className="toast">{toast}</div>}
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
