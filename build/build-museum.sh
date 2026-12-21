#!/usr/bin/env bash
# يبني public/museum.js من build/museum-src.js (يحتاج: npm i esbuild three@0.188.0)
set -e
npx esbuild build/museum-src.js --bundle --format=esm --minify --target=es2020 --legal-comments=none \
  --banner:js="/* متحف البلدة الغامضة. يحتوي Three.js r188 (MIT License, Copyright (c) 2010-2026 three.js authors) https://github.com/mrdoob/three.js/blob/dev/LICENSE */" \
  --outfile=public/museum.js
