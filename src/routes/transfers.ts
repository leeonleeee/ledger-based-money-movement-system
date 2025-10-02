import { Router, Request, Response } from 'express';
import { TransferService } from '../services';
import { TransferRequest } from '../types';

const router = Router();
const transferService = new TransferService();

// Create transfer
router.post('/', async (req: Request, res: Response) => {
  try {
    const data: TransferRequest = req.body;
    
    // Basic validation
    if (!data.from_account_id || !data.to_account_id || !data.amount) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'from_account_id, to_account_id, and amount are required'
        }
      });
    }

    if (data.amount <= 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Amount must be positive'
        }
      });
    }

    if (data.from_account_id === data.to_account_id) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Cannot transfer to the same account'
        }
      });
    }

    const result = await transferService.transfer(data);
    
    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : 'Unknown error'
      }
    });
  }
});

// Get transaction by ID
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const transaction = await transferService.getTransaction(req.params.id);
    
    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Transaction not found'
        }
      });
    }
    
    res.json({
      success: true,
      data: transaction
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : 'Unknown error'
      }
    });
  }
});

// Settle transaction
router.post('/:id/settle', async (req: Request, res: Response) => {
  try {
    const transaction = await transferService.settleTransaction(req.params.id);
    
    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Transaction not found'
        }
      });
    }
    
    res.json({
      success: true,
      data: transaction
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_OPERATION',
        message: error instanceof Error ? error.message : 'Unknown error'
      }
    });
  }
});

// Fail transaction
router.post('/:id/fail', async (req: Request, res: Response) => {
  try {
    const transaction = await transferService.failTransaction(req.params.id);
    
    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Transaction not found'
        }
      });
    }
    
    res.json({
      success: true,
      data: transaction
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_OPERATION',
        message: error instanceof Error ? error.message : 'Unknown error'
      }
    });
  }
});

// Get pending transactions
router.get('/pending', async (req: Request, res: Response) => {
  try {
    const transactions = await transferService.getPendingTransactions();
    
    res.json({
      success: true,
      data: transactions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : 'Unknown error'
      }
    });
  }
});

export default router;
