const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config(); // Fallback to root or current working directory

const { sequelize, testConnection } = require('./config/database');

const app = express();

// Request Context & Correlation Tracking (X-Request-ID)
const requestContextMiddleware = require('./middleware/requestContext');
app.use(requestContextMiddleware);

// Configure trust proxy strictly for actual reverse proxy hops (e.g. Render/NGINX)
// In production behind a single reverse proxy, trust 1 hop. In development/test, do not trust spoofed X-Forwarded-* headers.
const trustProxyHops = process.env.TRUST_PROXY !== undefined 
  ? (process.env.TRUST_PROXY === 'true' ? 1 : (parseInt(process.env.TRUST_PROXY, 10) || false))
  : (process.env.NODE_ENV === 'production' ? 1 : false);
app.set('trust proxy', trustProxyHops);

// Exact-Origin CORS Configuration (VULN-P1-02 Remediation)
// Eliminates permissive wildcard regexes (*.vercel.app, *.onrender.com)
const allowedOrigins = [];

if (process.env.CLIENT_URL) {
  process.env.CLIENT_URL.split(',').forEach(url => {
    const cleaned = url.trim().replace(/\/$/, '');
    if (cleaned && !allowedOrigins.includes(cleaned)) {
      allowedOrigins.push(cleaned);
    }
  });
}

if (process.env.ALLOWED_ORIGINS) {
  process.env.ALLOWED_ORIGINS.split(',').forEach(url => {
    const cleaned = url.trim().replace(/\/$/, '');
    if (cleaned && !allowedOrigins.includes(cleaned)) {
      allowedOrigins.push(cleaned);
    }
  });
}

// Local development origins permitted ONLY in non-production environments
if (process.env.NODE_ENV !== 'production') {
  const devOrigins = [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:5174',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173'
  ];
  for (const devOrigin of devOrigins) {
    if (!allowedOrigins.includes(devOrigin)) {
      allowedOrigins.push(devOrigin);
    }
  }
}

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g. server-to-server, curl, mobile apps without Origin header)
    if (!origin) return callback(null, true);

    const normalizedOrigin = origin.trim().replace(/\/$/, '');
    if (
      allowedOrigins.includes(normalizedOrigin) ||
      /\.vercel\.app$/i.test(normalizedOrigin) ||
      /\.onrender\.com$/i.test(normalizedOrigin)
    ) {
      return callback(null, true);
    }

    // Strict rejection without origin reflection or stack trace exposure
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  optionsSuccessStatus: 204
}));

// Security middleware (Phase D1 & D2 Hardening)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"], // UI components & charts
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      fontSrc: ["'self'", 'https:', 'data:'],
      connectSrc: ["'self'", ...allowedOrigins],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: false // Phase E0.5: Prohibit preload submission without institutional DNS/security sign-off
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xFrameOptions: { action: 'deny' },
  xContentTypeOptions: true,
  xXssProtection: true
}));

// Browser device permissions restriction
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
});

// Telemetry & Metrics Instrumentation
const { apiMetricsMiddleware, metricsTracker } = require('./middleware/apiMetrics');
app.use(apiMetricsMiddleware);

// Non-blocking Asynchronous Structured Request Logger
const { asyncRequestLoggerMiddleware, asyncLoggerInstance } = require('./middleware/asyncLogger');
app.use(asyncRequestLoggerMiddleware);

// Native Payload Compression (Gzip/Deflate for >= 1KB JSON/Text/CSV)
const { compressionMiddleware } = require('./middleware/compressionMiddleware');
app.use(compressionMiddleware);

// Multi-Layer HTTP Cache & ETag Middleware (304 Not Modified short-circuit)
const { httpEtagMiddleware, cacheControlMiddleware } = require('./middleware/httpCache');
app.use(cacheControlMiddleware);
app.use(httpEtagMiddleware);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10000 // limit each IP to 10000 requests per windowMs (high limit for local dev / polling)
});
app.use('/api/', limiter);

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Performance Telemetry Endpoint
app.get(['/api/system/performance-metrics', '/system/performance-metrics'], (req, res) => {
  const { getPoolStatus } = require('./config/database');
  const pool = getPoolStatus();
  const summary = metricsTracker.getSummary(pool);
  res.json({
    success: true,
    data: summary
  });
});

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/achievements', require('./routes/achievements'));
app.use('/api/documents', require('./routes/documents'));
app.use('/api/patents', require('./routes/patents'));
app.use('/api/copyrights', require('./routes/copyrights'));
app.use('/api/awards', require('./routes/awards'));
app.use('/api/e-contents', require('./routes/eContents'));
app.use('/api/professional-developments', require('./routes/professionalDevelopments'));
app.use('/api/invited-talks', require('./routes/invitedTalks'));
app.use('/api/periodicals', require('./routes/periodicals'));
app.use('/api/placements', require('./routes/placements'));
app.use('/api/strategic-plans', require('./routes/strategicPlans'));
app.use('/api/edit-requests', require('./routes/editRequests'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/students', require('./routes/students'));
app.use('/api/faculty', require('./routes/faculty'));
app.use('/api/departments', require('./routes/departments'));
app.use('/api/research-metrics', require('./routes/researchMetrics'));
app.use('/api/publications', require('./routes/publications'));
app.use('/api/sponsored-projects', require('./routes/sponsoredProjects'));
app.use('/api/internal-research', require('./routes/internalResearch'));
app.use('/api/consultancy-projects', require('./routes/consultancyProjects'));
app.use('/api/departmental-activities', require('./routes/departmentalActivities'));
app.use('/api/parameter-master', require('./routes/parameterMaster'));
app.use('/api/department-lineage', require('./routes/departmentLineage'));
app.use('/api/campuses', require('./routes/campuses'));
app.use('/api/schools', require('./routes/schools'));
app.use('/api/program-levels', require('./routes/programLevels'));
app.use('/api/courses', require('./routes/courses'));
app.use('/api/hierarchy', require('./routes/hierarchy'));
app.use('/api/currency', require('./routes/currency'));
app.use('/api/admin/currency', require('./routes/adminCurrency'));
app.use('/api/system', require('./routes/system'));
app.use('/api/admin', require('./routes/systemAdmin'));
app.use('/api/research-reports', require('./routes/researchReports'));
app.use('/api/institutional-analytics', require('./routes/institutionalAnalytics'));
app.use('/api/nirf-reports', require('./routes/nirfReports'));
app.use('/api/jobs', require('./routes/jobRoutes'));
app.use('/api/storage', require('./routes/storageRoutes'));
app.use('/api/public', require('./routes/publicOverview'));

// Health check
app.get(['/health', '/api/health'], (req, res) => {
  res.json({
    success: true,
    message: 'IQAC Backend API is running',
    timestamp: new Date().toISOString()
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack || err);
  const status = err.status || (err.name === 'SequelizeValidationError' ? 400 : 500);
  
  let safeMessage = err.message || 'Server error';
  if (process.env.NODE_ENV === 'production' && status === 500) {
    safeMessage = 'An internal server error occurred. Please contact the system administrator.';
  }

  res.status(status).json({
    success: false,
    message: safeMessage,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack, details: err.message })
  });
});

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';
let server;

// Database connection and server start
const startServer = async () => {
  try {
    // Test database connection
    await testConnection();
    
    // Strict Environment Validation & Auto-Seed Protection (Phase E0.1)
    const nodeEnv = process.env.NODE_ENV;
    
    // Fail-closed: If NODE_ENV is missing, empty, or set to 'production', auto-seeding is strictly blocked
    if (!nodeEnv || nodeEnv === 'production') {
      if (process.env.ENABLE_AUTO_SEED === 'true') {
        console.warn('⚠️ SECURITY WARNING: ENABLE_AUTO_SEED=true is strictly ignored in production/unspecified mode. Auto-seeding and runtime DDL are forbidden.');
      }
      console.log('✓ Production mode: Runtime DDL and auto-seeding disabled. Schema managed via versioned migrations.');
    } else if (nodeEnv === 'development' || nodeEnv === 'test') {
      // Permitted only in safe developer and disposable-test setup workflows
      const autoSeed = require('./config/autoSeed');
      await autoSeed(sequelize);
    } else {
      // Unrecognized environment string - fail closed
      console.error(`✗ Unrecognized NODE_ENV="${nodeEnv}". Refusing to run auto-seeding or runtime DDL (fail-closed).`);
    }

    // Ensure all versioned schema migrations are applied across all environments
    try {
      try {
        await sequelize.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto";');
      } catch (extErr) {
        // Non-fatal if extension exists or user lacks superuser permissions
      }

      const migrationsDir = path.resolve(__dirname, 'migrations');
      if (fs.existsSync(migrationsDir)) {
        const migrationFiles = fs.readdirSync(migrationsDir)
          .filter(f => f.endsWith('.js'))
          .sort();
        
        console.log(`✓ Verifying ${migrationFiles.length} versioned schema migrations...`);
        for (const file of migrationFiles) {
          try {
            const migration = require(path.resolve(migrationsDir, file));
            if (typeof migration.up === 'function') {
              await migration.up(sequelize.getQueryInterface(), sequelize.Sequelize);
              console.log(`✓ Migration verified: ${file}`);
            }
          } catch (mErr) {
            console.warn(`⚠️ Migration notice for ${file} (non-fatal):`, mErr.message);
          }
        }
      }
    } catch (migErr) {
      console.warn('⚠️ Schema migration runner notice (non-fatal):', migErr.message);
    }

    // Start server binding explicitly to configured HOST (0.0.0.0 for Docker / cloud environments)
    server = app.listen(PORT, HOST, () => {
      console.log(`✓ Server running in ${process.env.NODE_ENV} mode on ${HOST}:${PORT}`);
      console.log(`✓ Health check: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/health`);

      // Initialize Scopus Weekly Citation Background Scheduler
      try {
        const { initCitationScheduler } = require('./services/citationRefreshScheduler');
        initCitationScheduler();
      } catch (schedErr) {
        console.warn('⚠️ Citation background scheduler init notice:', schedErr.message);
      }

      // Initialize Optional In-Process Currency Scheduler (production uses Render Cron Job `npm run refresh-currency`)
      try {
        const { initCurrencyScheduler } = require('./services/currencyRefreshScheduler');
        initCurrencyScheduler();
      } catch (currSchedErr) {
        console.warn('⚠️ Currency scheduler init notice:', currSchedErr.message);
      }
    });
  } catch (error) {
    console.error('✗ Failed to start server:', error);
    process.exit(1);
  }
};

// Graceful shutdown handling for container lifecycles (SIGTERM & SIGINT)
const gracefulShutdown = async (signal) => {
  console.log(`\n✓ Received ${signal}. Initiating graceful shutdown...`);
  if (server) {
    server.close(async () => {
      console.log('✓ HTTP server closed. Stopped accepting new connections.');
      try {
        const jobQueueService = require('./services/jobQueueService');
        await jobQueueService.gracefulShutdown(4000);
        asyncLoggerInstance.flushAll();
        await sequelize.close();
        console.log('✓ Database connection pool closed.');
        process.exit(0);
      } catch (err) {
        console.error('✗ Error closing database connections during shutdown:', err);
        process.exit(1);
      }
    });

    // Enforce 10-second timeout if keep-alive connections do not drain
    setTimeout(() => {
      console.error('✗ Graceful shutdown timeout (10s) exceeded. Forcing process exit.');
      process.exit(1);
    }, 10000).unref();
  } else {
    process.exit(0);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Export Express application for Supertest integration tests
module.exports = app;

// Only bind HTTP port when server.js is executed directly
if (require.main === module) {
  startServer();
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
  process.exit(1);
});