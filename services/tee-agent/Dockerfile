# services/tee-agent/Dockerfile
#
# Lumina TEE Agent — Marlin Oyster compatible
#
# Build: docker build -t lumina-tee-agent .
# Run:   docker run -p 3002:3002 --env-file ../../.env lumina-tee-agent

FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package.json tsconfig.json ./

# Install deps
RUN npm install

# Copy source
COPY src/ ./src/

# Build TypeScript
RUN npm run build

# ─── Production image ─────────────────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV IS_TEE=true

# Copy built files
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

# Expose agent port
EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:3002/health || exit 1

# Start the agent
CMD ["node", "dist/index.js"]
