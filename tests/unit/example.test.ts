import { Database, setTestDatabase, resetDatabase } from '../../src/database/connection';
import { runMigrations } from '../../src/database/migrate';
import { AccountService, TransferService, ReportService } from '../../src/services';

describe('Ledger System Tests', () => {
  let db: Database;
  let accountService: AccountService;
  let transferService: TransferService;
  let reportService: ReportService;

  beforeEach(async () => {
    // Create a fresh in-memory database for each test
    db = new Database(':memory:');

    // Set it as the test database
    setTestDatabase(db);

    // Run migrations
    await runMigrations();

    // Initialize services
    accountService = new AccountService();
    transferService = new TransferService();
    reportService = new ReportService();
  });

  afterEach(async () => {
    // Clean up
    if (db) {
      await db.close();
    }
    resetDatabase();
  });

  describe('Account Management', () => {
    it('should create an account', async () => {
      const account = await accountService.createAccount({
        name: 'Test Account',
        type: 'asset'
      });

      expect(account.id).toBeDefined();
      expect(account.name).toBe('Test Account');
      expect(account.type).toBe('asset');
      expect(account.created_at).toBeDefined();
    });

    it('should retrieve an account by ID', async () => {
      const created = await accountService.createAccount({
        name: 'Test Account',
        type: 'asset'
      });

      const retrieved = await accountService.getAccount(created.id);
      expect(retrieved).toEqual(created);
    });

    it('should return null for non-existent account', async () => {
      const account = await accountService.getAccount('non-existent');
      expect(account).toBeNull();
    });

    it('should get account balance', async () => {
      const account = await accountService.createAccount({
        name: 'Test Account',
        type: 'asset'
      });

      const balance = await accountService.getAccountBalance(account.id);
      expect(balance).toBeDefined();
      expect(balance!.account_id).toBe(account.id);
      expect(balance!.settled_balance).toBe(0);
      expect(balance!.pending_balance).toBe(0);
      expect(balance!.total_balance).toBe(0);
    });
  });

  describe('Transfer Operations', () => {
    let fromAccount: any;
    let toAccount: any;

    beforeEach(async () => {
      fromAccount = await accountService.createAccount({
        name: 'From Account',
        type: 'asset'
      });
      toAccount = await accountService.createAccount({
        name: 'To Account',
        type: 'asset'
      });
    });

    it('should create a transfer', async () => {
      const result = await transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: 10000, // $100.00
        description: 'Test transfer'
      });

      expect(result.transaction.id).toBeDefined();
      expect(result.transaction.from_account_id).toBe(fromAccount.id);
      expect(result.transaction.to_account_id).toBe(toAccount.id);
      expect(result.transaction.amount).toBe(10000);
      expect(result.transaction.status).toBe('pending');
      expect(result.ledger_entries).toHaveLength(2);
    });

    it('should create proper double-entry ledger entries', async () => {
      const result = await transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: 10000
      });

      const entries = result.ledger_entries;
      expect(entries).toHaveLength(2);

      // Find debit and credit entries
      const debitEntry = entries.find((e: any) => e.entry_type === 'debit');
      const creditEntry = entries.find((e: any) => e.entry_type === 'credit');

      expect(debitEntry).toBeDefined();
      expect(creditEntry).toBeDefined();
      expect(debitEntry!.account_id).toBe(fromAccount.id);
      expect(creditEntry!.account_id).toBe(toAccount.id);
      expect(debitEntry!.amount).toBe(-10000); // Negative for outgoing
      expect(creditEntry!.amount).toBe(10000); // Positive for incoming

      // Double-entry should balance to zero
      const total = entries.reduce((sum: number, entry: any) => sum + entry.amount, 0);
      expect(total).toBe(0);
    });

    it('should handle idempotency', async () => {
      const idempotencyKey = 'test-key-123';

      const result1 = await transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: 10000,
        idempotency_key: idempotencyKey
      });

      const result2 = await transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: 10000,
        idempotency_key: idempotencyKey
      });

      expect(result1.transaction.id).toBe(result2.transaction.id);
    });

    it('should settle a transaction', async () => {
      const result = await transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: 10000
      });

      const settled = await transferService.settleTransaction(result.transaction.id);
      expect(settled!.status).toBe('settled');
      expect(settled!.settled_at).toBeDefined();
    });

    it('should fail a transaction', async () => {
      const result = await transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: 10000
      });

      const failed = await transferService.failTransaction(result.transaction.id);
      expect(failed!.status).toBe('failed');
    });

    it('should reject invalid transfers', async () => {
      // Same account transfer
      await expect(transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: fromAccount.id,
        amount: 10000
      })).rejects.toThrow();

      // Zero amount
      await expect(transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: 0
      })).rejects.toThrow();

      // Negative amount
      await expect(transferService.transfer({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: -1000
      })).rejects.toThrow();

      // Non-existent account
      await expect(transferService.transfer({
        from_account_id: 'non-existent',
        to_account_id: toAccount.id,
        amount: 10000
      })).rejects.toThrow();
    });
  });

  describe('Balance Calculations', () => {
    let account1: any;
    let account2: any;

    beforeEach(async () => {
      account1 = await accountService.createAccount({
        name: 'Account 1',
        type: 'asset'
      });
      account2 = await accountService.createAccount({
        name: 'Account 2',
        type: 'asset'
      });
    });

    it('should calculate balances correctly with pending and settled transactions', async () => {
      // Create and settle a transfer
      const transfer1 = await transferService.transfer({
        from_account_id: account2.id,
        to_account_id: account1.id,
        amount: 10000
      });
      await transferService.settleTransaction(transfer1.transaction.id);

      // Create a pending transfer
      await transferService.transfer({
        from_account_id: account2.id,
        to_account_id: account1.id,
        amount: 5000
      });

      const balance1 = await accountService.getAccountBalance(account1.id);
      const balance2 = await accountService.getAccountBalance(account2.id);

      // Account 1 should have +10000 settled, +5000 pending
      expect(balance1!.settled_balance).toBe(10000);
      expect(balance1!.pending_balance).toBe(5000);
      expect(balance1!.total_balance).toBe(15000);

      // Account 2 should have -10000 settled, -5000 pending
      expect(balance2!.settled_balance).toBe(-10000);
      expect(balance2!.pending_balance).toBe(-5000);
      expect(balance2!.total_balance).toBe(-15000);
    });

    it('should not include failed transactions in balance', async () => {
      const transfer = await transferService.transfer({
        from_account_id: account2.id,
        to_account_id: account1.id,
        amount: 10000
      });

      await transferService.failTransaction(transfer.transaction.id);

      const balance1 = await accountService.getAccountBalance(account1.id);
      const balance2 = await accountService.getAccountBalance(account2.id);

      expect(balance1!.total_balance).toBe(0);
      expect(balance2!.total_balance).toBe(0);
    });
  });

  describe('Reporting and Reconciliation', () => {
    let account1: any;
    let account2: any;

    beforeEach(async () => {
      account1 = await accountService.createAccount({
        name: 'Account 1',
        type: 'asset'
      });
      account2 = await accountService.createAccount({
        name: 'Account 2',
        type: 'asset'
      });
    });

    it('should generate daily report', async () => {
      // Create some transactions
      const transfer1 = await transferService.transfer({
        from_account_id: account1.id,
        to_account_id: account2.id,
        amount: 10000
      });
      await transferService.settleTransaction(transfer1.transaction.id);

      const transfer2 = await transferService.transfer({
        from_account_id: account1.id,
        to_account_id: account2.id,
        amount: 5000
      });

      const today = new Date().toISOString().split('T')[0];
      const report = await reportService.generateDailyReport(today);

      expect(report.date).toBe(today);
      expect(report.account_balances).toHaveLength(2);
      expect(report.transaction_summary.total_transactions).toBe(2);
      expect(report.transaction_summary.settled_transactions).toBe(1);
      expect(report.transaction_summary.pending_transactions).toBe(1);
      expect(report.transaction_summary.total_volume).toBe(10000);
    });

    it('should generate account statement', async () => {
      // Create a transfer
      const transfer = await transferService.transfer({
        from_account_id: account1.id,
        to_account_id: account2.id,
        amount: 10000,
        description: 'Test transfer'
      });
      await transferService.settleTransaction(transfer.transaction.id);

      const today = new Date().toISOString().split('T')[0];
      const statement = await reportService.getAccountStatement(
        account1.id,
        today,
        today
      );

      expect(statement.account.id).toBe(account1.id);
      expect(statement.opening_balance).toBe(0);
      expect(statement.closing_balance).toBe(-10000);
      expect(statement.entries).toHaveLength(1);
      expect(statement.entries[0].amount).toBe(-10000);
    });
  });

  describe('Concurrency and Race Conditions', () => {
    let account1: any;
    let account2: any;

    beforeEach(async () => {
      account1 = await accountService.createAccount({
        name: 'Account 1',
        type: 'asset'
      });
      account2 = await accountService.createAccount({
        name: 'Account 2',
        type: 'asset'
      });
    });

    it('should handle concurrent transfers with idempotency', async () => {
      const idempotencyKey = 'concurrent-test';

      // Simulate concurrent requests with same idempotency key
      const promises = Array(5).fill(null).map(() =>
        transferService.transfer({
          from_account_id: account1.id,
          to_account_id: account2.id,
          amount: 10000,
          idempotency_key: idempotencyKey
        })
      );

      const results = await Promise.all(promises);

      // All should return the same transaction (idempotency working)
      const transactionIds = results.map(r => r.transaction.id);
      const uniqueIds = new Set(transactionIds);
      expect(uniqueIds.size).toBe(1);

      // Verify that only one transaction was actually created
      const existingTransaction = await transferService['transactionModel'].findByIdempotencyKey(idempotencyKey);
      expect(existingTransaction).toBeTruthy();
      expect(existingTransaction!.id).toBe(results[0].transaction.id);
    });
  });
});