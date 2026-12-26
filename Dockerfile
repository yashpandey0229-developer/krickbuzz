# Single-stage multi-workspace build for Render / Railway / Fly.io
FROM node:22-slim

WORKDIR /app

# Install backend dependencies
COPY server/package*.json ./server/
RUN npm --prefix server install --omit=dev

# Install and build React frontend
COPY client/package*.json ./client/
RUN npm --prefix client install
COPY client ./client
RUN npm --prefix client run build

# Copy backend source
COPY server/src ./server/src

# Create persistent SQLite directory
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/data/krikbuzz.db
ENV SIMULATOR_ENABLED=true

EXPOSE 3001

CMD ["node", "server/src/index.js"]
