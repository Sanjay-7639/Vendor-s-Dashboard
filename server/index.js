const express   = require('express');
const cors      = require('cors');
const helmet    = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv    = require('dotenv');
dotenv.config();

const app    = express();
const prisma = require('./utils/prisma');

// ── Trust proxy (real client IP behind reverse proxy) ──────────────────────
app.set('trust proxy', 1);

// ── Security Headers (Helmet) ──────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'"],
      styleSrc:   ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc:    ["'self'", "https://fonts.gstatic.com"],
      imgSrc:     ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'", "http://localhost:5000", "https://*.supabase.co"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// ── CORS Allowlist Configuration ──────────────────────────────────────────
// ── CORS Allowlist Configuration ──────────────────────────────────────────
app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-requested-with'],
}));

app.use(express.json({ limit: '2mb' }));

// ── Rate Limiting for Sensitive Endpoints ─────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 login attempts per window
  message: { message: 'Too many authentication attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const sensitiveLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 200,
  message: { message: 'Request limit exceeded for sensitive operations. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/auth/login', authLimiter);
app.use('/api/sync', sensitiveLimiter);
app.use('/api/bank', sensitiveLimiter);

// ── Routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',     require('./routes/auth'));
app.use('/api/vendors',  require('./routes/vendors'));
app.use('/api/records',  require('./routes/records'));
app.use('/api/routes',   require('./routes/routes'));
app.use('/api/bank',     require('./routes/bank'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/sync',     require('./routes/sync'));
app.use('/api/mcu',      require('./routes/mcu'));
app.use('/api/reports',     require('./routes/reports'));
app.use('/api/audit',       require('./routes/audit'));
app.use('/api/cattle-feed', require('./routes/cattleFeed'));

// ── Serve React Frontend SPA static assets if built ─────────────────────
const path = require('path');
const fs = require('fs');
const clientDistPath = path.join(__dirname, '../client/dist');

if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    }
    next();
  });
} else {
  app.get('/', (req, res) => {
    res.json({ status: 'ok', message: "Vendor's Dairy API Running", timestamp: new Date().toISOString() });
  });
}

// ── Secure Global Error Handler (Hides internal stack traces in production) ──
app.use((err, req, res, next) => {
  console.error('[Server Error]', err.stack || err.message);
  res.status(err.status || 500).json({
    message: process.env.NODE_ENV === 'production'
      ? 'Unable to process request. Please try again.'
      : err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// ── Start Automatic Everest DPU Background Scheduler ──────────────────────
const { startScheduler } = require('./services/mcuScheduler');

// ── Start ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🥛 Vendor's Dairy API running on port ${PORT}`);
  console.log(`   Environment : ${process.env.NODE_ENV || 'development'}`);
  console.log(`   Health      : http://localhost:${PORT}/\n`);
  startScheduler();
});

module.exports = { app, prisma };

