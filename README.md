# Carousel Studio

Private carousel template tool for @thealgorithm.ai — a Canva replacement built to the
techskills carousel spec (1080×1350 slides, 6 templates, canvas renderer, full per-slide
style controls). Light CRM theme (Vouchso colours).

## Run

```bash
npm install
npm run build
npm start            # production, port 3000
```

Login password: `STUDIO_PASSWORD` env var (default `algo2026` for local use).
Projects are stored in `data/projects.json` via the built-in API routes.

Pages: `/` dashboard · `/templates` · `/editor` · `/library` · `/login`
