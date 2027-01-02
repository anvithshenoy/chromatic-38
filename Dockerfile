# The scan service. It needs Chromium, so it runs on a container host rather than static hosting.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PLAYWRIGHT_BROWSERS_PATH=/browsers
COPY package.json package-lock.json ./
# tini clears up after the browser processes, which node would not do as the first process.
RUN apt-get update && apt-get install -y --no-install-recommends tini && npm ci --omit=dev && node node_modules/playwright-core/cli.js install --with-deps chromium-headless-shell && rm -rf /var/lib/apt/lists/* /root/.npm
COPY server ./server
COPY src/colorEngine.ts src/audit.ts src/fix.ts ./src/
USER node
EXPOSE 8787
ENTRYPOINT ["tini", "--"]
CMD ["node", "server/index.ts"]
