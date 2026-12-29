# 1) Build
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN test -f src/config.js || (echo "Falta src/config.js (copia src/config.ejemplo.js)" && exit 1)
RUN npm run build

# 2) Ejecución
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DIST=/app/dist LOG_DIR=/app/logs
COPY --from=build /app/dist ./dist
COPY server ./server
RUN mkdir -p /app/logs && chown -R node:node /app
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/salud || exit 1
CMD ["node", "server/server.mjs"]
