# One container that runs the whole site (web app + API) for the private preview on Render.
# Build context is the repository root:  docker build -f deploy/preview.Dockerfile .
FROM node:22-slim AS web
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @pcbuilder/web --workspace @pcbuilder/shared --include-workspace-root
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w @pcbuilder/web

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN npm ci --workspace @pcbuilder/api --workspace @pcbuilder/shared --include-workspace-root
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY --from=web /app/apps/web/dist /app/web-dist

# In-memory database by default: the catalogue is loaded on every start and anything saved
# (accounts, builds, added cases) is lost when the server restarts. Set DATABASE_URL to keep data.
ENV DATABASE_URL=memory \
    WEB_DIST=/app/web-dist \
    COOKIE_SECURE=true
USER node
WORKDIR /app/apps/api
EXPOSE 10000
CMD ["npm", "run", "start"]
