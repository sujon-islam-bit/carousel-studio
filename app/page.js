"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { TEMPLATES } from "@/lib/templates";
import { renderSlide } from "@/lib/render";

function ProjectThumb({ project }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!project.slides?.length) return;
      const c = document.createElement("canvas");
      await renderSlide(c, project.slides[0], "blue");
      if (alive) setUrl(c.toDataURL("image/jpeg", 0.7));
    })();
    return () => { alive = false; };
  }, [project]);
  if (!url) return <div style={{ aspectRatio: "4/5", background: "#0B111D" }} />;
  return <img src={url} alt="" />;
}

export default function Dashboard() {
  const [projects, setProjects] = useState(null);
  const [madeToday, setMadeToday] = useState(0);

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => {
        const list = d.projects || [];
        setProjects(list);
        const today = new Date().toDateString();
        setMadeToday(
          list.filter((p) => new Date(p.createdAt).toDateString() === today).length
        );
      })
      .catch(() => setProjects([]));
  }, []);

  return (
    <Shell>
      <h1>
        Shondhya, <span className="grad">Sujon</span> 👋
      </h1>
      <div className="sub">Ajke 4–5 ta carousel er plan — konta diye shuru korba?</div>
      <div className="stats">
        <div className="stat"><b>{TEMPLATES.length}</b><span>Templates</span></div>
        <div className="stat"><b>{projects === null ? "…" : projects.length}</b><span>Save kora carousel</span></div>
        <div className="stat"><b>{projects === null ? "…" : madeToday}</b><span>Ajke banano</span></div>
      </div>

      <h2>Templates — ekta beche naw</h2>
      <div className="grid">
        {TEMPLATES.slice(0, 3).map((t) => (
          <div className="card" key={t.id}>
            <img src={t.thumb} alt="" />
            <div className="cbody">
              <b>{t.id} · {t.name}</b>
              <span>{t.bn}</span>
              <br />
              <Link className="use" href={`/editor?tpl=${t.id}`}>Use koro</Link>
            </div>
          </div>
        ))}
      </div>

      <h2>Recent — save kora carousel</h2>
      {projects === null ? (
        <div className="sub">Loading...</div>
      ) : projects.length === 0 ? (
        <div className="sub">Ekhono kichu save kora hoy nai — template beche prothom carousel banao.</div>
      ) : (
        <div className="recent">
          {projects.slice(0, 4).map((p) => (
            <Link className="card" key={p.id} href={`/editor?id=${p.id}`}>
              <ProjectThumb project={p} />
              <div className="cbody">
                <b>{p.name}</b>
                <span>{p.slides?.length || 0} slide · {new Date(p.updatedAt).toLocaleDateString()}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Shell>
  );
}
