import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlatformUser } from '../types';
import {
  findPlatformUserByIdentifier,
  formatLoginPhone,
  isValidEmailAddress,
  normalizeLoginEmail,
  normalizeLoginPhone,
  validateCredentialInput,
} from './authCredentials';

const SAMPLE_USERS: PlatformUser[] = [
  {
    id: 'usr-1',
    name: 'Amina Khalid',
    email: 'amina@grocerflow.app',
    phone: '+974 5000 0001',
    role: 'SUPER_ADMIN',
    tenantStore: 'Global Platform',
    lastActive: 'Active',
    status: 'ACTIVE',
  },
  {
    id: 'usr-2',
    name: 'Tariq Mansour',
    email: 'tariq@dailyessentials.com',
    phone: '+974 5555 0101',
    role: 'MERCHANT',
    tenantStore: 'Daily Essentials',
    lastActive: 'Active',
    status: 'ACTIVE',
  },
];

test('normalizeLoginEmail and isValidEmailAddress validate emails cleanly', () => {
  assert.equal(normalizeLoginEmail('  Tariq@DailyEssentials.com '), 'tariq@dailyessentials.com');
  assert.equal(isValidEmailAddress('tariq@dailyessentials.com'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
});

test('normalizeLoginPhone and formatLoginPhone normalize 8-digit and +974 numbers', () => {
  assert.equal(normalizeLoginPhone('+974 5555 0101'), '55550101');
  assert.equal(normalizeLoginPhone('55550101'), '55550101');
  assert.equal(formatLoginPhone('55550101'), '+974 5555 0101');
  assert.equal(formatLoginPhone('97450000001'), '+974 5000 0001');
});

test('findPlatformUserByIdentifier resolves accounts by email or mobile number', () => {
  const byEmail = findPlatformUserByIdentifier(
    SAMPLE_USERS,
    'AMINA@GROCERFLOW.APP',
    'email',
  );
  assert.equal(byEmail?.id, 'usr-1');

  const byLocalMobile = findPlatformUserByIdentifier(SAMPLE_USERS, '55550101', 'mobile');
  assert.equal(byLocalMobile?.id, 'usr-2');

  const byFormattedMobile = findPlatformUserByIdentifier(
    SAMPLE_USERS,
    '+974 5000-0001',
    'mobile',
  );
  assert.equal(byFormattedMobile?.id, 'usr-1');

  const autoDetectMobile = findPlatformUserByIdentifier(SAMPLE_USERS, '5555 0101');
  assert.equal(autoDetectMobile?.id, 'usr-2');
});

test('validateCredentialInput validates email+password and mobile+password inputs', () => {
  assert.deepEqual(
    validateCredentialInput({
      method: 'email',
      email: 'merchant@store.com',
      password: 'secret',
    }),
    { ok: true },
  );

  assert.equal(
    validateCredentialInput({
      method: 'email',
      email: 'invalid-email',
      password: 'secret',
    }).ok,
    false,
  );

  assert.deepEqual(
    validateCredentialInput({
      method: 'mobile',
      phone: '+974 5555 0101',
      password: 'secret',
    }),
    { ok: true },
  );

  assert.equal(
    validateCredentialInput({
      method: 'mobile',
      phone: '123',
      password: 'secret',
    }).ok,
    false,
  );
});
