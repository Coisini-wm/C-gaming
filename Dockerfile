# 生产镜像：node + 静态前端，单进程即可对外服务（HTTP + WebSocket 同端口）
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4173

# 只装运行期依赖（不拉 socket.io-client 这类 devDependency）
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY server ./server
COPY web ./web

EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:${PORT}/healthz || exit 1

CMD ["node", "server/index.js"]
