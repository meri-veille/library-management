
# Build stage
FROM node:22-bookworm-slim AS build

WORKDIR /app

# Install tools required for native SQLite dependency
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./

RUN npm ci --omit=dev

COPY . .

# Production stage
FROM node:22-bookworm-slim

WORKDIR /app

COPY --from=build /app /app

# Persistent database directory
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/library.db

EXPOSE 3000

CMD ["npm", "start"]
