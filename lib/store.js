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
//   version (list shape) = { id, projectId, name, createdAt, slideCount }
//   listVersions(projectId) -> newest first; updateProject() snapshots the
//   previous state first (throttled, see VERSION_* below); deleting a
//   project deletes its versions too.
// ---------------------------------------------------------------------------

const useDb = () => !!process.env.DATABASE_URL;

// ============================ Version history ==============================
// On every updateProject() the PREVIOUS state is snapshotted as a version,
// throttled so autosave doesn't spam: a snapshot is taken only when the
// project's last snapshot is older than 5 minutes OR the slide count of the
// state being snapshotted differs from the last snapshot's slide count.
// At most VERSION_CAP newest versions are kept per project.
const VERSION_CAP = 20;
const VERSION_MIN_GAP_MS = 5 * 60 * 1000;

// last: { createdAt, slideCount } | null (the project's newest snapshot)
function shouldSnapshot(last, prevSlides) {
  if (!last) return true;
  if (Date.now() - new Date(last.createdAt).getTime() > VERSION_MIN_GAP_MS)
    return true;
  const prevCount = Array.isArray(prevSlides) ? prevSlides.length : 0;
  return prevCount !== (last.slideCount ?? 0);
}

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

let _versionsReady = null;
function ensureVersionsTable() {
  if (!_versionsReady) {
    _versionsReady = (async () => {
      await sql()`
        CREATE TABLE IF NOT EXISTS project_versions (
          id text PRIMARY KEY,
          project_id text NOT NULL,
          name text NOT NULL,
          slides jsonb NOT NULL DEFAULT '[]'::jsonb,
          created_at timestamptz NOT NULL,
          seq bigint GENERATED ALWAYS AS IDENTITY
        )
      `;
      await sql()`
        CREATE INDEX IF NOT EXISTS project_versions_project_seq
        ON project_versions (project_id, seq DESC)
      `;
    })().catch((err) => {
      _versionsReady = null; // allow a later call to retry
      throw err;
    });
  }
  return _versionsReady;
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

async function dbLastVersion(projectId) {
  await ensureVersionsTable();
  const rows = await sql()`
    SELECT created_at, jsonb_array_length(slides) AS slide_count
    FROM project_versions
    WHERE project_id = ${projectId}
    ORDER BY seq DESC
    LIMIT 1
  `;
  return rows.length
    ? { createdAt: iso(rows[0].created_at), slideCount: rows[0].slide_count }
    : null;
}

// Insert a snapshot and enforce the per-project cap (newest VERSION_CAP kept).
async function dbInsertVersion(projectId, { name, slides }) {
  await ensureVersionsTable();
  const version = {
    id: randomUUID(),
    projectId,
    name: name || "Untitled carousel",
    createdAt: new Date().toISOString(),
    slides: Array.isArray(slides) ? slides : [],
  };
  await sql()`
    INSERT INTO project_versions (id, project_id, name, slides, created_at)
    VALUES (${version.id}, ${projectId}, ${version.name},
            ${JSON.stringify(version.slides)}::jsonb, ${version.createdAt})
  `;
  await sql()`
    DELETE FROM project_versions
    WHERE project_id = ${projectId}
      AND id NOT IN (
        SELECT id FROM project_versions
        WHERE project_id = ${projectId}
        ORDER BY seq DESC
        LIMIT ${VERSION_CAP}
      )
  `;
  return version;
}

// Snapshot the pre-update state if the throttle rule allows it. A capture
// failure must never break the save itself.
async function dbCaptureVersion(projectId, prev) {
  try {
    const last = await dbLastVersion(projectId);
    if (shouldSnapshot(last, prev.slides)) {
      await dbInsertVersion(projectId, { name: prev.name, slides: prev.slides });
    }
  } catch (err) {
    console.error("version capture failed:", err);
  }
}

async function dbListVersions(projectId) {
  await ensureVersionsTable();
  const rows = await sql()`
    SELECT id, project_id, name, created_at,
           jsonb_array_length(slides) AS slide_count
    FROM project_versions
    WHERE project_id = ${projectId}
    ORDER BY seq DESC
  `;
  return rows.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    name: r.name,
    createdAt: iso(r.created_at),
    slideCount: r.slide_count,
  }));
}

async function dbRestoreVersion(projectId, versionId) {
  await ensureTable();
  await ensureVersionsTable();
  const rows = await sql()`
    SELECT name, slides FROM project_versions
    WHERE id = ${versionId} AND project_id = ${projectId}
  `;
  if (!rows.length) return null;
  const current = await dbGetProject(projectId);
  if (!current) return null;
  // Snapshot the current state first, so the restore itself can be undone.
  await dbInsertVersion(projectId, { name: current.name, slides: current.slides });
  const updated = {
    ...current,
    name: rows[0].name,
    slides: Array.isArray(rows[0].slides) ? rows[0].slides : [],
    updatedAt: new Date().toISOString(),
  };
  await sql()`
    UPDATE projects
    SET name = ${updated.name},
        slides = ${JSON.stringify(updated.slides)}::jsonb,
        updated_at = ${updated.updatedAt}
    WHERE id = ${projectId}
  `;
  return updated;
}

async function dbDeleteVersion(projectId, versionId) {
  await ensureVersionsTable();
  const rows = await sql()`
    DELETE FROM project_versions
    WHERE id = ${versionId} AND project_id = ${projectId}
    RETURNING id
  `;
  return rows.length > 0;
}

async function dbUpdateProject(id, { name, slides }) {
  await ensureTable();
  const existing = await dbGetProject(id);
  if (!existing) return null;
  await dbCaptureVersion(id, existing);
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
  await ensureVersionsTable();
  await sql()`
    DELETE FROM project_versions
    WHERE project_id = ${id}
  `;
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

// Versions live in their own file: a flat array of
// { id, projectId, name, createdAt, slides }, newest first.
const VERSIONS_FILE = path.join(DATA_DIR, "versions.json");

async function ensureVersionsFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(VERSIONS_FILE);
  } catch {
    await fs.writeFile(VERSIONS_FILE, "[]", "utf8");
  }
}

async function jsonReadVersions() {
  await ensureVersionsFile();
  try {
    const raw = await fs.readFile(VERSIONS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function jsonWriteVersions(list) {
  await ensureVersionsFile();
  await fs.writeFile(VERSIONS_FILE, JSON.stringify(list, null, 2), "utf8");
}

// Keep only the newest VERSION_CAP versions of one project in the list.
function capVersions(list, projectId) {
  let seen = 0;
  return list.filter((v) => v.projectId !== projectId || ++seen <= VERSION_CAP);
}

function makeVersion(projectId, { name, slides }) {
  return {
    id: randomUUID(),
    projectId,
    name: name || "Untitled carousel",
    createdAt: new Date().toISOString(),
    slides: Array.isArray(slides) ? slides : [],
  };
}

// Snapshot the pre-update state if the throttle rule allows it. A capture
// failure must never break the save itself.
async function jsonCaptureVersion(projectId, prev) {
  try {
    const versions = await jsonReadVersions();
    const last = versions.find((v) => v.projectId === projectId) || null;
    const lastMeta = last
      ? { createdAt: last.createdAt, slideCount: last.slides?.length || 0 }
      : null;
    if (!shouldSnapshot(lastMeta, prev.slides)) return;
    versions.unshift(makeVersion(projectId, prev));
    await jsonWriteVersions(capVersions(versions, projectId));
  } catch (err) {
    console.error("version capture failed:", err);
  }
}

async function jsonListVersions(projectId) {
  const versions = await jsonReadVersions();
  return versions
    .filter((v) => v.projectId === projectId)
    .map((v) => ({
      id: v.id,
      projectId: v.projectId,
      name: v.name,
      createdAt: v.createdAt,
      slideCount: Array.isArray(v.slides) ? v.slides.length : 0,
    }));
}

async function jsonRestoreVersion(projectId, versionId) {
  const versions = await jsonReadVersions();
  const version = versions.find(
    (v) => v.id === versionId && v.projectId === projectId
  );
  if (!version) return null;
  const list = await jsonReadProjects();
  const idx = list.findIndex((p) => p.id === projectId);
  if (idx === -1) return null;
  // Snapshot the current state first, so the restore itself can be undone.
  versions.unshift(makeVersion(projectId, list[idx]));
  await jsonWriteVersions(capVersions(versions, projectId));
  list[idx] = {
    ...list[idx],
    name: version.name,
    slides: Array.isArray(version.slides) ? version.slides : [],
    updatedAt: new Date().toISOString(),
  };
  await writeProjects(list);
  return list[idx];
}

async function jsonDeleteVersion(projectId, versionId) {
  const versions = await jsonReadVersions();
  const next = versions.filter(
    (v) => !(v.id === versionId && v.projectId === projectId)
  );
  if (next.length === versions.length) return false;
  await jsonWriteVersions(next);
  return true;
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
  await jsonCaptureVersion(id, list[idx]);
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
  const versions = await jsonReadVersions();
  const kept = versions.filter((v) => v.projectId !== id);
  if (kept.length !== versions.length) await jsonWriteVersions(kept);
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

export async function listVersions(projectId) {
  return useDb() ? dbListVersions(projectId) : jsonListVersions(projectId);
}

export async function restoreVersion(projectId, versionId) {
  return useDb()
    ? dbRestoreVersion(projectId, versionId)
    : jsonRestoreVersion(projectId, versionId);
}

export async function deleteVersion(projectId, versionId) {
  return useDb()
    ? dbDeleteVersion(projectId, versionId)
    : jsonDeleteVersion(projectId, versionId);
}
