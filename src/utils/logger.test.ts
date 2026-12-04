import test from 'node:test';
import assert from 'node:assert/strict';
import { createLogger, sanitizeLogDetails, shouldEmitToConsole } from './logger';

test('shouldEmitToConsole emits all levels in development and only warn/error in production', () => {
  assert.equal(shouldEmitToConsole('debug', 'development'), true);
  assert.equal(shouldEmitToConsole('info', 'development'), true);
  assert.equal(shouldEmitToConsole('warn', 'development'), true);
  assert.equal(shouldEmitToConsole('error', 'development'), true);

  assert.equal(shouldEmitToConsole('debug', 'production'), false);
  assert.equal(shouldEmitToConsole('info', 'production'), false);
  assert.equal(shouldEmitToConsole('warn', 'production'), true);
  assert.equal(shouldEmitToConsole('error', 'production'), true);
  assert.equal(shouldEmitToConsole('info', 'production', true), true);
});

test('sanitizeLogDetails redacts sensitive fields like password and token', () => {
  const cleaned = sanitizeLogDetails({
    email: 'merchant@dailyessentials.qa',
    password: 'secretPassword123',
    token: 'jwt-abc',
    role: 'MERCHANT',
  });
  assert.deepEqual(cleaned, {
    email: 'merchant@dailyessentials.qa',
    password: '[REDACTED]',
    token: '[REDACTED]',
    role: 'MERCHANT',
  });
});

test('createLogger conditionally logs to sink based on environment and tracks auth and state events', () => {
  const calls: Array<{ level: string; args: unknown[] }> = [];
  const mockSink = {
    debug: (...args: unknown[]) => calls.push({ level: 'debug', args }),
    info: (...args: unknown[]) => calls.push({ level: 'info', args }),
    warn: (...args: unknown[]) => calls.push({ level: 'warn', args }),
    error: (...args: unknown[]) => calls.push({ level: 'error', args }),
  };

  const devLogger = createLogger({ environment: 'development', sink: mockSink });
  devLogger.trackAuthEvent('LOGIN_SUCCESS', {
    email: 'merchant@dailyessentials.qa',
    password: 'my-password',
    role: 'MERCHANT',
  });
  devLogger.trackStateTransition('ORDER', 'ORDER_STATUS_UPDATED', {
    orderId: 'ORD-9042',
    status: 'CONFIRMED',
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].level, 'info');
  assert.equal(calls[1].level, 'debug');
  assert.equal(devLogger.getHistory().length, 2);
  assert.equal(devLogger.getHistory()[1].details?.password, '[REDACTED]');

  // Switch to production mode: debug and info should be recorded in history but silenced on console
  calls.length = 0;
  devLogger.configure({ environment: 'production' });
  devLogger.trackStateTransition('NAVIGATION', 'ROUTE_CHANGED', { from: '/', to: '/store' });
  devLogger.trackAuthEvent('LOGIN_SUCCESS', { email: 'admin@grocerflow.app' });
  devLogger.trackAuthEvent('LOGIN_FAILURE', { email: 'unknown@grocerflow.app', reason: 'Not found' });

  // Only LOGIN_FAILURE (warn) should emit to console in production
  assert.equal(calls.length, 1);
  assert.equal(calls[0].level, 'warn');
  assert.equal(devLogger.getHistory().length, 5);
});
