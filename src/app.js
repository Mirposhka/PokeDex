import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from './config/index.js';
import routes from './routes/index.js';

// ES Modules don't have __dirname by default
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Create Express app
const app = express();
const { port: PORT, nodeEnv } = config;

// Don't advertise the framework
app.disable('x-powered-by');

// ============================================
// MIDDLEWARE
// ============================================

// Serve static files (CSS, JS, SVG) with browser caching; keep sw.js fresh
app.use(
  express.static(join(__dirname, '../public'), {
    maxAge: '1d',
    etag: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  })
);

// ============================================
// VIEW ENGINE
// ============================================

// Use EJS as the template engine
app.set('view engine', 'ejs');

// Set the views directory
app.set('views', join(__dirname, 'views'));

// ============================================
// ROUTES
// ============================================

// Mount all routes
app.use('/', routes);

// ============================================
// ERROR HANDLERS
// ============================================

// 404 - Not Found
app.use((req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, error: 'API endpoint not found' });
  }
  res.status(404).render('error', {
    pageTitle: 'Page not found',
    message: 'Page not found',
    error: 'The page you are looking for does not exist.'
  });
});

// 500 - Server Error
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  if (res.headersSent) {
    return next(err);
  }
  const message = 'Something went wrong. Please try again later.';
  if (req.path.startsWith('/api')) {
    return res.status(500).json({ success: false, error: message });
  }
  res.status(500).render('error', {
    pageTitle: 'Error',
    message: 'Something went wrong',
    error: message
  });
});

// ============================================
// START SERVER
// ============================================

// Only start the server if not in test mode
if (nodeEnv !== 'test') {
  app.listen(PORT, () => {
    console.log(`Pokedex server running at http://localhost:${PORT}`);
  });
}

// Export for testing
export default app;
