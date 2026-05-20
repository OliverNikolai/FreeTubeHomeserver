# Stage 1: build the SPA
FROM node:20-alpine AS builder

WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Install dependencies
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Copy source and build
COPY . .
RUN pnpm run build:homeserver

# Stage 2: runtime image
FROM node:20-alpine AS runner

WORKDIR /app

# Install pnpm for production install
RUN corepack enable && corepack prepare pnpm@latest --activate

# Production dependencies only
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

# Built SPA
COPY --from=builder /app/dist/web ./dist/web

# Server source (CommonJS — no build step needed)
COPY src/server ./src/server

EXPOSE 7278

ENV NODE_ENV=production \
    PORT=7278 \
    DATA_DIR=/app/data

CMD ["node", "src/server/index.js"]
