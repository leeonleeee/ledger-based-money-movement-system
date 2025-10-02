import { getDatabase } from '../database/connection';
import { Account, CreateAccountRequest, Transaction, LedgerEntry, TransactionStatus } from '../types';
import { v4 as uuidv4 } from 'uuid';

export class AccountModel {
  private get db() {
    return getDatabase();
  }

  async findById(id: string): Promise<Account | null> {
    const row = await this.db.get('SELECT * FROM accounts WHERE id = ?', [id]);
    return row || null;
  }

  async findAll(): Promise<Account[]> {
    return await this.db.query('SELECT * FROM accounts ORDER BY created_at DESC');
  }

  async create(data: CreateAccountRequest): Promise<Account> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await this.db.run(
      'INSERT INTO accounts (id, name, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, data.name, data.type, now, now]
    );

    return {
      id,
      name: data.name,
      type: data.type,
      created_at: now,
      updated_at: now
    };
  }

  async update(id: string, data: Partial<CreateAccountRequest>): Promise<Account | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.type !== undefined) {
      updates.push('type = ?');
      values.push(data.type);
    }

    if (updates.length === 0) return existing;

    updates.push('updated_at = ?');
    values.push(now, id);

    await this.db.run(
      `UPDATE accounts SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    return await this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.db.run('DELETE FROM accounts WHERE id = ?', [id]);
    return (result.changes || 0) > 0;
  }
}

export class TransactionModel {
  private get db() {
    return getDatabase();
  }

  async findById(id: string): Promise<Transaction | null> {
    const row = await this.db.get('SELECT * FROM transactions WHERE id = ?', [id]);
    return row || null;
  }

  async findByIdempotencyKey(key: string): Promise<Transaction | null> {
    const row = await this.db.get('SELECT * FROM transactions WHERE idempotency_key = ?', [key]);
    return row || null;
  }

  async findByAccountId(accountId: string, limit: number = 50, offset: number = 0): Promise<Transaction[]> {
    return await this.db.query(
      'SELECT * FROM transactions WHERE from_account_id = ? OR to_account_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [accountId, accountId, limit, offset]
    );
  }

  async findByStatus(status: TransactionStatus): Promise<Transaction[]> {
    return await this.db.query('SELECT * FROM transactions WHERE status = ? ORDER BY created_at DESC', [status]);
  }

  async create(data: {
    id: string;
    from_account_id: string;
    to_account_id: string;
    amount: number;
    description?: string;
    idempotency_key?: string;
  }): Promise<Transaction> {
    const now = new Date().toISOString();

    await this.db.run(
      'INSERT INTO transactions (id, from_account_id, to_account_id, amount, description, status, idempotency_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.from_account_id, data.to_account_id, data.amount, data.description, 'pending', data.idempotency_key, now, now]
    );

    return {
      id: data.id,
      from_account_id: data.from_account_id,
      to_account_id: data.to_account_id,
      amount: data.amount,
      description: data.description,
      status: 'pending',
      idempotency_key: data.idempotency_key,
      created_at: now,
      updated_at: now
    };
  }

  async updateStatus(id: string, status: TransactionStatus): Promise<Transaction | null> {
    const now = new Date().toISOString();
    const settledAt = status === 'settled' ? now : undefined;

    await this.db.run(
      'UPDATE transactions SET status = ?, updated_at = ?, settled_at = ? WHERE id = ?',
      [status, now, settledAt, id]
    );

    return await this.findById(id);
  }
}

export class LedgerEntryModel {
  private get db() {
    return getDatabase();
  }

  async findByTransactionId(transactionId: string): Promise<LedgerEntry[]> {
    return await this.db.query('SELECT * FROM ledger_entries WHERE transaction_id = ? ORDER BY created_at', [transactionId]);
  }

  async findByAccountId(accountId: string, limit: number = 100, offset: number = 0): Promise<LedgerEntry[]> {
    return await this.db.query(
      'SELECT * FROM ledger_entries WHERE account_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [accountId, limit, offset]
    );
  }

  async create(data: {
    id: string;
    transaction_id: string;
    account_id: string;
    amount: number;
    entry_type: 'debit' | 'credit';
  }): Promise<LedgerEntry> {
    const now = new Date().toISOString();

    await this.db.run(
      'INSERT INTO ledger_entries (id, transaction_id, account_id, amount, entry_type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [data.id, data.transaction_id, data.account_id, data.amount, data.entry_type, now]
    );

    return {
      id: data.id,
      transaction_id: data.transaction_id,
      account_id: data.account_id,
      amount: data.amount,
      entry_type: data.entry_type,
      created_at: now
    };
  }

  async getAccountBalance(accountId: string, includeStatus?: TransactionStatus[]): Promise<number> {
    let query = `
      SELECT COALESCE(SUM(le.amount), 0) as balance
      FROM ledger_entries le
      JOIN transactions t ON le.transaction_id = t.id
      WHERE le.account_id = ?
    `;

    const params: any[] = [accountId];

    if (includeStatus && includeStatus.length > 0) {
      query += ` AND t.status IN (${includeStatus.map(() => '?').join(',')})`;
      params.push(...includeStatus);
    }

    const row = await this.db.get(query, params);
    return row?.balance || 0;
  }
}