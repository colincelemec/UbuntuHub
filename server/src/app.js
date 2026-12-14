// ============================================
// Configuration Express App
// ============================================

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
require('dotenv').config();

// Import routes
const authRoutes = require('./routes/auth');
const businessRoutes = require('./routes/businesses');
const reviewRoutes = require('./routes/reviews');
const userRoutes = require('./routes/users');
const adminRoutes = require('./routes/admin');
const metaRoutes = require('./routes/meta');
const uploadRoutes = require('./routes/uploads');
const sitemapController = require('./controllers/sitemapController');

// Import middlewares
const errorHandler = require('./middleware/errorHandler');
const { limiter } = require('./middleware/rateLimiter');

// Initialiser Express
const app = express();

// ============================================
// MIDDLEWARES GLOBAUX
// ============================================

// Behind a proxy (Railway, Render, Heroku, Nginx…) the visitor's real
// IP sits in X-Forwarded-For. Without this, express-rate-limit sees
// the proxy IP and throttles everyone together (or throws).
app.set('trust proxy', 1);

// Query strings: flat values only. The default parser turns
// "?city[$ne]=x" into an object, which then reaches Prisma and crashes the
// request (500). With the simple parser and the normaliser below, every
// query parameter is a plain string (first value kept when repeated).
app.set('query parser', 'simple');
app.use((req, res, next) => {
  for (const [key, value] of Object.entries(req.query)) {
    if (Array.isArray(value)) req.query[key] = String(value[0]);
    else if (value !== null && typeof value === 'object') delete req.query[key];
  }
  next();
});

// Security headers via Helmet
app.use(helmet());

// ── CORS ──
// Several origins are possible: domain with and without www, Vercel previews…
// CLIENT_URL accepts a comma-separated list.
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:3000')
  .split(',')
  .map(o => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(cors((req, callback) => {
  const options = {
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization']
  };
  const origin = req.header('Origin');
  // No origin = server-to-server call, curl, mobile app: allowed
  if (!origin) return callback(null, { ...options, origin: true });
  const clean = origin.replace(/\/$/, '');
  // Same origin as the API itself (its own pages): not a cross-site request
  const self = `${req.protocol}://${req.get('host')}`;
  if (allowedOrigins.includes(clean) || clean === self) {
    return callback(null, { ...options, origin: true });
  }
  // Vercel preview deployments of the same project
  if (/^https:\/\/[\w-]+\.vercel\.app$/.test(clean) && process.env.ALLOW_VERCEL_PREVIEWS === 'true') {
    return callback(null, { ...options, origin: true });
  }
  // Refused before reaching any route: answered with 403, not 500
  const err = new Error(`Origine non autorizzata: ${origin}`);
  err.statusCode = 403;
  return callback(err);
}));

// Response compression
app.use(compression());

// Parser JSON et URL-encoded
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cookie parser
app.use(cookieParser());

// Logger HTTP (uniquement en dev)
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Rate limiting global
app.use('/api/', limiter);

// ============================================
// HEALTH CHECK
// ============================================

// XML sitemap for search engines
app.get('/sitemap.xml', sitemapController.getSitemap);

app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'UbuntuHub API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV
  });
});

// ============================================
// API ROUTES
// ============================================

app.use('/api/auth', authRoutes);
app.use('/api/businesses', businessRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/meta', metaRoutes);
app.use('/api/uploads', uploadRoutes);

// ============================================
// ROUTE 404
// ============================================

app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Percorso non trovato',
    path: req.originalUrl
  });
});

// ============================================
// ERROR HANDLER GLOBAL
// ============================================

app.use(errorHandler);

module.exports = app;
