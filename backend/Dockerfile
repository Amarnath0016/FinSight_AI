# Multi-stage production Dockerfile for FinSight AI Backend Service
FROM node:20-alpine AS base

WORKDIR /app

# Install security updates
RUN apk update && apk upgrade && rm -rf /var/cache/apk/*

# Copy package files
COPY package*.json ./

# Install production dependencies only
RUN npm ci --omit=dev

# Copy application source
COPY src/ ./src/
COPY docs/ ./docs/

# Create non-root user and set permissions
USER node

EXPOSE 5001

ENV NODE_ENV=production
ENV PORT=5001

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5001/api/health || exit 1

CMD ["node", "src/server.js"]
