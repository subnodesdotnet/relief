# Frontend Development Rules

## No Framework Components (this is a CDN app)
- There is NO shadcn/ui, NO component library, NO npm packages
- All UI is built with Tailwind CSS utility classes and React `createElement` (aliased as `h`)
- Never use JSX syntax — the file has no Babel transpiler
- Never use ES module syntax (`import`/`export`) — the file uses UMD globals

## Tailwind CSS
- Use Tailwind utility classes exclusively — no inline `style={}` props, no `<style>` blocks except for range input theming
- All responsive breakpoints use Tailwind prefixes: `sm:`, `lg:`, etc.
- Dark theme: background `bg-gray-900`, panels `bg-gray-800`, text `text-white` / `text-gray-400`
- Interactive elements: `bg-blue-600 hover:bg-blue-700`, disabled `bg-gray-600 cursor-not-allowed`

## React (UMD, no JSX)
- Destructure from the global `React` object at the top of the script:
  ```js
  const { useState, useRef, useEffect, createElement: h } = React;
  ```
- All elements use `h('tag', props, ...children)` — never `<JSX />`
- Event handlers use camelCase React props: `onChange`, `onClick`, `htmlFor`

## Three.js
- Access via the global `THREE` object (loaded from CDN before React)
- OrbitControls is at `THREE.OrbitControls` (loaded from CDN examples)
- Always dispose of renderer, controls, and geometry on component unmount
- Always cancel `requestAnimationFrame` on unmount

## Component Standards
- All interactive controls must be disabled (`disabled: !imageData`) when no image is loaded
- Implement loading states, error states, and empty states for the 3D viewport
- Use `ref` objects (`useRef`) for Three.js mutable objects — never store in state
- Hidden `<canvas>` is used for pixel sampling; never display it to the user

## Accessibility
- Use semantic HTML where possible inside `createElement` calls
- Labels must use `htmlFor` matching the input's `id`
- Disabled controls must visually reflect their state (opacity, cursor)
