import { AccountModel, TransactionModel, LedgerEntryModel } from '../models';
import {
  Account,
  CreateAccountRequest,
  AccountBalance,
  TransferRequest,
  TransferResult,
  Transaction,
  LedgerEntry,
  TransactionStatus,
  DailyReport,
  Discrepancy
} from '../types';
import { v4 as uuidv4 } from 'uuid';
import { logger, ValidationError, NotFoundError, ConflictError, InternalError } from '../utils/logger';

export class AccountService {
  private accountModel = new AccountModel();
  private ledgerEntryModel = new LedgerEntryModel();

  async createAccount(data: CreateAccountRequest): Promise<Account> {
    try {
      logger.logOperation('createAccount', { name: data.name, type: data.type });

      // Validate input
      if (!data.name?.trim()) {
        throw new ValidationError('Account name is required');
      }

      if (!['asset', 'liability', 'equity', 'revenue', 'expense'].includes(data.type)) {
        throw new ValidationError('Invalid account type', { type: data.type });
      }

      const account = await this.accountModel.create(data);
      logger.info('Account created successfully', { accountId: account.id, name: account.name });
      return account;
    } catch (error) {
      logger.logError('createAccount', error as Error, data);
      throw error;
    }
  }

  async getAccount(id: string): Promise<Account | null> {
    try {
      logger.logOperation('getAccount', { accountId: id });

      if (!id?.trim()) {
        throw new ValidationError('Account ID is required');
      }

      const account = await this.accountModel.findById(id);
      if (!account) {
        logger.warn('Account not found', { accountId: id });
      }
      return account;
    } catch (error) {
      logger.logError('getAccount', error as Error, { accountId: id });
      throw error;
    }
  }

  async getAllAccounts(): Promise<Account[]> {
    try {
      logger.logOperation('getAllAccounts');
      const accounts = await this.accountModel.findAll();
      logger.info('Retrieved all accounts', { count: accounts.length });
      return accounts;
    } catch (error) {
      logger.logError('getAllAccounts', error as Error);
      throw new InternalError('Failed to retrieve accounts');
    }
  }

  async getAccountBalance(accountId: string): Promise<AccountBalance | null> {
    const account = await this.accountModel.findById(accountId);
    if (!account) return null;

    // Get settled balance (only from settled transactions)
    const settledBalance = await this.ledgerEntryModel.getAccountBalance(accountId, ['settled']);

    // Get total balance (including pending transactions)
    const totalBalance = await this.ledgerEntryModel.getAccountBalance(accountId, ['settled', 'pending']);

    // Calculate pending balance
    const pendingBalance = totalBalance - settledBalance;

    return {
      account_id: account.id,
      account_name: account.name,
      account_type: account.type,
      settled_balance: settledBalance,
      pending_balance: pendingBalance,
      total_balance: totalBalance
    };
  }

  async getAccountActivity(accountId: string, limit: number = 50, offset: number = 0): Promise<LedgerEntry[]> {
    return await this.ledgerEntryModel.findByAccountId(accountId, limit, offset);
  }
}

export class TransferService {
  private accountModel = new AccountModel();
  private transactionModel = new TransactionModel();
  private ledgerEntryModel = new LedgerEntryModel();

  async transfer(request: TransferRequest): Promise<TransferResult> {
    try {
      logger.logOperation('transfer', {
        from: request.from_account_id,
        to: request.to_account_id,
        amount: request.amount,
        idempotencyKey: request.idempotency_key
      });

      // Validate input
      if (!request.from_account_id?.trim()) {
        throw new ValidationError('From account ID is required');
      }
      if (!request.to_account_id?.trim()) {
        throw new ValidationError('To account ID is required');
      }
      if (request.from_account_id === request.to_account_id) {
        throw new ValidationError('Cannot transfer to the same account');
      }
      if (!request.amount || request.amount <= 0) {
        throw new ValidationError('Transfer amount must be positive', { amount: request.amount });
      }

      // Check for idempotency
      if (request.idempotency_key) {
        const existingTransaction = await this.transactionModel.findByIdempotencyKey(request.idempotency_key);
        if (existingTransaction) {
          logger.info('Returning existing transaction due to idempotency', {
            transactionId: existingTransaction.id,
            idempotencyKey: request.idempotency_key
          });
          const ledgerEntries = await this.ledgerEntryModel.findByTransactionId(existingTransaction.id);
          return {
            transaction: existingTransaction,
            ledger_entries: ledgerEntries
          };
        }
      }

      // Validate accounts exist
      const fromAccount = await this.accountModel.findById(request.from_account_id);
      const toAccount = await this.accountModel.findById(request.to_account_id);

      if (!fromAccount) {
        throw new NotFoundError('Account', request.from_account_id);
      }
      if (!toAccount) {
        throw new NotFoundError('Account', request.to_account_id);
      }

      // Create transaction
      const transactionId = uuidv4();
      let transaction;
      try {
        transaction = await this.transactionModel.create({
          id: transactionId,
          from_account_id: request.from_account_id,
          to_account_id: request.to_account_id,
          amount: request.amount,
          description: request.description,
          idempotency_key: request.idempotency_key
        });
      } catch (error: any) {
        // Handle idempotency constraint violation
        if (request.idempotency_key && error.message?.includes('UNIQUE constraint failed: transactions.idempotency_key')) {
          // Another concurrent request created a transaction with the same idempotency key
          // Return the existing transaction
          const existingTransaction = await this.transactionModel.findByIdempotencyKey(request.idempotency_key);
          if (existingTransaction) {
            logger.info('Returning existing transaction due to idempotency constraint', {
              transactionId: existingTransaction.id,
              idempotencyKey: request.idempotency_key
            });
            const ledgerEntries = await this.ledgerEntryModel.findByTransactionId(existingTransaction.id);
            return {
              transaction: existingTransaction,
              ledger_entries: ledgerEntries
            };
          }
        }
        throw error;
      }

      // Create double-entry ledger entries
      const debitEntryId = uuidv4();
      const creditEntryId = uuidv4();

      // Debit the from account (positive amount for asset accounts)
      const debitEntry = await this.ledgerEntryModel.create({
        id: debitEntryId,
        transaction_id: transactionId,
        account_id: request.from_account_id,
        amount: -request.amount, // Negative because money is leaving the account
        entry_type: 'debit'
      });

      // Credit the to account (positive amount for asset accounts)
      const creditEntry = await this.ledgerEntryModel.create({
        id: creditEntryId,
        transaction_id: transactionId,
        account_id: request.to_account_id,
        amount: request.amount, // Positive because money is entering the account
        entry_type: 'credit'
      });

      const result = {
        transaction,
        ledger_entries: [debitEntry, creditEntry]
      };

      logger.info('Transfer completed successfully', {
        transactionId: transaction.id,
        from: request.from_account_id,
        to: request.to_account_id,
        amount: request.amount
      });

      return result;
    } catch (error) {
      logger.logError('transfer', error as Error, request);
      throw error;
    }
  }

  async settleTransaction(transactionId: string): Promise<Transaction | null> {
    try {
      logger.logOperation('settleTransaction', { transactionId });

      if (!transactionId?.trim()) {
        throw new ValidationError('Transaction ID is required');
      }

      const transaction = await this.transactionModel.findById(transactionId);
      if (!transaction) {
        throw new NotFoundError('Transaction', transactionId);
      }

      if (transaction.status !== 'pending') {
        throw new ConflictError(`Transaction ${transactionId} is not in pending status`, {
          currentStatus: transaction.status
        });
      }

      const settledTransaction = await this.transactionModel.updateStatus(transactionId, 'settled');
      logger.info('Transaction settled successfully', { transactionId });
      return settledTransaction;
    } catch (error) {
      logger.logError('settleTransaction', error as Error, { transactionId });
      throw error;
    }
  }

  async failTransaction(transactionId: string): Promise<Transaction | null> {
    try {
      logger.logOperation('failTransaction', { transactionId });

      if (!transactionId?.trim()) {
        throw new ValidationError('Transaction ID is required');
      }

      const transaction = await this.transactionModel.findById(transactionId);
      if (!transaction) {
        throw new NotFoundError('Transaction', transactionId);
      }

      if (transaction.status !== 'pending') {
        throw new ConflictError(`Transaction ${transactionId} is not in pending status`, {
          currentStatus: transaction.status
        });
      }

      const failedTransaction = await this.transactionModel.updateStatus(transactionId, 'failed');
      logger.info('Transaction failed successfully', { transactionId });
      return failedTransaction;
    } catch (error) {
      logger.logError('failTransaction', error as Error, { transactionId });
      throw error;
    }
  }

  async getTransaction(transactionId: string): Promise<Transaction | null> {
    try {
      logger.logOperation('getTransaction', { transactionId });

      if (!transactionId?.trim()) {
        throw new ValidationError('Transaction ID is required');
      }

      return await this.transactionModel.findById(transactionId);
    } catch (error) {
      logger.logError('getTransaction', error as Error, { transactionId });
      throw error;
    }
  }

  async getTransactionsByAccount(accountId: string, limit: number = 50, offset: number = 0): Promise<Transaction[]> {
    try {
      logger.logOperation('getTransactionsByAccount', { accountId, limit, offset });

      if (!accountId?.trim()) {
        throw new ValidationError('Account ID is required');
      }

      return await this.transactionModel.findByAccountId(accountId, limit, offset);
    } catch (error) {
      logger.logError('getTransactionsByAccount', error as Error, { accountId, limit, offset });
      throw error;
    }
  }

  async getPendingTransactions(): Promise<Transaction[]> {
    try {
      logger.logOperation('getPendingTransactions');
      return await this.transactionModel.findByStatus('pending');
    } catch (error) {
      logger.logError('getPendingTransactions', error as Error);
      throw new InternalError('Failed to retrieve pending transactions');
    }
  }
}

export class ReportService {
  private accountModel = new AccountModel();
  private transactionModel = new TransactionModel();
  private ledgerEntryModel = new LedgerEntryModel();
  private accountService = new AccountService();

  async generateDailyReport(date: string): Promise<DailyReport> {
    const startOfDay = date;
    const endOfDay = date;

    // Get all accounts
    const accounts = await this.accountModel.findAll();

    // Get account balances
    const accountBalances: AccountBalance[] = [];
    for (const account of accounts) {
      const balance = await this.accountService.getAccountBalance(account.id);
      if (balance) {
        accountBalances.push(balance);
      }
    }

    // Get transaction summary for the day
    const dayTransactions = await this.getTransactionsForDateRange(startOfDay, endOfDay);
    const transactionSummary = {
      total_transactions: dayTransactions.length,
      settled_transactions: dayTransactions.filter(t => t.status === 'settled').length,
      pending_transactions: dayTransactions.filter(t => t.status === 'pending').length,
      failed_transactions: dayTransactions.filter(t => t.status === 'failed').length,
      total_volume: dayTransactions
        .filter(t => t.status === 'settled')
        .reduce((sum, t) => sum + t.amount, 0)
    };

    // Detect discrepancies
    const discrepancies = await this.detectDiscrepancies(date);

    return {
      date,
      account_balances: accountBalances,
      transaction_summary: transactionSummary,
      discrepancies
    };
  }

  private async getTransactionsForDateRange(startDate: string, endDate: string): Promise<Transaction[]> {
    // Convert date strings to proper ISO format for SQLite comparison
    const startISO = startDate.includes('T') ? startDate : `${startDate}T00:00:00.000Z`;
    const endISO = endDate.includes('T') ? endDate : `${endDate}T23:59:59.999Z`;

    const query = `
      SELECT * FROM transactions
      WHERE created_at >= ? AND created_at <= ?
      ORDER BY created_at
    `;
    return await this.transactionModel['db'].query(query, [startISO, endISO]);
  }

  private async detectDiscrepancies(date: string): Promise<Discrepancy[]> {
    const discrepancies: Discrepancy[] = [];
    const now = new Date().toISOString();

    // Check for late-arriving transactions (transactions created after their intended date)
    const lateTransactions = await this.findLateArrivingTransactions(date);
    for (const transaction of lateTransactions) {
      discrepancies.push({
        type: 'late_arrival',
        description: `Transaction ${transaction.id} arrived late - created after its intended processing date`,
        transaction_id: transaction.id,
        detected_at: now
      });
    }

    // Check for balance mismatches (sum of debits != sum of credits for each transaction)
    const balanceMismatches = await this.findBalanceMismatches();
    for (const mismatch of balanceMismatches) {
      discrepancies.push({
        type: 'balance_mismatch',
        description: `Transaction ${mismatch.transaction_id} has unbalanced entries`,
        transaction_id: mismatch.transaction_id,
        expected_amount: 0, // Double-entry should always sum to 0
        actual_amount: mismatch.total,
        detected_at: now
      });
    }

    // Check for missing ledger entries (transactions without corresponding entries)
    const missingEntries = await this.findMissingLedgerEntries();
    for (const transaction of missingEntries) {
      discrepancies.push({
        type: 'missing_entry',
        description: `Transaction ${transaction.id} is missing ledger entries`,
        transaction_id: transaction.id,
        detected_at: now
      });
    }

    return discrepancies;
  }

  private async findLateArrivingTransactions(date: string): Promise<Transaction[]> {
    // For simplicity, consider transactions "late" if they were created more than 1 hour after their intended time
    // In a real system, this would be more sophisticated
    const cutoffTime = `${date} 23:00:00`;
    const query = `
      SELECT * FROM transactions
      WHERE DATE(created_at) = ? AND created_at > ?
    `;
    return await this.transactionModel['db'].query(query, [date, cutoffTime]);
  }

  private async findBalanceMismatches(): Promise<Array<{transaction_id: string, total: number}>> {
    const query = `
      SELECT
        transaction_id,
        SUM(amount) as total
      FROM ledger_entries
      GROUP BY transaction_id
      HAVING ABS(SUM(amount)) > 0.01
    `;
    return await this.ledgerEntryModel['db'].query(query);
  }

  private async findMissingLedgerEntries(): Promise<Transaction[]> {
    const query = `
      SELECT t.* FROM transactions t
      LEFT JOIN ledger_entries le ON t.id = le.transaction_id
      WHERE le.transaction_id IS NULL
    `;
    return await this.transactionModel['db'].query(query);
  }

  async getAccountStatement(accountId: string, fromDate: string, toDate: string): Promise<{
    account: Account;
    opening_balance: number;
    closing_balance: number;
    entries: Array<LedgerEntry & { transaction: Transaction }>;
  }> {
    const account = await this.accountModel.findById(accountId);
    if (!account) {
      throw new Error(`Account ${accountId} not found`);
    }

    // Convert date strings to proper ISO format for SQLite comparison
    const fromISO = fromDate.includes('T') ? fromDate : `${fromDate}T00:00:00.000Z`;
    const toISO = toDate.includes('T') ? toDate : `${toDate}T23:59:59.999Z`;

    // Get opening balance (balance before fromDate)
    const openingBalanceQuery = `
      SELECT COALESCE(SUM(le.amount), 0) as balance
      FROM ledger_entries le
      JOIN transactions t ON le.transaction_id = t.id
      WHERE le.account_id = ? AND t.created_at < ? AND t.status = 'settled'
    `;
    const openingBalanceRows = await this.ledgerEntryModel['db'].query(openingBalanceQuery, [accountId, fromISO]);
    const openingBalance = openingBalanceRows[0]?.balance || 0;

    // Get entries for the period
    const entriesQuery = `
      SELECT
        le.*,
        t.from_account_id,
        t.to_account_id,
        t.description as transaction_description,
        t.status as transaction_status,
        t.created_at as transaction_created_at
      FROM ledger_entries le
      JOIN transactions t ON le.transaction_id = t.id
      WHERE le.account_id = ? AND t.created_at >= ? AND t.created_at <= ?
      ORDER BY t.created_at
    `;
    const entriesRows = await this.ledgerEntryModel['db'].query(entriesQuery, [accountId, fromISO, toISO]);

    const entries = entriesRows.map((row: any) => ({
      id: row.id,
      transaction_id: row.transaction_id,
      account_id: row.account_id,
      amount: row.amount,
      entry_type: row.entry_type,
      created_at: row.created_at,
      transaction: {
        id: row.transaction_id,
        from_account_id: row.from_account_id,
        to_account_id: row.to_account_id,
        amount: row.amount,
        description: row.transaction_description,
        status: row.transaction_status,
        created_at: row.transaction_created_at,
        updated_at: row.transaction_created_at
      }
    }));

    // Calculate closing balance
    const closingBalance = openingBalance + entries
      .filter(e => e.transaction.status === 'settled')
      .reduce((sum, e) => sum + e.amount, 0);

    return {
      account,
      opening_balance: openingBalance,
      closing_balance: closingBalance,
      entries
    };
  }
}