import sqlite3 from 'sqlite3';

export class Database {
  private db: sqlite3.Database;

  constructor(filepath: string = './ledger.db') {
    this.db = new sqlite3.Database(filepath);
    // Enable foreign keys for data integrity
    this.db.run('PRAGMA foreign_keys = ON');
  }

  async query(sql: string, params: any[] = []): Promise<any[]> {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      });
    });
  }

  async get(sql: string, params: any[] = []): Promise<any> {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  async run(sql: string, params: any[] = []): Promise<{ lastID?: number; changes?: number }> {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  async close(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

// Production database instance
let dbInstance: Database | null = null;

// Test database override
let testDatabase: Database | null = null;

export function getDatabase(): Database {
  // If we're in test mode and have a test database, use it
  if (testDatabase) {
    return testDatabase;
  }

  // Otherwise use the production singleton
  if (!dbInstance) {
    dbInstance = new Database('./ledger.db');
  }
  return dbInstance;
}

// Test utilities
export function setTestDatabase(db: Database | null): void {
  testDatabase = db;
}

export function resetDatabase(): void {
  dbInstance = null;
  testDatabase = null;
}