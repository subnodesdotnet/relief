# RLF-15 — Desktop app (Mac, Windows, Linux)

**Status:** In Review
**Created:** 2026-12-05

## What
Relief as an installable desktop app that works with no internet. Recipe from
BlowUp (BLOWUP-9); see `03_Management/desktop-apps-2026-12-05.md`.

## How
- Tauri 2 wraps the static export (`app/out/`). No app code changed.
- `npm run tauri build` (in `app/`) builds it here → `app/src-tauri/target/release/bundle/`.
- Window built in `app/src-tauri/src/lib.rs` with a download handler, so the STL
  lands in ~/Downloads.
- `.github/workflows/desktop.yml`: tag `desktop-v*` → one draft release with
  Mac (Apple Silicon + Intel), Windows and Linux installers.

Done alongside: `Relief/` became the git repo (it was unversioned). It continues
the history of `subnodesdotnet/relief`, whose tip was the 2026-02 archive build
(still in history, and on disk in `260206/`).

## Acceptance
- [x] Mac app builds and opens (9.1 MB app, 3.8 MB dmg); `npm test` passes
- [x] Load an image, see the relief (owner tested 2026-12-05)
- [x] STL download lands in ~/Downloads (owner tested 2026-12-05)
- [x] Works with Wi-Fi off (owner tested 2026-12-05)
- [x] Windows + Linux installers build in GitHub Actions (desktop-v1.0.0, one draft, 7 files)

## Known limits
- Not code-signed. Default Tauri icon.
