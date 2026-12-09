import assert from 'node:assert/strict';
import test from 'node:test';
import type { Order, StoreCustomer } from '../types';
import {
  formatQatarPhoneDisplay,
  mergeOrdersLists,
  mergeStoreCustomersLists,
  normalizePhoneKey,
} from './storeSync';

test('normalizePhoneKey and formatQatarPhoneDisplay normalize 8-digit and +974 numbers', () => {
  assert.equal(normalizePhoneKey('+974 5012 3456'), '50123456');
  assert.equal(normalizePhoneKey('50123456'), '50123456');
  assert.equal(formatQatarPhoneDisplay('50123456'), '+974 5012 3456');
});

test('mergeOrdersLists preserves local orders while applying server status updates', () => {
  const local: Order[] = [
    {
      id: 'ord-1',
      orderNo: '#ORD-10:00:00 05-12-2026',
      customer: 'Aisha',
      phone: '+974 5012 3456',
      status: 'PENDING_WHATSAPP',
      total: 'QAR 25.00',
      address: 'Zone 54',
      itemsCount: 1,
      channel: 'WhatsApp',
      deliveryFee: 'QAR 5.00',
      lineItems: [{ name: 'Avocados', variantQty: '1x', amount: 'QAR 20.00' }],
      timestamp: 'Just now',
    },
    {
      id: 'ord-local-only',
      orderNo: '#ORD-10:05:00 05-12-2026',
      customer: 'Aisha',
      phone: '+974 5012 3456',
      status: 'PENDING_WHATSAPP',
      total: 'QAR 15.00',
      address: 'Zone 54',
      itemsCount: 1,
      channel: 'WhatsApp',
      deliveryFee: 'FREE',
      lineItems: [],
      timestamp: 'Just now',
    },
  ];

  const remote: Order[] = [
    {
      id: 'ord-1',
      orderNo: '#ORD-10:00:00 05-12-2026',
      customer: 'Aisha',
      phone: '+974 5012 3456',
      status: 'OUT_FOR_DELIVERY',
      total: 'QAR 25.00',
      address: 'Zone 54',
      itemsCount: 1,
      channel: 'WhatsApp',
      deliveryFee: 'QAR 5.00',
      lineItems: [],
      timestamp: '5 mins ago',
    },
    {
      id: 'ord-remote-only',
      orderNo: '#ORD-09:50:00 05-12-2026',
      customer: 'Tariq',
      phone: '+974 5599 1122',
      status: 'CONFIRMED',
      total: 'QAR 40.00',
      address: 'Zone 10',
      itemsCount: 2,
      channel: 'WhatsApp',
      deliveryFee: 'FREE',
      lineItems: [],
      timestamp: '10 mins ago',
    },
  ];

  const merged = mergeOrdersLists(local, remote);
  assert.equal(merged.length, 3);
  const ord1 = merged.find((o) => o.id === 'ord-1');
  assert.equal(ord1?.status, 'OUT_FOR_DELIVERY');
  assert.equal(ord1?.lineItems?.length, 1);
  assert.ok(merged.some((o) => o.id === 'ord-local-only'));
  assert.ok(merged.some((o) => o.id === 'ord-remote-only'));
});

test('mergeStoreCustomersLists reconciles customer directory with orders and deletions', () => {
  const localCust: StoreCustomer[] = [
    {
      id: 'cust-1',
      name: 'Aisha',
      phone: '+974 5012 3456',
      tenantStore: 'Daily Essentials',
      storeKey: 'daily_essentials',
      status: 'ACTIVE',
      ordersCount: 0,
      totalSpentNumeric: 0,
      lastActive: 'Today',
      createdAt: 'Today',
    },
  ];
  const remoteCust: StoreCustomer[] = [
    {
      id: 'cust-1',
      name: 'Aisha Updated',
      phone: '+974 5012 3456',
      tenantStore: 'Daily Essentials',
      storeKey: 'daily_essentials',
      status: 'DISABLED',
      ordersCount: 1,
      totalSpentNumeric: 25,
      lastOrderNo: '#ORD-10:00:00 05-12-2026',
      lastActive: 'Just now',
      createdAt: 'Today',
    },
    {
      id: 'cust-2',
      name: 'Deleted User',
      phone: '+974 5000 9999',
      tenantStore: 'Daily Essentials',
      storeKey: 'daily_essentials',
      status: 'ACTIVE',
      ordersCount: 0,
      totalSpentNumeric: 0,
      lastActive: 'Today',
      createdAt: 'Today',
    },
  ];
  const orders: Order[] = [
    {
      id: 'ord-1',
      orderNo: '#ORD-10:00:00 05-12-2026',
      customer: 'Aisha Updated',
      phone: '50123456',
      status: 'CONFIRMED',
      total: 'QAR 25.00',
      address: 'Zone 54',
      itemsCount: 1,
      channel: 'WhatsApp',
      deliveryFee: 'FREE',
      lineItems: [],
      timestamp: 'Just now',
    },
  ];

  const merged = mergeStoreCustomersLists(
    localCust,
    remoteCust,
    orders,
    new Set(['50009999']),
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, 'Aisha Updated');
  assert.equal(merged[0].status, 'DISABLED');
  assert.equal(merged[0].ordersCount, 1);
  assert.equal(merged[0].totalSpentNumeric, 25);
});
