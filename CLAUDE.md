# Relief

> A browser-based tool that converts any image into a 3D-printable STL heightmap, with live Three.js preview and configurable output parameters.

## Tech Stack

- **Runtime:** Browser-only — no build step, no server
- **UI:** React 18 (CDN UMD), vanilla `createElement` (no JSX/Babel)
- **Styling:** Tailwind CSS (CDN)
- **3D Engine:** Three.js r128 (CDN) + OrbitControls
- **Export:** Binary STL via DataView / Blob

## Project Structure

```
260206/
  dist/
    index.html    HTML shell — CDN script tags, <div id="root">
    style.css     Range input theming (Tailwind handles the rest)
    app.js        All React + Three.js application logic
  docs/
    PRD.md                         Product Requirements Document
  features/
    INDEX.md                       Feature status tracking
    README.md                      Spec format guide
    RLF-1-image-to-stl-converter.md
  .claude/
    rules/                         Auto-applied coding standards
    skills/                        Invocable workflow commands
    agents/                        Sub-agent configs
    settings.json
```

## Development Workflow

1. `/requirements` — Create or update feature specs
2. `/architecture` — Design technical approach (no code)
3. `/frontend` — Implement UI/logic in the HTML file
4. `/qa` — Test against acceptance criteria
5. `/deploy` — Publish (GitHub Pages, Netlify, or static host)

## Feature Tracking

All features tracked in `features/INDEX.md`. Feature IDs use the prefix `RLF-`.

## Key Conventions

- **Three files:** `index.html` (shell), `style.css` (range input styles), `app.js` (all React + Three.js logic)
- **CDN-only deps:** Never add npm packages; add CDN `<script>` tags to `index.html`
- **React without JSX:** Use `createElement` (aliased as `h`) everywhere
- **No backend:** This is a 100% client-side tool — no auth, no server, no database
- **Feature IDs:** RLF-1, RLF-2, etc. (sequential)
- **Commits:** `feat(RLF-X): description`, `fix(RLF-X): description`
- **Copyright:** © 2026 New Media Studio

## Build & Test Commands

```bash
# No build step. Open directly in browser:
open dist/index.html

# Or serve locally to avoid CORS on file:// protocol:
python3 -m http.server 8080
```

## Product Context

@docs/PRD.md

## Feature Overview

@features/INDEX.md
