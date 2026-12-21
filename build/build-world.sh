#!/usr/bin/env bash
# يبني public/world.js من build/world-src.js (يحتاج: npm i esbuild three@0.188.0)
set -e
npx esbuild build/world-src.js --bundle --format=esm --minify --target=es2020 --legal-comments=none \
  --banner:js="/* Mystery World — مدينة البلدة الغامضة. يحتوي Three.js r188 (MIT License, Copyright (c) 2010-2026 three.js authors) https://github.com/mrdoob/three.js/blob/dev/LICENSE */" \
  --outfile=public/world.js
