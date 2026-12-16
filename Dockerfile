FROM node:22-bookworm-slim
ENV NODE_ENV=production PIP_BREAK_SYSTEM_PACKAGES=1 PIP_NO_CACHE_DIR=1
# ffmpeg و yt-dlp لحفظ بثوث كيك
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates \
 && pip3 install "yt-dlp[default,curl-cffi]" \
 && apt-get clean && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server.js portal.js kick.js push.js clips.js kclips.js stats.js detective.js blackfiles.js newsvid.js sectors.js ./
COPY media ./media
COPY public ./public
COPY admin ./admin
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 3100
HEALTHCHECK --interval=60s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3100/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
