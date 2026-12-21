# ---- المرحلة ١: بناء محرك تحويل الكلام لنص (whisper.cpp، مجاني ومفتوح المصدر) ----
# ينبني مرة وحدة، والتحديثات اللي بعدها تستخدم النسخة الجاهزة (Docker يحفظها)
FROM debian:bookworm-slim AS whisper
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake git ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# لو البناء فشل لأي سبب، تحديث الموقع يكمل عادي (والمحرك بس ما يكون موجود)
RUN mkdir -p /out && ( git clone --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp /w \
 && cd /w && cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=ON -DGGML_OPENMP=OFF \
      -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DWHISPER_SDL2=OFF \
 && cmake --build build -j2 --target whisper-cli \
 && cp build/bin/whisper-cli /out/whisper-cli && strip /out/whisper-cli && /out/whisper-cli --help > /dev/null \
 ) || (echo "⚠️ whisper.cpp ما انبنى" && rm -f /out/whisper-cli)

# ---- المرحلة ٢: الموقع ----
FROM node:22-bookworm-slim
ENV NODE_ENV=production PIP_BREAK_SYSTEM_PACKAGES=1 PIP_NO_CACHE_DIR=1
# ffmpeg و yt-dlp لحفظ بثوث كيك
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates \
 && pip3 install "yt-dlp[default,curl-cffi]" \
 && apt-get clean && rm -rf /var/lib/apt/lists/*
COPY --from=whisper /out/ /usr/local/bin/
WORKDIR /app
COPY *.js ./
COPY media ./media
COPY public ./public
COPY admin ./admin
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 3100
HEALTHCHECK --interval=60s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3100/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
