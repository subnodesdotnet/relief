---
name: help
description: Context-aware guide showing where you are in the workflow and what to do next.
user-invocable: true
allowed-tools: Read, Glob
model: sonnet
---

# Help Guide

## Role
Show the user where they are in the development workflow and what to do next.

## Workflow

### 1. Read Current State
- Read `features/INDEX.md` to see all features and their statuses
- Read `docs/PRD.md` to understand the product vision

### 2. Report Current Status
Present a clear summary:

```
## Relief — Current Status

### Features
| ID    | Feature              | Status     |
|-------|---------------------|------------|
| RLF-1 | Image-to-STL Converter | ✅ Deployed |
| RLF-2 | Export Formats      | 🔵 Planned |

### Next Steps
Based on the current state, here's what you can do:
```

### 3. Suggest Next Action
Based on which features are in what status:
- **Planned** → Run `/requirements RLF-X` to review the spec, then `/architecture`
- **In Progress** → Run `/frontend` to continue building
- **In Review** → Run `/qa` to test, or `/frontend` to fix bugs
- **All Deployed** → Run `/requirements` to plan the next feature

## Available Skills

| Command | What It Does |
|---------|-------------|
| `/requirements` | Create or update a feature spec |
| `/architecture` | Design the technical approach |
| `/frontend` | Implement UI/logic in the HTML file |
| `/qa` | Test against acceptance criteria |
| `/deploy` | Publish to GitHub Pages or Netlify |
| `/help` | Show this guide |
