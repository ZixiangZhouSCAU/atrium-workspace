FROM node:22-alpine AS build
WORKDIR /app
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
COPY package*.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production ATRIUM_CLOUD_MODE=1 GRADOS_DATA=/app/data PORT=3001 HOST=0.0.0.0
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server/index.cjs ./dist-server/index.cjs
RUN mkdir data && chown node:node data
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(async r=>{if(!r.ok||(await r.json()).mode!=='cloud')process.exit(1)})"]
CMD ["node","dist-server/index.cjs"]
