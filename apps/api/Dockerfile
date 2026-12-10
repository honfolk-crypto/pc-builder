# Build context is the repository root:  docker build -f apps/api/Dockerfile .
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
# Only the API and the shared package are installed (tsx runs the TypeScript directly).
RUN npm ci --workspace @pcbuilder/api --workspace @pcbuilder/shared --include-workspace-root

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api

USER node
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["npm", "run", "start"]
