FROM node:22-alpine AS build
WORKDIR /app
ARG IDEPLOY_BASE_PATH=/
ENV IDEPLOY_BASE_PATH=${IDEPLOY_BASE_PATH}
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 IDEPLOY_BASE_PATH=/
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/server/schema.sql ./server/schema.sql
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -qO- "http://127.0.0.1:3000${IDEPLOY_BASE_PATH}api/health" || exit 1
CMD ["node", "dist-server/index.js"]
