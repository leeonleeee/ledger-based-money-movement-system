import request from 'supertest';
import express from 'express';
import { Database, setTestDatabase, resetDatabase } from '../../src/database/connection';
import { runMigrations } from '../../src/database/migrate';
import accountRoutes from '../../src/routes/accounts';
import transferRoutes from '../../src/routes/transfers';
import reportRoutes from '../../src/routes/reports';

describe('API Integration Tests', () => {
  let app: express.Application;
  let db: Database;

  beforeEach(async () => {
    // Create a fresh in-memory database for each test
    db = new Database(':memory:');

    // Set it as the test database
    setTestDatabase(db);

    // Run migrations
    await runMigrations();

    // Setup Express app
    app = express();
    app.use(express.json());
    app.use('/api/accounts', accountRoutes);
    app.use('/api/transfers', transferRoutes);
    app.use('/api/reports', reportRoutes);
  });

  afterEach(async () => {
    // Clean up
    if (db) {
      await db.close();
    }
    resetDatabase();
  });

  describe('Account API', () => {
    it('should create an account', async () => {
      const response = await request(app)
        .post('/api/accounts')
        .send({
          name: 'Test Account',
          type: 'asset'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Test Account');
      expect(response.body.data.type).toBe('asset');
    });

    it('should validate account creation', async () => {
      const response = await request(app)
        .post('/api/accounts')
        .send({
          name: 'Test Account'
          // Missing type
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should get all accounts', async () => {
      // Create an account first
      await request(app)
        .post('/api/accounts')
        .send({
          name: 'Test Account',
          type: 'asset'
        });

      const response = await request(app)
        .get('/api/accounts');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
    });

    it('should get account by ID', async () => {
      const createResponse = await request(app)
        .post('/api/accounts')
        .send({
          name: 'Test Account',
          type: 'asset'
        });

      const accountId = createResponse.body.data.id;

      const response = await request(app)
        .get(`/api/accounts/${accountId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(accountId);
    });

    it('should return 404 for non-existent account', async () => {
      const response = await request(app)
        .get('/api/accounts/non-existent');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('NOT_FOUND');
    });

    it('should get account balance', async () => {
      const createResponse = await request(app)
        .post('/api/accounts')
        .send({
          name: 'Test Account',
          type: 'asset'
        });

      const accountId = createResponse.body.data.id;

      const response = await request(app)
        .get(`/api/accounts/${accountId}/balance`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.account_id).toBe(accountId);
      expect(response.body.data.settled_balance).toBe(0);
      expect(response.body.data.pending_balance).toBe(0);
      expect(response.body.data.total_balance).toBe(0);
    });
  });

  describe('Transfer API', () => {
    let fromAccountId: string;
    let toAccountId: string;

    beforeEach(async () => {
      const fromAccount = await request(app)
        .post('/api/accounts')
        .send({
          name: 'From Account',
          type: 'asset'
        });

      const toAccount = await request(app)
        .post('/api/accounts')
        .send({
          name: 'To Account',
          type: 'asset'
        });

      fromAccountId = fromAccount.body.data.id;
      toAccountId = toAccount.body.data.id;
    });

    it('should create a transfer', async () => {
      const response = await request(app)
        .post('/api/transfers')
        .send({
          from_account_id: fromAccountId,
          to_account_id: toAccountId,
          amount: 10000,
          description: 'Test transfer'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.transaction.amount).toBe(10000);
      expect(response.body.data.transaction.status).toBe('pending');
      expect(response.body.data.ledger_entries).toHaveLength(2);
    });

    it('should validate transfer creation', async () => {
      const response = await request(app)
        .post('/api/transfers')
        .send({
          from_account_id: fromAccountId,
          to_account_id: toAccountId,
          amount: 0 // Invalid amount
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should settle a transaction', async () => {
      const transferResponse = await request(app)
        .post('/api/transfers')
        .send({
          from_account_id: fromAccountId,
          to_account_id: toAccountId,
          amount: 10000
        });

      const transactionId = transferResponse.body.data.transaction.id;

      const response = await request(app)
        .post(`/api/transfers/${transactionId}/settle`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('settled');
    });

    it('should fail a transaction', async () => {
      const transferResponse = await request(app)
        .post('/api/transfers')
        .send({
          from_account_id: fromAccountId,
          to_account_id: toAccountId,
          amount: 10000
        });

      const transactionId = transferResponse.body.data.transaction.id;

      const response = await request(app)
        .post(`/api/transfers/${transactionId}/fail`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('failed');
    });
  });

  describe('Reports API', () => {
    let accountId: string;

    beforeEach(async () => {
      const account = await request(app)
        .post('/api/accounts')
        .send({
          name: 'Test Account',
          type: 'asset'
        });

      accountId = account.body.data.id;
    });

    it('should generate daily report', async () => {
      const today = new Date().toISOString().split('T')[0];
      
      const response = await request(app)
        .get(`/api/reports/daily/${today}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.date).toBe(today);
      expect(response.body.data.account_balances).toBeDefined();
      expect(response.body.data.transaction_summary).toBeDefined();
    });

    it('should validate date format for daily report', async () => {
      const response = await request(app)
        .get('/api/reports/daily/invalid-date');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should generate account statement', async () => {
      const today = new Date().toISOString().split('T')[0];
      
      const response = await request(app)
        .get(`/api/reports/statement/${accountId}`)
        .query({
          from_date: today,
          to_date: today
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.account.id).toBe(accountId);
      expect(response.body.data.opening_balance).toBeDefined();
      expect(response.body.data.closing_balance).toBeDefined();
      expect(response.body.data.entries).toBeDefined();
    });

    it('should validate query parameters for account statement', async () => {
      const response = await request(app)
        .get(`/api/reports/statement/${accountId}`);
        // Missing from_date and to_date

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Error Handling', () => {
    it('should handle 404 for unknown endpoints', async () => {
      const response = await request(app)
        .get('/api/unknown');

      expect(response.status).toBe(404);
    });

    it('should handle malformed JSON', async () => {
      const response = await request(app)
        .post('/api/accounts')
        .send('invalid json')
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
    });
  });
});
