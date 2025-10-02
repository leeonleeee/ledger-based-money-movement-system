# Ledger & Reconciliation Take-Home Assignment

## 📌 Overview
Welcome! This exercise is designed to evaluate your ability to model a **ledger-based money movement system**, reason about **transaction correctness**, and demonstrate clean, testable backend engineering skills.  

You will implement a minimal backend service in **TypeScript/Node.js** backed by a relational database. The system should support **double-entry accounting**, **pending vs. settled transactions**, and **daily reconciliation reports** — including the ability to detect **out-of-order postings**.

---

## 🎯 Requirements

### Core Features
1. **Accounts & Balances**  
   - Support creating accounts that can hold funds.  
   - Accounts should be able to show a current balance derived from their activity.  
   - Every movement of money should be recorded in a way that allows balances to be verified and reconstructed later.  

2. **Transfers**  
   - Support transferring money between accounts.  
   - Transfers should be reliable and should not result in duplication or partial updates.  
   - Describe how your approach ensures correctness when transfers are retried or interrupted.  

3. **In-Flight vs. Finalized Transactions**  
   - Not all transfers will succeed or finalize immediately.  
   - Your design should make it possible to distinguish between money that is still “in flight” and money that is finalized.  
   - Provide a way to reflect these differences in account activity and balances.  

4. **Reconciliation & Reporting**  
   - Provide a mechanism to generate daily summaries of account activity and balances.  
   - The system should surface any discrepancies (e.g., mismatches, late-arriving events, or other anomalies).  
   - Reports should give enough clarity for someone to understand why balances are the way they are.  

---

## 🛠️ Technical Expectations
- **Language/Runtime:** TypeScript + Node.js  
- **Database:** Any relational DB (SQLite, Postgres, or MySQL)  
- **Testing:** Include automated tests for the areas you believe are most critical to demonstrate correctness and reliability. Use this as an opportunity to show what you consider important to validate in a system like this.
- No need for UI, Docker, or CI/CD. Focus on **correctness, clarity, and testability**.

---

## ✅ What We Will Evaluate
- How well your solution demonstrates an understanding of **backend system design** and the tradeoffs involved.  
- The **clarity and organization** of your code.  
- How you approach **correctness and reliability** in handling money movement, especially around avoiding duplication, preventing partial updates, and ensuring consistent balances.  
- The way you use **testing** to show confidence in your solution.  
- The quality of your **README explanation**, including design decisions, assumptions, and how you might extend the system.  

---

## 📖 Deliverables

- Create a new branch from `main` for your work (e.g., `feature/your-name-solution`).  
- Implement your solution in this branch (you may create new files, folders, or restructure as needed).
- When you are ready to submit, open a **Pull Request** from your branch into `main`.  
- In the PR description, include:  
  - A summary of your solution.  
  - Key design decisions and tradeoffs.  
  - Any assumptions you made.  
  - If relevant, what you would do next with more time.  

We will review your PR as if it were part of our normal code review process, looking both at your implementation and how you communicate your decisions.  

---

## 🕒 Time Expectations
- You have **48 hours** from receiving this prompt.  
- We expect ~2–4 hours of focused effort. Please don’t over-engineer — we value clarity over completeness.

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v20 or higher)
- npm or yarn

### Setup
**Note:** The provided project structure is a guideline to help you get started quickly. You are free to modify, restructure, or completely change the setup as needed, provided you use the core technologies: TypeScript, Node.js, and a relational database.
1. Install dependencies:
   ```bash
   npm install
   ```

2. Run database migrations:
   ```bash
   npm run db:migrate
   ```

3. (Optional) Seed the database with example data:
   ```bash
   npm run db:seed
   ```

4. Start development server:
   ```bash
   npm run dev
   ```
   The server will start on http://localhost:3001

5. Run tests:
   ```bash
   npm test
   ```

### Project Structure
```
src/
├── database/          # Database connection and migrations
├── models/           # Database models
├── services/         # Business logic
├── types/           # TypeScript type definitions
└── utils/           # Utility functions
tests/
├── unit/            # Unit tests
└── integration/     # Integration tests
```

### Development Approach
You are free to structure your project however you think best.  
If you’d like a loose starting point, you might consider:

1. Decide how to model accounts and transactions in your database.  
2. Implement basic money movement between accounts in a way that feels correct and reliable to you.  
3. Think about how to represent transactions that are still “in flight” versus finalized.  
4. Provide a way to generate daily views or reports of balances and activity, including how to handle events that arrive late or out of order.  
5. Tests in the areas you believe are most important to give confidence in your design.  
6. Error handling and logging.

---

## 💡 Notes
- If need be, feel free to stub/mock external integrations — no need for real bank APIs.  
- Document any assumptions you make.  
- If you run out of time, leave comments or TODOs describing what you would finish next.

---


### Solution Overview

I have implemented a complete ledger-based money movement system using TypeScript, Node.js, Express, and SQLite. The system follows double-entry accounting principles and provides robust handling of pending vs. settled transactions, comprehensive error handling, and detailed reconciliation capabilities.

### Key Design Decisions

#### 1. **Double-Entry Accounting Implementation**
- **Decision**: Used separate `transactions` and `ledger_entries` tables to maintain clear separation between money movements and their accounting representation.
- **Rationale**: This allows for proper double-entry bookkeeping where every transaction creates exactly two ledger entries (debit and credit) that sum to zero.
- **Implementation**: Each transfer creates one transaction record and two ledger entries - one negative (debit) for the source account and one positive (credit) for the destination account.

#### 2. **Money Representation**
- **Decision**: Store all monetary amounts as integers representing cents.
- **Rationale**: Avoids floating-point precision issues that can lead to rounding errors in financial calculations.
- **Example**: $100.50 is stored as 10050 cents.

#### 3. **Transaction Status Management**
- **Decision**: Implemented three transaction states: `pending`, `settled`, and `failed`.
- **Rationale**: Allows the system to handle real-world scenarios where transactions may not complete immediately or may fail after initiation.
- **Balance Calculation**: Balances are calculated separately for settled vs. pending transactions, giving users visibility into both confirmed and in-flight money.

#### 4. **Idempotency and Reliability**
- **Decision**: Added `idempotency_key` field to transactions with unique constraint.
- **Rationale**: Prevents duplicate transactions when requests are retried due to network issues or client-side errors.
- **Implementation**: If a transfer request includes an idempotency key that already exists, the system returns the existing transaction instead of creating a duplicate.

#### 5. **Error Handling and Logging**
- **Decision**: Implemented custom error classes (`ValidationError`, `NotFoundError`, `ConflictError`) and comprehensive logging.
- **Rationale**: Provides clear error messages for different failure scenarios and enables debugging and monitoring in production.
- **Implementation**: All operations are logged with context, and errors include specific error codes for API consumers.

### Architecture

#### Database Schema
```sql
-- Accounts: Store account information
accounts (id, name, type, created_at, updated_at)

-- Transactions: Track money movements
transactions (id, from_account_id, to_account_id, amount, description, status, idempotency_key, created_at, updated_at, settled_at)

-- Ledger Entries: Double-entry bookkeeping records
ledger_entries (id, transaction_id, account_id, amount, entry_type, created_at)
```

#### Service Layer Architecture
- **AccountService**: Manages account CRUD operations and balance calculations
- **TransferService**: Handles money transfers with atomicity guarantees
- **ReportService**: Generates reconciliation reports and detects discrepancies

#### API Design
RESTful API with consistent response format:
```json
{
  "success": boolean,
  "data": any,
  "error": { "code": string, "message": string }
}
```

### Correctness and Reliability Features

#### 1. **Atomic Transfers**
- All transfer operations are atomic - either both ledger entries are created or neither is.
- Database constraints ensure referential integrity.

#### 2. **Balance Consistency**
- Balances are calculated from ledger entries, not stored separately, ensuring they always reflect actual transaction history.
- Double-entry constraint: sum of all ledger entries for any transaction equals zero.

#### 3. **Idempotency**
- Duplicate transfer requests with the same idempotency key return the existing transaction.
- Prevents accidental duplicate charges.

#### 4. **Input Validation**
- Comprehensive validation at both service and API layers.
- Prevents invalid operations like transferring to the same account or negative amounts.

### Reconciliation and Reporting

#### 1. **Daily Reports**
- Account balances (settled vs. pending)
- Transaction volume and counts by status
- Discrepancy detection

#### 2. **Discrepancy Detection**
- **Late-arriving transactions**: Transactions created after their intended processing time
- **Balance mismatches**: Transactions where ledger entries don't sum to zero
- **Missing entries**: Transactions without corresponding ledger entries

#### 3. **Account Statements**
- Opening and closing balances for any date range
- Detailed transaction history with context

### Testing Strategy

#### 1. **Unit Tests**
- Account management operations
- Transfer reliability and edge cases
- Balance calculations with mixed transaction states
- Idempotency handling
- Error scenarios

#### 2. **Integration Tests**
- Full API endpoint testing
- End-to-end transaction flows
- Error handling at the HTTP layer

### Assumptions Made

1. **Single Currency**: The system assumes all transactions are in the same currency (USD cents).
2. **SQLite for Simplicity**: Used SQLite for easy setup, but the design supports any SQL database.
3. **In-Memory Reconciliation**: Discrepancy detection runs in-memory for simplicity, but could be optimized for large datasets.
4. **Basic Authentication**: No authentication implemented - would be required for production.

### Trade-offs

#### 1. **Performance vs. Consistency**
- **Choice**: Prioritized consistency over performance by calculating balances from ledger entries.
- **Trade-off**: Slower balance queries but guaranteed accuracy.
- **Alternative**: Could cache balances with proper invalidation for better performance.

#### 2. **Simplicity vs. Features**
- **Choice**: Focused on core requirements rather than advanced features.
- **Trade-off**: Missing features like multi-currency support, complex approval workflows.
- **Benefit**: Clean, understandable codebase that demonstrates core concepts.

#### 3. **Database Choice**
- **Choice**: SQLite for simplicity and portability.
- **Trade-off**: Limited concurrency compared to PostgreSQL/MySQL.
- **Benefit**: Zero-configuration setup for development and testing.

### Future Extensions

#### 1. **Immediate Improvements** (Next 2-4 hours)
- **Multi-currency support**: Add currency field and exchange rate handling
- **Batch transfers**: Support transferring to multiple accounts in one operation
- **Transaction fees**: Add fee calculation and separate fee ledger entries
- **Audit trail**: Track all changes to transactions and accounts

#### 2. **Production Readiness** (Next 1-2 weeks)
- **Authentication and authorization**: JWT-based API security
- **Rate limiting**: Prevent abuse and ensure system stability
- **Database migrations**: Versioned schema changes
- **Monitoring and alerting**: Prometheus metrics and health checks
- **Horizontal scaling**: Database connection pooling and read replicas

#### 3. **Advanced Features** (Next 1-2 months)
- **Approval workflows**: Multi-step approval for large transfers
- **Scheduled transfers**: Recurring and future-dated transactions
- **Real-time notifications**: WebSocket updates for transaction status changes
- **Advanced reconciliation**: ML-based anomaly detection
- **Compliance features**: AML checks, transaction limits, reporting

### API Usage Examples

#### Create Account
```bash
curl -X POST http://localhost:3001/api/accounts \
  -H "Content-Type: application/json" \
  -d '{"name": "Checking Account", "type": "asset"}'
```

#### Transfer Money
```bash
curl -X POST http://localhost:3001/api/transfers \
  -H "Content-Type: application/json" \
  -d '{
    "from_account_id": "account-1-id",
    "to_account_id": "account-2-id",
    "amount": 10000,
    "description": "Payment for services",
    "idempotency_key": "unique-key-123"
  }'
```

#### Get Account Balance
```bash
curl http://localhost:3001/api/accounts/account-id/balance
```

#### Generate Daily Report
```bash
curl http://localhost:3001/api/reports/daily/2025-10-01
```

### Running the System

The system is fully functional and can be started with:

```bash
# Install dependencies
npm install

# Run migrations
npm run db:migrate

# Seed with sample data
npm run db:seed

# Start development server
npm run dev

# Run tests
npm test
```

The server will start on http://localhost:3001 with comprehensive API documentation available through the endpoint listings.

## 📚 API Documentation

### OpenAPI Specification

A comprehensive OpenAPI 3.0 specification is available in `openapi.yaml` that documents all API endpoints, request/response schemas, and provides interactive testing capabilities.

#### Using with Swagger VSCode Extension

1. **Install the Swagger Viewer extension** in VSCode:
   - Open VSCode Extensions (Ctrl+Shift+X)
   - Search for "Swagger Viewer" by Arjun G
   - Install the extension

2. **View the API documentation**:
   - Open `openapi.yaml` in VSCode
   - Right-click and select "Preview Swagger" or use Ctrl+Shift+P and type "Preview Swagger"
   - The interactive documentation will open in a new tab

3. **Test the APIs**:
   - Start the development server: `npm run dev`
   - Use the interactive Swagger UI to test all endpoints
   - The base URL is already configured as `http://localhost:3001`

#### Key API Features Documented

- **Complete endpoint coverage**: All 13 API endpoints with detailed descriptions
- **Request/Response schemas**: Full TypeScript-compatible data models
- **Authentication**: Currently no authentication (suitable for development)
- **Error handling**: Standardized error response formats
- **Examples**: Real-world request/response examples for each endpoint
- **Validation rules**: Input validation constraints and formats

#### API Endpoints Overview

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| POST | `/api/accounts` | Create account |
| GET | `/api/accounts` | List all accounts |
| GET | `/api/accounts/{id}` | Get account details |
| GET | `/api/accounts/{id}/balance` | Get account balance |
| GET | `/api/accounts/{id}/activity` | Get account activity |
| POST | `/api/transfers` | Create transfer |
| GET | `/api/transfers/{id}` | Get transaction details |
| POST | `/api/transfers/{id}/settle` | Settle transaction |
| POST | `/api/transfers/{id}/fail` | Fail transaction |
| GET | `/api/transfers/pending` | Get pending transactions |
| GET | `/api/reports/daily/{date}` | Generate daily report |
| GET | `/api/reports/statement/{accountId}` | Get account statement |

#### Money Representation

All monetary amounts in the API are represented as **integers in cents** to avoid floating-point precision issues:
- $10.50 = 1050 cents
- $100.00 = 10000 cents
- $0.01 = 1 cent

#### Response Format

All API responses follow a consistent format:

```json
{
  "success": true,
  "data": { /* response data */ }
}
```

Error responses:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message"
  }
}
```

#### Testing with curl

The OpenAPI documentation includes curl examples, but here are some quick commands:

```bash
# Create an account
curl -X POST http://localhost:3001/api/accounts \
  -H "Content-Type: application/json" \
  -d '{"name": "Test Account", "type": "asset"}'

# Transfer money
curl -X POST http://localhost:3001/api/transfers \
  -H "Content-Type: application/json" \
  -d '{
    "from_account_id": "source-account-id",
    "to_account_id": "dest-account-id",
    "amount": 10000,
    "description": "Test transfer"
  }'
```

### Validating the OpenAPI Specification

You can validate the OpenAPI specification at any time:

```bash
npm run validate-api
```

This will check the YAML syntax, validate the OpenAPI structure, and provide statistics about the API documentation.

### Alternative API Testing Tools

If you prefer other tools, the `openapi.yaml` file is compatible with:
- **Postman**: Import the OpenAPI spec directly
- **Insomnia**: Import as OpenAPI 3.0 specification
- **Swagger Editor**: Copy/paste the YAML content
- **Online Swagger Editor**: https://editor.swagger.io/
