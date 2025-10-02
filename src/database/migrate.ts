import { getDatabase } from './connection';

const migrations = [
  // Accounts table
  `
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  `,

  // Transactions table - tracks money movements
  `
  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    from_account_id TEXT NOT NULL,
    to_account_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0), -- Store as cents to avoid floating point issues
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settled', 'failed')),
    idempotency_key TEXT UNIQUE, -- For preventing duplicate transactions
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    settled_at DATETIME,
    FOREIGN KEY (from_account_id) REFERENCES accounts(id),
    FOREIGN KEY (to_account_id) REFERENCES accounts(id),
    CHECK (from_account_id != to_account_id)
  );
  `,

  // Ledger entries table - double-entry bookkeeping
  `
  CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL,
    account_id TEXT NOT NULL,
    amount INTEGER NOT NULL, -- Positive for debits, negative for credits
    entry_type TEXT NOT NULL CHECK (entry_type IN ('debit', 'credit')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (transaction_id) REFERENCES transactions(id),
    FOREIGN KEY (account_id) REFERENCES accounts(id)
  );
  `,

  // Indexes for performance
  `
  CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
  `,
  `
  CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);
  `,
  `
  CREATE INDEX IF NOT EXISTS idx_ledger_entries_account_id ON ledger_entries(account_id);
  `,
  `
  CREATE INDEX IF NOT EXISTS idx_ledger_entries_transaction_id ON ledger_entries(transaction_id);
  `,
  `
  CREATE INDEX IF NOT EXISTS idx_ledger_entries_created_at ON ledger_entries(created_at);
  `
];

export async function runMigrations(): Promise<void> {
  const db = getDatabase();
  
  console.log('Running database migrations...');
  
  for (let i = 0; i < migrations.length; i++) {
    try {
      await db.run(migrations[i]);
      console.log(`Migration ${i + 1} completed`);
    } catch (error) {
      console.error(`Migration ${i + 1} failed:`, error);
      throw error;
    }
  }
  
  console.log('All migrations completed successfully');
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log('Migrations completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}