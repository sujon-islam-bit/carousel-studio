'use strict';
/*
 * Carousel Studio — video render worker.
 *
 * POST /jobs (multipart: spec JSON string, video file, overlay PNG file)
 *   -> composites the source video into a rect on a transparent canvas
 *      (cover-fit math mirroring the Studio canvas coverDraw), puts the
 *      overlay PNG on top, keeps source audio, writes an MP4.
 * Jobs run strictly one at a time (FIFO) — the host has ~1 GB RAM.
 *
 * Env: PORT (default 8080), WORKER_TOKEN (required for /jobs*).
 */

const express = require('express');
const multer = require('multer');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = parseInt(process.env.PORT || '8080', 10);
const WORKER_TOKEN = process.env.WORKER_TOKEN || '';
const ROOT = path.join(os.tmpdir(), 'render-jobs');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const MAX_UPLOAD = 500 * 1024 * 1024; // 500 MB
const FFMPEG_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const JOB_TTL_MS = 60 * 60 * 1000; // 1 hour

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const jobs = new Map(); // id -> job
const queue = []; // FIFO of job ids
let working = false;

const app = express();

// CORS: the Studio editor calls this worker directly from the browser
// (uploads are too big to proxy through Vercel). Auth is the token
// header, not cookies, so a wildcard origin is fine here.
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'x-worker-token, content-type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) =>
      cb(null, crypto.randomUUID() + path.extname(file.originalname || '')),
  }),
  limits: { fileSize: MAX_UPLOAD, files: 2 },
});

// Accepts the master WORKER_TOKEN itself, or a short-lived signed token
// "<exp>.<hmac>" minted by the Studio server (POST /api/render/sign):
// sig = HMAC-SHA256(WORKER_TOKEN, String(exp)), exp = ms epoch. The
// browser only ever sees the signed form, never the master token.
function tokenOk(t) {
  if (!WORKER_TOKEN || !t) return false;
  if (t === WORKER_TOKEN) return true;
  const dot = t.indexOf('.');
  if (dot > 0) {
    const exp = Number(t.slice(0, dot));
    const sig = t.slice(dot + 1);
    if (Number.isFinite(exp) && exp > Date.now() && sig.length === 64) {
      const want = crypto
        .createHmac('sha256', WORKER_TOKEN)
        .update(String(exp))
        .digest('hex');
      try {
        return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want));
      } catch {
        return false;
      }
    }
  }
  return false;
}

function requireToken(req, res, next) {
  if (!tokenOk(req.get('x-worker-token'))) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  next();
}

app.get('/health', (req, res) => res.json({ ok: true }));

app.post(
  '/jobs',
  requireToken,
  upload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'overlay', maxCount: 1 },
  ]),
  (req, res) => {
    const cleanupUploads = () => {
      for (const f of Object.values(req.files || {}).flat()) {
        fs.rm(f.path, { force: true }, () => {});
      }
    };

    let spec;
    try {
      spec = JSON.parse(req.body.spec || '');
    } catch {
      cleanupUploads();
      return res.status(400).json({ error: 'spec is not valid JSON' });
    }
    const video = req.files && req.files.video && req.files.video[0];
    const overlay = req.files && req.files.overlay && req.files.overlay[0];
    if (!video || !overlay) {
      cleanupUploads();
      return res.status(400).json({ error: 'video and overlay files are required' });
    }

    const id = crypto.randomUUID();
    const dir = path.join(ROOT, id);
    fs.mkdirSync(dir, { recursive: true });
    const videoPath = path.join(dir, 'source' + path.extname(video.originalname || '.mp4'));
    const overlayPath = path.join(dir, 'overlay.png');
    fs.renameSync(video.path, videoPath);
    fs.renameSync(overlay.path, overlayPath);

    const job = {
      id,
      dir,
      videoPath,
      overlayPath,
      outPath: path.join(dir, 'out.mp4'),
      spec,
      status: 'queued',
      error: null,
      createdAt: Date.now(),
    };
    jobs.set(id, job);
    queue.push(id);
    pump();
    res.status(202).json({ id });
  }
);

app.get('/jobs/:id', requireToken, (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'no such job' });
  const body = { status: job.status };
  if (job.error) body.error = job.error;
  res.json(body);
});

app.get('/jobs/:id/file', requireToken, (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'no such job' });
  if (job.status !== 'done' || !fs.existsSync(job.outPath)) {
    return res.status(409).json({ error: 'file not ready' });
  }
  res.download(job.outPath, `render-${job.id}.mp4`, (err) => {
    // res.download's callback fires after the response has finished
    // (successfully or not). Only delete on a clean send.
    if (!err) deleteJob(job);
  });
});

// Multer / body errors -> JSON
app.use((err, req, res, next) => {
  if (err) {
    const code = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(code).json({ error: String(err.message || err) });
  }
  next();
});

function deleteJob(job) {
  jobs.delete(job.id);
  fs.rm(job.dir, { recursive: true, force: true }, () => {});
}

// Sweeper: drop anything older than 1 hour.
setInterval(() => {
  const now = Date.now();
  for (const job of jobs.values()) {
    if (now - job.createdAt > JOB_TTL_MS && job.status !== 'working') {
      deleteJob(job);
    }
  }
  // Also sweep orphan dirs left by crashes.
  fs.readdir(ROOT, (err, entries) => {
    if (err) return;
    for (const name of entries) {
      if (name === 'uploads' || jobs.has(name)) continue;
      const p = path.join(ROOT, name);
      fs.stat(p, (e, st) => {
        if (!e && now - st.mtimeMs > JOB_TTL_MS) {
          fs.rm(p, { recursive: true, force: true }, () => {});
        }
      });
    }
  });
}, 5 * 60 * 1000).unref();

function pump() {
  if (working) return;
  const id = queue.shift();
  if (!id) return;
  const job = jobs.get(id);
  if (!job) return pump();
  working = true;
  job.status = 'working';
  processJob(job)
    .catch((e) => {
      job.status = 'error';
      job.error = String((e && e.message) || e).slice(0, 2000);
    })
    .finally(() => {
      working = false;
      pump();
    });
}

function run(cmd, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args);
    let stdout = '';
    let stderr = '';
    let killed = false;
    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => {
      stderr = (stderr + d).slice(-8000);
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (killed) return reject(new Error(`${cmd} killed: exceeded ${timeoutMs}ms timeout`));
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${cmd} exited ${code}: ${stderr.trim().split('\n').slice(-5).join(' | ')}`));
    });
  });
}

async function probe(file) {
  const { stdout } = await run(
    'ffprobe',
    [
      '-v', 'error',
      '-show_entries', 'stream=codec_type,width,height,avg_frame_rate,r_frame_rate',
      '-show_entries', 'format=duration',
      '-of', 'json',
      file,
    ],
    60 * 1000
  );
  const info = JSON.parse(stdout);
  const streams = info.streams || [];
  const v = streams.find((s) => s.codec_type === 'video');
  if (!v) throw new Error('source has no video stream');
  const parseRate = (r) => {
    if (!r) return 0;
    const [n, d] = r.split('/').map(Number);
    return d ? n / d : n || 0;
  };
  const fps = parseRate(v.avg_frame_rate) || parseRate(v.r_frame_rate) || 30;
  return {
    iw: v.width,
    ih: v.height,
    fps,
    duration: parseFloat((info.format && info.format.duration) || '0') || 0,
    hasAudio: streams.some((s) => s.codec_type === 'audio'),
  };
}

const num = (v, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : dflt;
};

async function processJob(job) {
  const spec = job.spec || {};
  const canvas = spec.canvas || {};
  const rect = spec.rect || {};
  const cw = Math.round(num(canvas.w, 1080));
  const ch = Math.round(num(canvas.h, 1350));
  const rx = num(rect.x, 0);
  const ry = num(rect.y, 0);
  const rw = num(rect.w, cw);
  const rh = num(rect.h, ch);
  const zoom = num(spec.zoom, 1) || 1;
  const fx = num(spec.fx, 0.5);
  const fy = num(spec.fy, 0.5);
  const brightness = num(spec.brightness, 1);
  const saturation = num(spec.saturation, 1);
  const contrast = num(spec.contrast, 1);
  const flipX = !!spec.flipX;
  const offX = num(spec.offX, 0); // free finger-pan offset px (coverDraw imgOffX/Y)
  const offY = num(spec.offY, 0);

  const meta = await probe(job.videoPath);
  const { iw, ih } = meta;
  if (!iw || !ih) throw new Error('could not read source dimensions');
  const fps = Math.min(meta.fps || 30, 60);
  const duration = meta.duration > 0 ? meta.duration : null;

  // Cover-fit math — mirrors the Studio canvas coverDraw exactly:
  //   s = max(rw/iw, rh/ih) * zoom; dw = iw*s; dh = ih*s;
  //   dx = rect.x - (dw - rect.w)*fx; dy = rect.y - (dh - rect.h)*fy
  // The canvas also CLIPS the drawn image to the rect, so in ffmpeg the
  // scaled video is first composited onto a rect-sized transparent layer
  // at (-(dw-rw)*fx, -(dh-rh)*fy) — negative offsets crop, positive pad —
  // and that layer is then placed at (rect.x, rect.y) on the main canvas.
  const s = (spec.fit === 'contain' ? Math.min(rw / iw, rh / ih) : Math.max(rw / iw, rh / ih)) * zoom;
  const dw = Math.max(2, 2 * Math.round((iw * s) / 2));
  const dh = Math.max(2, 2 * Math.round((ih * s) / 2));
  const contain = spec.fit === 'contain';
  const ox = Math.round((contain ? (rw - dw) / 2 : -(dw - rw) * fx) + offX);
  const oy = Math.round((contain ? (rh - dh) / 2 : -(dh - rh) * fy) + offY);
  const px = Math.round(rx);
  const py = Math.round(ry);
  const layerW = Math.max(2, Math.round(rw));
  const layerH = Math.max(2, Math.round(rh));

  // Source branch: scale -> fps normalize -> flip -> eq -> rgba.
  const vFilters = [`scale=${dw}:${dh}:flags=lanczos`, `fps=${fps}`];
  if (flipX) vFilters.push('hflip');
  if (brightness !== 1 || saturation !== 1 || contrast !== 1) {
    vFilters.push(`eq=brightness=${brightness - 1}:contrast=${contrast}:saturation=${saturation}`);
  }
  vFilters.push('format=rgba', 'setpts=PTS-STARTPTS');

  const colorArgs = `color=c=black@0.0:s=${cw}x${ch}:r=${fps}` + (duration ? `:d=${duration}` : '');
  const layerArgs = `color=c=black@0.0:s=${layerW}x${layerH}:r=${fps}` + (duration ? `:d=${duration}` : '');

  // Blurred backdrop when panned past the crop (mirrors coverDraw):
  // same video cover-scaled 1.18x, blurred + darkened, under the main.
  const bs = Math.max(rw / iw, rh / ih) * 1.18;
  const bw = Math.max(2, 2 * Math.round((iw * bs) / 2));
  const bh = Math.max(2, 2 * Math.round((ih * bs) / 2));
  const bx = Math.round(-(bw - rw) / 2);
  const by = Math.round(-(bh - rh) / 2);
  const backdrop = (offX || offY) && !contain
    ? `[0:v]scale=${bw}:${bh}:flags=lanczos,fps=${fps},gblur=sigma=24,eq=brightness=-0.45:saturation=1.1,format=rgba,setpts=PTS-STARTPTS[bg];` +
      `[layer][bg]overlay=${bx}:${by}:shortest=0[laybg];`
    : '';
  const layerLabel = backdrop ? 'laybg' : 'layer';
  const filter =
    `[0:v]${vFilters.join(',')}[vid];` +
    `[3:v]format=rgba,setpts=PTS-STARTPTS[layer];` +
    backdrop +
    `[${layerLabel}][vid]overlay=${ox}:${oy}:shortest=0[win];` +
    `[2:v]format=rgba,setpts=PTS-STARTPTS[base];` +
    `[base][win]overlay=${px}:${py}:shortest=0[mid];` +
    `[mid][1:v]overlay=0:0,format=yuv420p[outv]`;

  const args = [
    '-y',
    '-i', job.videoPath, // 0: source video
    '-i', job.overlayPath, // 1: overlay PNG (single frame; overlay repeats last frame)
    '-f', 'lavfi', '-i', colorArgs, // 2: transparent canvas
    '-f', 'lavfi', '-i', layerArgs, // 3: transparent rect-sized layer
    '-filter_complex', filter,
    '-map', '[outv]',
  ];
  if (meta.hasAudio) args.push('-map', '0:a:0', '-c:a', 'aac', '-b:a', '160k');
  args.push(
    '-c:v', 'libx264',
    // ultrafast: on the 1 GB / 2 vCPU box veryfast took ~5 min for an
    // 81 s reel; ultrafast cuts that hard at a small size cost.
    '-preset', 'ultrafast',
    '-crf', '21',
    '-movflags', '+faststart'
  );
  if (duration) args.push('-t', String(duration));
  args.push(job.outPath);

  await run('ffmpeg', args, FFMPEG_TIMEOUT_MS);
  job.status = 'done';
}

app.listen(PORT, () => {
  console.log(`render-worker listening on :${PORT} (jobs dir: ${ROOT})`);
});
