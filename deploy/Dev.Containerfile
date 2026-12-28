FROM docker.io/library/node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
USER node
EXPOSE 5184
CMD ["node", "node_modules/vite/bin/vite.js", "--host", "0.0.0.0", "--port", "5184", "--strictPort", "--configLoader", "runner"]
