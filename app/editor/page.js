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
  const mainRef = useRef(null);
  const slide = slides?.[current];

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2400);
  };

  // init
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

  // render main preview
  useEffect(() => {
    if (slide && mainRef.current) renderSlide(mainRef.current, slide, accent);
  }, [slide, accent, slides]);

  const update = useCallback(
    (patch) => {
      setSlides((prev) =>
        prev.map((s, i) => (i === current ? { ...s, ...patch } : s))
      );
    },
    [current]
  );

  const st = styleOf(slide);
  const setStyle = (patch) =>
    update({ style: { ...styleOf(slide), ...patch } });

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

  return (
    <Shell>
      <div className="topbar">
        <div>
          <h1 style={{ fontSize: 21 }}>Editor — {tpl.name}</h1>
          <div className="sub">{name || "Notun carousel"} · {slides.length} slide</div>
        </div>
        <div className="spacer" />
        <div className="toggle">
          <button className={accent === "blue" ? "on" : ""} onClick={() => setAccent("blue")}>Nil</button>
          <button className={accent === "yellow" ? "on" : ""} onClick={() => setAccent("yellow")}>Holud</button>
        </div>
        <button className="btn" onClick={save}>Save</button>
        <button className="btn btn-main" onClick={downloadAll}>Download sob</button>
      </div>

      <div className="ed-layout">
        <div className="stage">
          <div className="preview">
            <canvas ref={mainRef} width={1080} height={1350} />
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
              <div className="hint"><i>*tara*</i> diye ghera shobdo accent rong hobe</div>
            </div>
          )}

          <div className="sect">
            <h4>Style — Puro Sajaw</h4>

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
            {[3, 4, 5, 6].includes(Number(slide.template)) && (
              <div className="srow">
                <label>Background</label>
                <input type="color" value={st.bgColor}
                  onChange={(e) => setStyle({ bgColor: e.target.value })} />
                <span className="val">{st.bgColor}</span>
              </div>
            )}

            {needs.includes("headline") && (<>
              <div className="srow">
                <label>Headline size</label>
                <input type="range" min="0" max="120" step="2" value={st.headlineSize}
                  onChange={(e) => setStyle({ headlineSize: Number(e.target.value) })} />
                <span className="val">{st.headlineSize === 0 ? "Auto" : st.headlineSize}</span>
              </div>
              <div className="srow">
                <label>Headline shadow</label>
                <input type="range" min="0" max="100" step="1" value={st.shadowStrength}
                  onChange={(ev) => setStyle({ shadowStrength: Number(ev.target.value) })} />
                <span className="val">{st.shadowStrength}%</span>
              </div>
              <div className="srow">
                <label>Line height</label>
                <input type="range" min="0.95" max="1.35" step="0.01" value={st.lineHeight}
                  onChange={(e) => setStyle({ lineHeight: Number(e.target.value) })} />
                <span className="val">{st.lineHeight.toFixed(2)}</span>
              </div>
              <div className="srow">
                <label>Upor-nich</label>
                <input type="range" min="-260" max="260" step="4" value={st.headlineY}
                  onChange={(e) => setStyle({ headlineY: Number(e.target.value) })} />
                <span className="val">{st.headlineY}px</span>
              </div>
              <div className="srow">
                <label>Alignment</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  <button className={`chipbtn${st.align === "" ? " on" : ""}`} onClick={() => setStyle({ align: "" })}>Default</button>
                  <button className={`chipbtn${st.align === "left" ? " on" : ""}`} onClick={() => setStyle({ align: "left" })}>Baam</button>
                  <button className={`chipbtn${st.align === "center" ? " on" : ""}`} onClick={() => setStyle({ align: "center" })}>Majhe</button>
                </div>
              </div>
            </>)}

            {needs.includes("body") && (<>
              <div className="srow">
                <label>Body size</label>
                <input type="range" min="28" max="60" step="1" value={st.bodySize}
                  onChange={(e) => setStyle({ bodySize: Number(e.target.value) })} />
                <span className="val">{st.bodySize}px</span>
              </div>
              <div className="srow">
                <label>CTA dekhao</label>
                <button className={`tgl${st.ctaShow ? " on" : ""}`} onClick={() => setStyle({ ctaShow: !st.ctaShow })} aria-label="cta toggle" />
              </div>
            </>)}

            {[1, 2].includes(Number(slide.template)) && (<>
              <div className="srow">
                <label>Handle</label>
                <input type="text" style={{ flex: 1 }} value={st.handle}
                  onChange={(e) => setStyle({ handle: e.target.value })} />
                <button className={`tgl${st.handleShow ? " on" : ""}`} onClick={() => setStyle({ handleShow: !st.handleShow })} aria-label="handle toggle" />
              </div>
              <div className="srow">
                <label>Swipe chip</label>
                <button className={`tgl${st.swipeShow ? " on" : ""}`} onClick={() => setStyle({ swipeShow: !st.swipeShow })} aria-label="swipe toggle" />
                <span className="val">{st.swipeShow ? "On" : "Off"}</span>
              </div>
              <div className="srow">
                <label>Kalo gradient</label>
                <input type="range" min="0" max="1" step="0.05" value={st.gradientOpacity}
                  onChange={(e) => setStyle({ gradientOpacity: Number(e.target.value) })} />
                <span className="val">{Math.round(st.gradientOpacity * 100)}%</span>
              </div>
            </>)}

            {needs.includes("image") && (<>
              <div className="srow">
                <label>Chobi zoom</label>
                <input type="range" min="1" max="2.5" step="0.05" value={st.imgZoom}
                  onChange={(e) => setStyle({ imgZoom: Number(e.target.value) })} />
                <span className="val">{st.imgZoom.toFixed(2)}x</span>
              </div>
              <div className="srow">
                <label>Chobi X</label>
                <input type="range" min="0" max="100" step="1" value={st.imgX}
                  onChange={(e) => setStyle({ imgX: Number(e.target.value) })} />
                <span className="val">{st.imgX}%</span>
              </div>
              <div className="srow">
                <label>Chobi Y</label>
                <input type="range" min="0" max="100" step="1" value={st.imgY}
                  onChange={(e) => setStyle({ imgY: Number(e.target.value) })} />
                <span className="val">{st.imgY}%</span>
              </div>
              <div className="srow">
                <label>Brightness</label>
                <input type="range" min="0.4" max="1.3" step="0.05" value={st.brightness}
                  onChange={(e) => setStyle({ brightness: Number(e.target.value) })} />
                <span className="val">{st.brightness.toFixed(2)}</span>
              </div>
            </>)}

            {Number(slide.template) === 2 && (<>
              <div className="srow">
                <label>Gol size</label>
                <input type="range" min="80" max="230" step="2" value={st.insetSize}
                  onChange={(e) => setStyle({ insetSize: Number(e.target.value) })} />
                <span className="val">{st.insetSize}px</span>
              </div>
              <div className="srow">
                <label>Gol jayga</label>
                <div className="chiprow" style={{ margin: 0 }}>
                  {[["tl", "Upor-Baam"], ["tr", "Upor-Daan"], ["bl", "Nich-Baam"], ["br", "Nich-Daan"]].map(([v, lbl]) => (
                    <button key={v} className={`chipbtn${st.insetPos === v ? " on" : ""}`} onClick={() => setStyle({ insetPos: v })}>{lbl}</button>
                  ))}
                </div>
              </div>
              <div className="srow">
                <label>Gol ring</label>
                <button className={`tgl${st.insetRing ? " on" : ""}`} onClick={() => setStyle({ insetRing: !st.insetRing })} aria-label="ring toggle" />
                <span className="val">{st.insetRing ? "On" : "Off"}</span>
              </div>
            </>)}

            {[3, 4, 5].includes(Number(slide.template)) && (<>
              <div className="srow">
                <label>Card size</label>
                <input type="range" min="0.6" max="1.05" step="0.01" value={st.cardScale}
                  onChange={(e) => setStyle({ cardScale: Number(e.target.value) })} />
                <span className="val">{Math.round(st.cardScale * 100)}%</span>
              </div>
              <div className="srow">
                <label>Card kona</label>
                <input type="range" min="0" max="60" step="1" value={st.cardRadius}
                  onChange={(e) => setStyle({ cardRadius: Number(e.target.value) })} />
                <span className="val">{st.cardRadius}px</span>
              </div>
            </>)}

            <button className="btn" style={{ width: "100%", marginTop: 6 }}
              onClick={() => update({ style: defaultStyle() })}>
              Reset — template default
            </button>
          </div>

          <div className="row" style={{ marginBottom: 9 }}>
            <button className="btn" onClick={() => move(-1)}>← Age</button>
            <button className="btn" onClick={() => move(1)}>Pore →</button>
          </div>
          <div className="row">
            <button className="btn" onClick={dupSlide}>Copy</button>
            <button className="btn danger" onClick={delSlide}>Muchho</button>
            <button className="btn btn-main" onClick={() => downloadOne(current)}>PNG</button>
          </div>
        </aside>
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
