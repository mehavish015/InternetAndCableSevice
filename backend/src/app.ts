import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { isDatabaseConnected } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { apiRateLimiter } from './middlewares/rateLimiters.js';
import { requestIdMiddleware } from './middlewares/requestId.js';
import { noSqlSanitizer } from './middlewares/sanitize.js';
import { areaRouter } from './routes/areaRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { billingRouter } from './routes/billingRoutes.js';
import { complaintRouter, serviceRequestRouter } from './routes/complaintRoutes.js';
import { customerRouter } from './routes/customerRoutes.js';
import {
  auditRouter,
  importRouter,
  jobRouter,
  reminderRouter,
  reportRouter,
  settingsRouter,
} from './routes/operationsRoutes.js';
import { duesRouter, paymentRouter } from './routes/paymentRoutes.js';
import { planRouter } from './routes/planRoutes.js';
import { staffRouter } from './routes/staffRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOriginsList.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
    })
  );

  app.use(requestIdMiddleware);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(noSqlSanitizer);

  if (env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        logger.info('http_request', {
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: Date.now() - start,
          userId: req.user?.id,
        });
      });
      next();
    });
  }

  app.get('/api/v1/health', (_req, res) => {
    const dbUp = isDatabaseConnected();
    res.status(dbUp ? 200 : 503).json({
      success: dbUp,
      status: dbUp ? 'ok' : 'degraded',
      database: dbUp ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1', apiRateLimiter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/staff', staffRouter);
  app.use('/api/v1/areas', areaRouter);
  app.use('/api/v1/plans', planRouter);
  app.use('/api/v1/customers', customerRouter);
  app.use('/api/v1/bills', billingRouter);
  app.use('/api/v1/payments', paymentRouter);
  app.use('/api/v1/dues', duesRouter);
  app.use('/api/v1/complaints', complaintRouter);
  app.use('/api/v1/service-requests', serviceRequestRouter);
  app.use('/api/v1/reminders', reminderRouter);
  app.use('/api/v1/reports', reportRouter);
  app.use('/api/v1/settings', settingsRouter);
  app.use('/api/v1/audit', auditRouter);
  app.use('/api/v1/imports', importRouter);
  app.use('/api/v1/jobs', jobRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
