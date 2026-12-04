export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogCategory = 'AUTH' | 'STATE' | 'NAVIGATION' | 'ORDER' | 'CATALOG' | 'ADMIN' | 'SYSTEM';

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  category: LogCategory;
  action: string;
  details?: Record<string, unknown>;
  environment: 'development' | 'production';
}

export interface LoggerConfig {
  environment?: 'development' | 'production';
  enableConsoleInProd?: boolean;
  maxHistorySize?: number;
  sink?: {
    debug: (...args: unknown[]) => void;
    info: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
  };
}

function detectEnvironment(): 'development' | 'production' {
  try {
    const metaEnv = (import.meta as unknown as { env?: { PROD?: boolean; MODE?: string } }).env;
    if (metaEnv) {
      if (metaEnv.PROD === true || metaEnv.MODE === 'production') {
        return 'production';
      }
      return 'development';
    }
  } catch {
    // fallback to process.env when running outside Vite
  }

  if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'production') {
    return 'production';
  }
  return 'development';
}

const SENSITIVE_KEYS = new Set(['password', 'token', 'secret', 'authorization', 'pin']);

export function sanitizeLogDetails(
  details?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!details) return undefined;
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export function shouldEmitToConsole(
  level: LogLevel,
  environment: 'development' | 'production',
  enableConsoleInProd = false,
): boolean {
  if (environment === 'development' || enableConsoleInProd) {
    return true;
  }
  // In production, suppress verbose debug/info console output while preserving warn/error
  return level === 'warn' || level === 'error';
}

export function createLogger(initialConfig: LoggerConfig = {}) {
  let environment: 'development' | 'production' =
    initialConfig.environment ?? detectEnvironment();
  let enableConsoleInProd = initialConfig.enableConsoleInProd ?? false;
  const maxHistorySize = initialConfig.maxHistorySize ?? 200;
  let sink = initialConfig.sink ?? console;
  const history: LogEntry[] = [];

  function record(
    level: LogLevel,
    category: LogCategory,
    action: string,
    details?: Record<string, unknown>,
  ): LogEntry {
    const safeDetails = sanitizeLogDetails(details);
    const entry: LogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      category,
      action,
      ...(safeDetails ? { details: safeDetails } : {}),
      environment,
    };

    history.unshift(entry);
    if (history.length > maxHistorySize) {
      history.length = maxHistorySize;
    }

    if (shouldEmitToConsole(level, environment, enableConsoleInProd)) {
      const prefix = `[GrocerFlow][${entry.category}][${entry.level.toUpperCase()}] ${entry.action}`;
      const logFn = sink[level] || sink.info;
      if (safeDetails && Object.keys(safeDetails).length > 0) {
        logFn.call(sink, prefix, safeDetails);
      } else {
        logFn.call(sink, prefix);
      }
    }

    return entry;
  }

  return {
    debug(category: LogCategory, action: string, details?: Record<string, unknown>) {
      return record('debug', category, action, details);
    },
    info(category: LogCategory, action: string, details?: Record<string, unknown>) {
      return record('info', category, action, details);
    },
    warn(category: LogCategory, action: string, details?: Record<string, unknown>) {
      return record('warn', category, action, details);
    },
    error(category: LogCategory, action: string, details?: Record<string, unknown>) {
      return record('error', category, action, details);
    },
    trackAuthEvent(
      action:
        | 'SESSION_RESTORED'
        | 'LOGIN_SUCCESS'
        | 'LOGIN_FAILURE'
        | 'REGISTER_SUCCESS'
        | 'REGISTER_FAILURE'
        | 'LOGOUT',
      details?: Record<string, unknown>,
    ) {
      const isFailure = action.endsWith('_FAILURE');
      return record(isFailure ? 'warn' : 'info', 'AUTH', action, details);
    },
    trackStateTransition(
      category: Exclude<LogCategory, 'AUTH'>,
      action: string,
      details?: Record<string, unknown>,
    ) {
      return record('debug', category, action, details);
    },
    getHistory(): ReadonlyArray<LogEntry> {
      return history;
    },
    clearHistory() {
      history.length = 0;
    },
    configure(nextConfig: LoggerConfig) {
      if (nextConfig.environment) environment = nextConfig.environment;
      if (typeof nextConfig.enableConsoleInProd === 'boolean') {
        enableConsoleInProd = nextConfig.enableConsoleInProd;
      }
      if (nextConfig.sink) sink = nextConfig.sink;
    },
  };
}

export const logger = createLogger();
