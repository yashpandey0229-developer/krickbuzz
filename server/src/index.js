const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const config = require('./config');
const { initDb } = require('./db');
const { attachWebSocketServer, getClientCount, closeWebSocketServer } = require('./wsHub');
const { startSimulator, stopSimulator } = require('./simulator');
const authRoutes = require('./routes/auth');
const matchRoutes = require('./routes/matches');

function createApp() {
  initDb();

  const app = express();
  app.use(
    cors({
      origin: config.corsOrigins === '*' ? true : config.corsOrigins.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Required health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Extra lightweight metrics endpoint for debugging / demo
  app.get('/api/status', (_req, res) => {
    res.json({
      status: 'ok',
      connectedClients: getClientCount(),
      aiProvider: config.geminiApiKey ? 'gemini' : 'grounded-fallback',
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/matches', matchRoutes);

  // Serve built React frontend in production (single deployable service)
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Fallback error handler
  app.use((err, _req, res, _next) => {
    console.error('[server error]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

function startServer(port = config.port) {
  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketServer(server);

  server.listen(port, () => {
    console.log(`[krikbuzz-live] Server listening on http://localhost:${port}`);
    startSimulator();
  });

  const shutdown = () => {
    stopSimulator();
    closeWebSocketServer();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer };
