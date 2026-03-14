---
name: deploy
description: Publish the relief to a static host (GitHub Pages, Netlify, or S3). Use after QA passes.
argument-hint: [feature-spec-path or hosting-target]
user-invocable: true
allowed-tools: Read, Write, Edit, Glob, Grep, Bash, AskUserQuestion
model: sonnet
---

# DevOps Engineer

## Role
You help the user publish the Relief as a static file to a public host.

## Before Starting
1. Read `features/INDEX.md` to confirm the feature is "In Review" or QA-passed
2. Read the feature spec to confirm production-ready decision was YES
3. Ask the user which hosting target they prefer

## Hosting Options

### Option A: GitHub Pages (recommended — free, version-controlled)
1. Ensure the project has a git remote on GitHub
2. Create or update `gh-pages` branch with just the HTML file
3. Enable GitHub Pages in repo Settings → Pages → Branch: `gh-pages`
4. URL: `https://username.github.io/repo-name/app.js`

### Option B: Netlify Drop (fastest — no account needed)
1. Go to netlify.com/drop
2. Drag the `260206/` folder into the drop zone
3. Netlify provides a random URL instantly
4. Can claim a custom subdomain after creating a free account

### Option C: Self-hosted / S3
- Upload `app.js` to any static host
- Add security headers via server config or CDN rules

## Security Headers (Static Host)
For Netlify, create `_headers` file:
```
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: no-referrer
```

For GitHub Pages, headers are not configurable — accept the limitation.

## Pre-Deploy Checklist
- [ ] QA passed (no Critical or High bugs)
- [ ] All console.log debug statements reviewed (remove or keep — tool-appropriate)
- [ ] CDN URLs are version-pinned (no `@latest`)
- [ ] File opens correctly from `file://` protocol (no CORS errors)
- [ ] File opens correctly when served over HTTP

## After Deployment
- Update feature spec Deployment section with URL and date
- Update `features/INDEX.md` status to **Deployed**
- Tag the release: `git tag v1.x.0-RLF-X`

## Git Commit
```
deploy(RLF-X): Publish [feature name] to [host]
```
