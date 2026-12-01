"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { renderSlide } from "@/lib/render";

function Row({ project, onDelete }) {
  const ref = useRef(null);
  useEffect(() => {
    if (project.slides?.length && ref.current) {
      renderSlide(ref.current, project.slides[0], "blue");
    }
  }, [project]);
  return (
    <div className="librow">
      <canvas ref={ref} width={1080} height={1350} />
      <div className="grow">
        <b>{project.name}</b>
        <span>
          {project.slides?.length || 0} slide · {new Date(project.updatedAt).toLocaleString()}
        </span>
      </div>
      <Link className="btn small" href={`/editor?id=${project.id}`}>Khulo</Link>
      <Link className="btn small" href={`/editor?id=${project.id}&history=1`}>History</Link>
      <button className="btn small danger" onClick={() => onDelete(project)}>Muchho</button>
    </div>
  );
}

export default function LibraryPage() {
  const [projects, setProjects] = useState(null);

  async function load() {
    const r = await fetch("/api/projects");
    const d = await r.json();
    setProjects(d.projects || []);
  }
  useEffect(() => { load(); }, []);

  async function onDelete(p) {
    if (!confirm(`"${p.name}" muche felba?`)) return;
    await fetch(`/api/projects/${p.id}`, { method: "DELETE" });
    load();
  }

  return (
    <Shell>
      <h1>My Carousels</h1>
      <div className="sub">Save kora sob carousel — khule abar edit ba download kora jabe।</div>
      <div style={{ height: 18 }} />
      {projects === null ? (
        <div className="sub">Loading...</div>
      ) : projects.length === 0 ? (
        <div className="sub">Ekhono kichu save kora hoy nai।</div>
      ) : (
        projects.map((p) => <Row key={p.id} project={p} onDelete={onDelete} />)
      )}
    </Shell>
  );
}
