const { register, monitoringMiddleware } = require('./src/monitoring');


const express = require('express');
const path = require('node:path');
const { initializeDatabase } = require('./config/database');
const booksRouter = require('./routes/books');
const borrowersRouter = require('./routes/borrowers');
const borrowingsRouter = require('./routes/borrowings');
const dashboardRouter = require('./routes/dashboard');
const authRouter = require('./routes/auth');

function createApp(options = {}) {
  const db = options.db || initializeDatabase(options.databasePath);
  const app = express();
  const auth = authRouter(db, options);
  app.disable('x-powered-by');
  app.use(monitoringMiddleware);

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
}); 
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/auth', auth.router);
  if (options.authEnabled !== false) app.use('/api', auth.requireAuth);
  app.use('/api/books', booksRouter(db));
  app.use('/api/borrowers', borrowersRouter(db));
  app.use('/api/borrowings', borrowingsRouter(db));
  app.use('/api/dashboard', dashboardRouter(db));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.locals.db = db;
  return app;
}

module.exports = { createApp };
