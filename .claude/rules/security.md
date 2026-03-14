# Security Rules

## Client-Side Only
- This app has NO backend — there are no secrets, API keys, or credentials to manage
- All file processing happens in the user's browser via FileReader and Canvas APIs
- No data is ever sent to a server

## Input Handling
- Image files are read via `FileReader.readAsDataURL()` — the browser sandboxes this safely
- Pixel data is accessed via `canvas.getContext('2d').getImageData()` — no eval or innerHTML
- Physical dimension inputs (`physicalWidth`, `physicalDepth`) must be parsed with `parseFloat()` and fallback to a safe default (e.g., `|| 100`) to avoid NaN propagating into geometry

## STL Export
- Binary STL buffer size is computed from triangle count before allocation — no dynamic growth
- The Blob download link is created and immediately revoked after click via `URL.revokeObjectURL()`

## CDN Dependencies
- Only use well-known, version-pinned CDN URLs (jsdelivr, unpkg)
- Do not load scripts from unknown or user-supplied URLs
- All CDN tags should use specific version numbers (e.g., `three@0.128.0`), not `latest`

## Deployment
- When hosted on a static server, add these response headers:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: no-referrer`
- GitHub Pages and Netlify support custom headers via `_headers` file
