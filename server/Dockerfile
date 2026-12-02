# 构建上下文为仓库根目录（见 docker-compose.yml 的 context: ..），
# 这样服务端才能引用仓库共享的 src/shared 模块。
# 构建阶段在 /app/server 下执行，与本地 `npm --prefix server run build` 路径一致，
# 保证源码里的相对导入（../../../src/shared）正确解析。运行阶段仍在 /app。

FROM node:22-bookworm-slim AS deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json* ./
RUN npm config set registry https://registry.npmmirror.com \
  && (sed -i 's|deb.debian.org|mirrors.tencentyun.com|g' /etc/apt/sources.list.d/debian.sources 2>/dev/null || true) \
  && apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && npm install --omit=dev \
  && apt-get purge -y python3 make g++ \
  && apt-get autoremove -y \
  && rm -rf /var/lib/apt/lists/*

FROM node:22-bookworm-slim AS build
WORKDIR /app/server
COPY server/package.json server/package-lock.json* server/tsconfig.json ./
RUN npm config set registry https://registry.npmmirror.com \
  && npm install --ignore-scripts
COPY server/src ./src
COPY src/shared /app/src/shared
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/server/node_modules ./node_modules
COPY --from=build /app/server/dist ./dist
COPY server/admin-ui ./admin-ui
COPY server/package.json ./
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 8787
CMD ["node", "dist/server/src/index.js"]
