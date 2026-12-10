FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY server.js portal.js ./
COPY public ./public
COPY admin ./admin
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 3100
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:3100/healthz || exit 1
CMD ["node", "server.js"]
