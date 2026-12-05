#!/usr/bin/env bash
# Compile the pure modules for the node tests.
#
# tsc emits the source's own specifiers ("./depth"), but node's ESM loader
# needs a real filename. Rewrite the relative imports to add .js.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
rm -rf dist-test
npx tsc src/relief/heightmap.ts src/relief/depth.ts src/relief/photometric.ts \
  --ignoreConfig --outDir dist-test --module esnext --target es2022 \
  --moduleResolution bundler --skipLibCheck --lib es2022,dom
# macOS sed needs the empty -i argument.
sed -i '' -E 's|(from "\./[A-Za-z0-9_-]+)"|\1.js"|g' dist-test/*.js
echo '{"type":"module"}' > dist-test/package.json
