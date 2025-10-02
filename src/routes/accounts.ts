import { Router, Request, Response } from 'express';
import { AccountService } from '../services';
import { CreateAccountRequest, ApiResponse } from '../types';
import { ValidationError, NotFoundError, logger } from '../utils/logger';

const router = Router();
const accountService = new AccountService();

// Create account
router.post('/', async (req: Request, res: Response) => {
  try {
    const data: CreateAccountRequest = req.body;
    const account = await accountService.createAccount(data);

    res.status(201).json({
      success: true,
      data: account
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      return res.status(400).json({
        success: false,
        error: {
          code: error.code,
          message: error.message
        }
      });
    }

    logger.error('Unexpected error in account creation', { error });
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred'
      }
    });
  }
});

// Get all accounts
router.get('/', async (req: Request, res: Response) => {
  try {
    const accounts = await accountService.getAllAccounts();
    
    res.json({
      success: true,
      data: accounts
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

// Get account by ID
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const account = await accountService.getAccount(req.params.id);
    
    if (!account) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Account not found'
        }
      });
    }
    
    res.json({
      success: true,
      data: account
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

// Get account balance
router.get('/:id/balance', async (req: Request, res: Response) => {
  try {
    const balance = await accountService.getAccountBalance(req.params.id);
    
    if (!balance) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Account not found'
        }
      });
    }
    
    res.json({
      success: true,
      data: balance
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

// Get account activity
router.get('/:id/activity', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;
    
    const activity = await accountService.getAccountActivity(req.params.id, limit, offset);
    
    res.json({
      success: true,
      data: activity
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
