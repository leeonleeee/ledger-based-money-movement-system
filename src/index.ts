import express from 'express';
import cors from 'cors';
import { runMigrations } from './database/migrate';
import accountRoutes from './routes/accounts';
import transferRoutes from './routes/transfers';
import reportRoutes from './routes/reports';

async function startServer() {
  console.log('Starting ledger application...');

  await runMigrations();

  const app = express();
  app.use(cors());
  const port = process.env.PORT || 3001;

  app.use(express.json());

  // Health check endpoint
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // API routes
  app.use('/api/accounts', accountRoutes);
  app.use('/api/transfers', transferRoutes);
  app.use('/api/reports', reportRoutes);

  // Error handling middleware
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Unhandled error:', err);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred'
      }
    });
  });

  // 404 handler
  app.use('*', (req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found'
      }
    });
  });

  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    console.log('Available endpoints:');
    console.log('  GET  /health');
    console.log('  POST /api/accounts');
    console.log('  GET  /api/accounts');
    console.log('  GET  /api/accounts/:id');
    console.log('  GET  /api/accounts/:id/balance');
    console.log('  GET  /api/accounts/:id/activity');
    console.log('  POST /api/transfers');
    console.log('  GET  /api/transfers/:id');
    console.log('  POST /api/transfers/:id/settle');
    console.log('  POST /api/transfers/:id/fail');
    console.log('  GET  /api/reports/daily/:date');
    console.log('  GET  /api/reports/statement/:accountId');
  });
}

startServer().catch(console.error);