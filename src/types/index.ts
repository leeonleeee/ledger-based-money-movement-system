// Account types
export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  created_at: string;
  updated_at: string;
}

export interface CreateAccountRequest {
  name: string;
  type: AccountType;
}

// Transaction types
export type TransactionStatus = 'pending' | 'settled' | 'failed';

export interface Transaction {
  id: string;
  from_account_id: string;
  to_account_id: string;
  amount: number; // Amount in cents
  description?: string;
  status: TransactionStatus;
  idempotency_key?: string;
  created_at: string;
  updated_at: string;
  settled_at?: string;
}

export interface CreateTransactionRequest {
  from_account_id: string;
  to_account_id: string;
  amount: number; // Amount in cents
  description?: string;
  idempotency_key?: string;
}

// Ledger entry types
export type EntryType = 'debit' | 'credit';

export interface LedgerEntry {
  id: string;
  transaction_id: string;
  account_id: string;
  amount: number; // Positive for debits, negative for credits
  entry_type: EntryType;
  created_at: string;
}

// Balance and reporting types
export interface AccountBalance {
  account_id: string;
  account_name: string;
  account_type: AccountType;
  settled_balance: number; // Balance from settled transactions only
  pending_balance: number; // Balance including pending transactions
  total_balance: number; // settled_balance + pending_balance
}

export interface TransferRequest {
  from_account_id: string;
  to_account_id: string;
  amount: number; // Amount in cents
  description?: string;
  idempotency_key?: string;
}

export interface TransferResult {
  transaction: Transaction;
  ledger_entries: LedgerEntry[];
}

// Reconciliation and reporting types
export interface DailyReport {
  date: string;
  account_balances: AccountBalance[];
  transaction_summary: {
    total_transactions: number;
    settled_transactions: number;
    pending_transactions: number;
    failed_transactions: number;
    total_volume: number; // Total amount moved in cents
  };
  discrepancies: Discrepancy[];
}

export interface Discrepancy {
  type: 'late_arrival' | 'balance_mismatch' | 'missing_entry' | 'duplicate_entry';
  description: string;
  transaction_id?: string;
  account_id?: string;
  expected_amount?: number;
  actual_amount?: number;
  detected_at: string;
}

// Error types
export interface LedgerError {
  code: string;
  message: string;
  details?: any;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: LedgerError;
}

// Utility types for money handling
export interface MoneyAmount {
  cents: number;
  currency: string; // For future multi-currency support
}

// Query types
export interface TransactionQuery {
  account_id?: string;
  status?: TransactionStatus;
  from_date?: string;
  to_date?: string;
  limit?: number;
  offset?: number;
}