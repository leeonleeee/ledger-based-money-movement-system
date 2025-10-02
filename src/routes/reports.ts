import { Router, Request, Response } from 'express';
import { ReportService } from '../services';

const router = Router();
const reportService = new ReportService();

// Generate daily report
router.get('/daily/:date', async (req: Request, res: Response) => {
  try {
    const date = req.params.date;
    
    // Validate date format (YYYY-MM-DD)
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Date must be in YYYY-MM-DD format'
        }
      });
    }

    const report = await reportService.generateDailyReport(date);
    
    res.json({
      success: true,
      data: report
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

// Get account statement
router.get('/statement/:accountId', async (req: Request, res: Response) => {
  try {
    const { accountId } = req.params;
    const { from_date, to_date } = req.query;
    
    if (!from_date || !to_date) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'from_date and to_date query parameters are required'
        }
      });
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(from_date as string) || !dateRegex.test(to_date as string)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dates must be in YYYY-MM-DD format'
        }
      });
    }

    const statement = await reportService.getAccountStatement(
      accountId,
      from_date as string,
      to_date as string
    );
    
    res.json({
      success: true,
      data: statement
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: error.message
        }
      });
    }
    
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
