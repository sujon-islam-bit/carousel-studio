import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { neon } from "@neondatabase/serverless";

// ---------------------------------------------------------------------------
// Backend selection: Neon Postgres when DATABASE_URL is set (production on
// Vercel), otherwise the local JSON file store (local dev, unchanged).
// Both backends expose the exact same shapes:
//   project = { id, name, createdAt, updatedAt, slides }
//   readProjects() -> newest first
// ---------------------------------------------------------------------------

const useDb = () => !!process.env.DATABASE_URL;

// ============================ Postgres (Neon) ==============================

let _sql = null;
function sql() {
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}

let _tableReady = null;
function ensureTable() {
  if (!_tableReady) {
    _tableReady = sql()`
      CREATE TABLE IF NOT EXISTS projects (
        id text PRIMARY KEY,
        name text NOT NULL,
        slides jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_at timestamptz NOT NULL,
        updated_at timestamptz NOT NULL,
        seq bigint GENERATED ALWAYS AS IDENTITY
      )
    `.catch((err) => {
      _tableReady = null; // allow a later call to retry
      throw err;
    });
  }
  return _tableReady;
}

const iso = (v) => (v instanceof Date ? v.toISOString() : new Date(v).toISOString());

function rowToProject(row) {
  return {
    id: row.id,
    name: row.name,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    slides: Array.isArray(row.slides) ? row.slides : [],
  };
}

async function dbReadProjects() {
  await ensureTable();
  const rows = await sql()`
    SELECT id, name, slides, created_at, updated_at
    FROM projects
    ORDER BY seq DESC
  `;
  return rows.map(rowToProject);
}

async function dbCreateProject({ name, slides }) {
  await ensureTable();
  const now = new Date().toISOString();
  const project = {
    id: randomUUID(),
    name: name || "Untitled carousel",
    createdAt: now,
    updatedAt: now,
    slides: Array.isArray(slides) ? slides : [],
  };
  await sql()`
    INSERT INTO projects (id, name, slides, created_at, updated_at)
    VALUES (${project.id}, ${project.name}, ${JSON.stringify(project.slides)}::jsonb,
            ${project.createdAt}, ${project.updatedAt})
  `;
  return project;
}

async function dbGetProject(id) {
  await ensureTable();
  const rows = await sql()`
    SELECT id, name, slides, created_at, updated_at
    FROM projects
    WHERE id = ${id}
  `;
  return rows.length ? rowToProject(rows[0]) : null;
}

async function dbUpdateProject(id, { name, slides }) {
  await ensureTable();
  const existing = await dbGetProject(id);
  if (!existing) return null;
  const updated = {
    ...existing,
    name: name ?? existing.name,
    slides: Array.isArray(slides) ? slides : existing.slides,
    updatedAt: new Date().toISOString(),
  };
  await sql()`
    UPDATE projects
    SET name = ${updated.name},
        slides = ${JSON.stringify(updated.slides)}::jsonb,
        updated_at = ${updated.updatedAt}
    WHERE id = ${id}
  `;
  return updated;
}

async function dbDeleteProject(id) {
  await ensureTable();
  const rows = await sql()`
    DELETE FROM projects
    WHERE id = ${id}
    RETURNING id
  `;
  return rows.length > 0;
}

// ============================ JSON file (local) ============================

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

async function jsonReadProjects() {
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

async function jsonCreateProject({ name, slides }) {
  const list = await jsonReadProjects();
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

async function jsonGetProject(id) {
  const list = await jsonReadProjects();
  return list.find((p) => p.id === id) || null;
}

async function jsonUpdateProject(id, { name, slides }) {
  const list = await jsonReadProjects();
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

async function jsonDeleteProject(id) {
  const list = await jsonReadProjects();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return false;
  await writeProjects(next);
  return true;
}

// ============================ Public interface =============================

export async function readProjects() {
  return useDb() ? dbReadProjects() : jsonReadProjects();
}

export async function createProject(args) {
  return useDb() ? dbCreateProject(args) : jsonCreateProject(args);
}

export async function getProject(id) {
  return useDb() ? dbGetProject(id) : jsonGetProject(id);
}

export async function updateProject(id, args) {
  return useDb() ? dbUpdateProject(id, args) : jsonUpdateProject(id, args);
}

export async function deleteProject(id) {
  return useDb() ? dbDeleteProject(id) : jsonDeleteProject(id);
}
