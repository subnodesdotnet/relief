# Feature Specifications

This folder contains detailed feature specs created by the Requirements Engineer.

## Naming Convention
`RLF-X-feature-name.md`

Examples:
- `RLF-1-image-to-stl-converter.md`
- `RLF-2-additional-export-formats.md`
- `RLF-3-preset-profiles.md`

## Spec Format

### 1. User Stories
```markdown
As a [user type], I want to [action] so that [goal].
```

### 2. Acceptance Criteria
Concrete, testable criteria:
```markdown
- [ ] User can upload PNG, JPG, or WebP images
- [ ] 3D preview updates within 3 seconds of upload
- [ ] STL file downloads automatically on button click
```

### 3. Edge Cases
What happens in unexpected situations:
```markdown
- What happens if the image is very large (>10MB)?
- What happens if the user clicks Export before uploading?
- What happens in a browser that doesn't support WebGL?
```

### 4. Tech Design (from Solution Architect)
Added by `/architecture`:
```markdown
## Tech Design
Component layout, data flow decisions, CDN dependencies to add.
```

### 5. QA Test Results (from QA Engineer)
Added by `/qa`:
```markdown
## QA Test Results
- [x] AC-1: Image upload works — PASS
- [ ] AC-2: ❌ BUG: Large images cause tab crash
```

### 6. Deployment (from DevOps)
Added by `/deploy`:
```markdown
## Deployment
**Status:** ✅ Deployed
**URL:** https://...
```

## Workflow

1. **Requirements Engineer** creates feature spec
2. **User** reviews and approves
3. **Solution Architect** adds Tech Design section
4. **User** approves design
5. **Frontend Developer** implements (tracked via git commits)
6. **QA Engineer** tests and adds QA Results section
7. **DevOps** deploys and adds Deployment section

## Status Tracking

```markdown
## Status: 🔵 Planned | 🟡 In Progress | 🔵 In Review | ✅ Deployed
```

All status changes are also reflected in `features/INDEX.md`.
