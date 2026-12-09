# Carousel Studio — render worker

Server-side video-slide renderer for Carousel Studio. The Studio's browser
export (MediaRecorder) is too slow on a phone, so video slides are rendered
here with ffmpeg instead.

## What it does

`POST /jobs` accepts a multipart upload:

- `spec` — JSON string:
  ```json
  {
    "canvas": { "w": 1080, "h": 1350 },
    "rect":   { "x": 0, "y": 0, "w": 1080, "h": 1350 },
    "zoom": 1, "fx": 0.5, "fy": 0.5,
    "brightness": 1, "saturation": 1, "contrast": 1, "flipX": false
  }
  ```
- `video` — the source video file
- `overlay` — a transparent PNG of the slide's static art (headline,
  gradients, frame) at canvas size, with the media window knocked out

The worker cover-fits the source video into `rect` on a transparent canvas
(the same coverDraw math the Studio canvas uses: `s = max(rw/iw, rh/ih) *
zoom`, centered by `fx`/`fy`), applies optional flip and
brightness/contrast/saturation, lays the overlay PNG on top, keeps the
source audio, and encodes an MP4 (libx264, yuv420p, crf 20, preset
veryfast, +faststart, source fps capped at 60, AAC 160k audio).

Jobs run **strictly one at a time** from an in-memory FIFO queue — the host
has ~1 GB RAM. A job's files are deleted after a successful download, and
anything older than 1 hour is swept automatically. ffmpeg is killed if a
job runs longer than 10 minutes. Uploads are capped at 500 MB.

## API

All `/jobs*` routes require the header `x-worker-token: <WORKER_TOKEN>`
(401 otherwise).

| Route | Result |
| --- | --- |
| `POST /jobs` | `202 { "id": "..." }` |
| `GET /jobs/:id` | `{ "status": "queued" \| "working" \| "done" \| "error", "error"?: "..." }` |
| `GET /jobs/:id/file` | streams the finished MP4 as a download; files are deleted after a successful download |
| `GET /health` | `{ "ok": true }` (no token needed) |

## Env vars

| Var | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | listen port |
| `WORKER_TOKEN` | — | shared secret the Studio sends as `x-worker-token` |

Job working files live under `os.tmpdir()/render-jobs/<job-id>/`.

## Run locally

```sh
npm install
WORKER_TOKEN=secret PORT=8080 npm start
```

Requires `ffmpeg` and `ffprobe` on the PATH.

## Deploy (Coolify)

- Create a new application from this repo, base directory `worker/`,
  build pack **Dockerfile** (this folder ships one: node:20 + ffmpeg).
- Set env vars: `WORKER_TOKEN` (long random string), `PORT=8080`.
- Expose port **8080** and point the domain/proxy at it.
- One instance only — the queue and job state are in-memory.
