# RLF-7: TIFF image input

## Status: In Review
**Created:** 2026-09-20

## Dependencies
- RLF-1 (Image-to-STL Converter)

## Context
Scanners, cameras and CAD tools often hand out TIFF. Only Safari decodes TIFF
in an `<img>` tag, so Chrome and Firefox showed a broken image.

## User Stories
- As a maker with scanned artwork, I want to upload a `.tif` so that I do not have to convert it first.

## Acceptance Criteria
- [x] The file picker accepts `.tif` and `.tiff` alongside PNG, JPEG and WebP
- [x] A TIFF is detected by MIME type **or** by file extension, because Finder often reports an empty type
- [x] A multi-page TIFF uses its first page
- [x] While decoding, the drop zone says "Reading image…"
- [x] A TIFF that cannot be decoded shows a specific message, not a generic failure
- [x] Verified against a real macOS-generated TIFF (`npm run test:tiff`)

## Technical Notes
`src/relief/decodeImage.ts` decodes TIFF with `utif`, paints it to a canvas and
re-encodes it as a PNG blob. Everything downstream keeps working with a plain
object URL, so the geometry code needed no change.

`utif` is imported dynamically, so its ~40 KB stays out of the first paint.

## Out of Scope
- 16-bit-per-channel height precision (the canvas path is 8-bit)
- Layered or exotic compressed TIFFs
