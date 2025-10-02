export enum LogLevel {
  ERROR = 0,
  WARN = 1,
  INFO = 2,
  DEBUG = 3
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: any;
  error?: Error;
}

export class Logger {
  private static instance: Logger;
  private logLevel: LogLevel = LogLevel.INFO;

  private constructor() {
    // Set log level from environment
    const envLevel = process.env.LOG_LEVEL?.toUpperCase();
    switch (envLevel) {
      case 'ERROR':
        this.logLevel = LogLevel.ERROR;
        break;
      case 'WARN':
        this.logLevel = LogLevel.WARN;
        break;
      case 'INFO':
        this.logLevel = LogLevel.INFO;
        break;
      case 'DEBUG':
        this.logLevel = LogLevel.DEBUG;
        break;
    }
  }

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private shouldLog(level: LogLevel): boolean {
    return level <= this.logLevel;
  }

  private formatMessage(level: LogLevel, message: string, context?: any, error?: Error): string {
    const timestamp = new Date().toISOString();
    const levelName = LogLevel[level];
    
    let formatted = `[${timestamp}] ${levelName}: ${message}`;
    
    if (context) {
      formatted += ` | Context: ${JSON.stringify(context)}`;
    }
    
    if (error) {
      formatted += ` | Error: ${error.message}`;
      if (error.stack) {
        formatted += `\nStack: ${error.stack}`;
      }
    }
    
    return formatted;
  }

  private log(level: LogLevel, message: string, context?: any, error?: Error): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const formatted = this.formatMessage(level, message, context, error);
    
    // In production, you might want to send logs to a service like CloudWatch, Datadog, etc.
    // For now, we'll just use console
    switch (level) {
      case LogLevel.ERROR:
        console.error(formatted);
        break;
      case LogLevel.WARN:
        console.warn(formatted);
        break;
      case LogLevel.INFO:
        console.info(formatted);
        break;
      case LogLevel.DEBUG:
        console.debug(formatted);
        break;
    }
  }

  error(message: string, context?: any, error?: Error): void {
    this.log(LogLevel.ERROR, message, context, error);
  }

  warn(message: string, context?: any): void {
    this.log(LogLevel.WARN, message, context);
  }

  info(message: string, context?: any): void {
    this.log(LogLevel.INFO, message, context);
  }

  debug(message: string, context?: any): void {
    this.log(LogLevel.DEBUG, message, context);
  }

  // Convenience method for logging operations
  logOperation(operation: string, context?: any): void {
    this.info(`Operation: ${operation}`, context);
  }

  // Convenience method for logging errors with operation context
  logError(operation: string, error: Error, context?: any): void {
    this.error(`Operation failed: ${operation}`, context, error);
  }
}

// Export singleton instance
export const logger = Logger.getInstance();

// Export error classes for better error handling
export class LedgerError extends Error {
  public readonly code: string;
  public readonly context?: any;

  constructor(code: string, message: string, context?: any) {
    super(message);
    this.name = 'LedgerError';
    this.code = code;
    this.context = context;
  }
}

export class ValidationError extends LedgerError {
  constructor(message: string, context?: any) {
    super('VALIDATION_ERROR', message, context);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends LedgerError {
  constructor(resource: string, id: string) {
    super('NOT_FOUND', `${resource} with id ${id} not found`, { resource, id });
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends LedgerError {
  constructor(message: string, context?: any) {
    super('CONFLICT', message, context);
    this.name = 'ConflictError';
  }
}

export class InternalError extends LedgerError {
  constructor(message: string, context?: any) {
    super('INTERNAL_ERROR', message, context);
    this.name = 'InternalError';
  }
}
