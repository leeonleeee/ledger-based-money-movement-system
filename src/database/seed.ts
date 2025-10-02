import { AccountService, TransferService } from '../services';

export async function seedDatabase(): Promise<void> {
  console.log('Seeding database...');

  try {
    const accountService = new AccountService();
    const transferService = new TransferService();

    // Check if already seeded by looking for existing accounts
    const existingAccounts = await accountService.getAllAccounts();
    if (existingAccounts.length > 0) {
      console.log('Database already seeded, skipping...');
      return;
    }

    // Create sample accounts
    const checkingAccount = await accountService.createAccount({
      name: 'Checking Account',
      type: 'asset'
    });

    const savingsAccount = await accountService.createAccount({
      name: 'Savings Account',
      type: 'asset'
    });

    const revenueAccount = await accountService.createAccount({
      name: 'Revenue Account',
      type: 'revenue'
    });

    const expenseAccount = await accountService.createAccount({
      name: 'Expense Account',
      type: 'expense'
    });

    console.log('Created sample accounts:');
    console.log(`- Checking: ${checkingAccount.id}`);
    console.log(`- Savings: ${savingsAccount.id}`);
    console.log(`- Revenue: ${revenueAccount.id}`);
    console.log(`- Expense: ${expenseAccount.id}`);

    // Create some sample transfers
    const transfer1 = await transferService.transfer({
      from_account_id: revenueAccount.id,
      to_account_id: checkingAccount.id,
      amount: 100000, // $1000.00 in cents
      description: 'Initial deposit',
      idempotency_key: 'seed-transfer-1'
    });

    const transfer2 = await transferService.transfer({
      from_account_id: checkingAccount.id,
      to_account_id: savingsAccount.id,
      amount: 25000, // $250.00 in cents
      description: 'Transfer to savings',
      idempotency_key: 'seed-transfer-2'
    });

    // Settle the first transfer only if it's pending
    if (transfer1.transaction.status === 'pending') {
      await transferService.settleTransaction(transfer1.transaction.id);
    }

    console.log('Created sample transfers:');
    console.log(`- Transfer 1: ${transfer1.transaction.id} (${transfer1.transaction.status === 'pending' ? 'settled' : transfer1.transaction.status})`);
    console.log(`- Transfer 2: ${transfer2.transaction.id} (pending)`);

    console.log('Database seeded successfully');
  } catch (error) {
    console.error('Seeding failed:', error);
    throw error;
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log('Seeding completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Seeding failed:', error);
      process.exit(1);
    });
}