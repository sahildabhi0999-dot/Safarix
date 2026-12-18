import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { createCorsOptions, requestIdMiddleware, safeErrorHandler, securityHeadersMiddleware } from './middleware/httpSecurity.js';
import { connectDB } from './config/db.js';
import { assertLocalDevelopmentMainDatabase, resolveBackendStartupConfig, resolveMongoBindHost, resolveMongoConfig, shouldRunPaymentReconciliationAtStartup } from './config/dbConfig.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import busRoutes from './routes/busRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import conductorRoutes from './routes/conductorRoutes.js';
import trackingRoutes from './routes/trackingRoutes.js';
import { verifyToken, requireRole } from './middleware/auth.js';
import { getAdminDashboard } from './controllers/adminController.js';
import adminRecordRoutes from './routes/adminRecordRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import contactRoutes from './routes/contactRoutes.js';
import { mongoosePaymentStore } from './payments/mongoosePaymentStore.js';
import { assertJwtSecretConfigured } from './utils/jwtSecret.js';
import { loadBackendEnvironment } from './config/runtimeEnv.js';

// Local startup loads the backend's explicit .env path before resolving the
// database target or validating authentication configuration. Test processes
// opt out so source-level startup tests never read a developer .env file.
if (process.env.NODE_ENV !== 'test' && process.env.SKIP_DOTENV_CONFIG !== 'true') {
  loadBackendEnvironment();
}

const startupMongoConfig = process.env.NODE_ENV !== 'test'
  ? resolveBackendStartupConfig(process.env)
  : null;
if (startupMongoConfig) {
  assertLocalDevelopmentMainDatabase(startupMongoConfig, process.env);
  assertJwtSecretConfigured(process.env);
}
const runPaymentReconciliationAtStartup = startupMongoConfig
  ? shouldRunPaymentReconciliationAtStartup(process.env, startupMongoConfig)
  : false;

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(requestIdMiddleware);
app.use(securityHeadersMiddleware);
app.use(cors(createCorsOptions(process.env)));
app.use(express.json({ verify: (req, res, buffer) => {
  if (req.originalUrl?.split('?')[0] === '/api/v1/payments/razorpay/webhook') req.rawBody = Buffer.from(buffer);
} }));
app.use(express.urlencoded({ extended: true }));

// Health Check Endpoint
app.get('/api/v1/health', (req, res) => {
  const mongoConfig = resolveMongoConfig(process.env);

  res.status(200).json({
    status: 'OK',
    service: 'GSRTC & Safarix Unified Backend API',
    database: mongoose.connection.name || mongoConfig.databaseName,
    databaseMode: mongoConfig.mode,
    connected: mongoose.connection.readyState === 1,
    timestamp: new Date().toISOString(),
  });
});

// Mount Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/search', searchRoutes);
app.use('/api/v1/buses', busRoutes);
app.use('/api/v1/routes', routeRoutes);
app.use('/api/v1/schedules', scheduleRoutes);
app.use('/api/v1/tracking', trackingRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/contact', contactRoutes);

// Admin aliases are protected as a whole, including list and detail reads.
app.get('/api/v1/admin/dashboard', verifyToken, requireRole('ADMIN'), getAdminDashboard);
app.use('/api/v1/admin', verifyToken, requireRole('ADMIN'), adminRecordRoutes);
app.use('/api/v1/admin/buses', verifyToken, requireRole('ADMIN'), busRoutes);
app.use('/api/v1/admin/routes', verifyToken, requireRole('ADMIN'), routeRoutes);
app.use('/api/v1/admin/schedules', verifyToken, requireRole('ADMIN'), scheduleRoutes);
app.use('/api/v1/conductor', authRoutes);
app.use('/api/v1/conductor', conductorRoutes);

// Global Error Handler
app.use(safeErrorHandler);

// Start Server
if (process.env.NODE_ENV !== 'test') {
  connectDB({
    resolvedConfig: startupMongoConfig,
    requireLocalDevelopmentMainDatabase: true,
  })
    .then(() => {
      if (runPaymentReconciliationAtStartup) {
        const expireElapsedHolds = () => mongoosePaymentStore.expireElapsedPaymentHolds()
          .catch(() => console.error('[Booking Hold Expiry] Unable to update elapsed holds.'));
        expireElapsedHolds();
        const holdExpiryTimer = setInterval(expireElapsedHolds, 30_000);
        holdExpiryTimer.unref();
      }
      const onListening = () => {
        console.log(`[GSRTC Unified Backend] running on port ${PORT}`);
      };
      const bindHost = resolveMongoBindHost(process.env);
      if (bindHost) app.listen(PORT, bindHost, onListening);
      else app.listen(PORT, onListening);
    })
    .catch((err) => {
      const knownErrorTypes = new Set(['Error', 'TypeError', 'MongoServerError', 'MongoNetworkError', 'MongoTimeoutError']);
      const errorType = knownErrorTypes.has(err?.name) ? err.name : 'Error';
      console.error('[GSRTC Unified Backend Startup Aborted]:', errorType);
      process.exit(1);
    });
}

export default app;
