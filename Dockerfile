# The scan service. It needs Chromium, so it runs on a container host rather than static hosting.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PLAYWRIGHT_BROWSERS_PATH=/browsers
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && node node_modules/playwright-core/cli.js install --with-deps chromium-headless-shell
COPY server ./server
COPY src/colorEngine.ts ./src/colorEngine.ts
USER node
EXPOSE 8787
CMD ["node", "server/index.ts"]
