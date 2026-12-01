import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

const DATA_DIR = path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "projects.json");

async function ensureFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(FILE);
  } catch {
    await fs.writeFile(FILE, "[]", "utf8");
  }
}

export async function readProjects() {
  await ensureFile();
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeProjects(list) {
  await ensureFile();
  await fs.writeFile(FILE, JSON.stringify(list, null, 2), "utf8");
}

export async function createProject({ name, slides }) {
  const list = await readProjects();
  const now = new Date().toISOString();
  const project = {
    id: randomUUID(),
    name: name || "Untitled carousel",
    createdAt: now,
    updatedAt: now,
    slides: Array.isArray(slides) ? slides : [],
  };
  list.unshift(project);
  await writeProjects(list);
  return project;
}

export async function getProject(id) {
  const list = await readProjects();
  return list.find((p) => p.id === id) || null;
}

export async function updateProject(id, { name, slides }) {
  const list = await readProjects();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  list[idx] = {
    ...list[idx],
    name: name ?? list[idx].name,
    slides: Array.isArray(slides) ? slides : list[idx].slides,
    updatedAt: new Date().toISOString(),
  };
  await writeProjects(list);
  return list[idx];
}

export async function deleteProject(id) {
  const list = await readProjects();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return false;
  await writeProjects(next);
  return true;
}
