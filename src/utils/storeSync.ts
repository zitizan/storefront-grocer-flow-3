import type { Order, StoreCustomer } from '../types';

export function normalizePhoneKey(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 8 ? digits.slice(-8) : digits;
}

export function formatQatarPhoneDisplay(rawPhone: string): string {
  const key = normalizePhoneKey(rawPhone);
  if (!key) return String(rawPhone || '').trim();
  if (key.length === 8) {
    return `+974 ${key.slice(0, 4)} ${key.slice(4, 8)}`;
  }
  return String(rawPhone || '').trim();
}

export function parseOrderAmountNumeric(total: string): number {
  const parsed = Number.parseFloat(String(total || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Merges local/optimistic orders with authoritative backend/cloud orders
 * without dropping un-synced local orders or reverting server status updates.
 */
export function mergeOrdersLists(localOrders: Order[], remoteOrders: Order[]): Order[] {
  if (remoteOrders.length === 0) return localOrders;
  if (localOrders.length === 0) return remoteOrders;

  const byKey = new Map<string, Order>();
  const keyFor = (o: Order) => o.id || o.orderNo;

  // Seed with local orders first, then overlay remote orders so remote statuses win
  localOrders.forEach((o) => {
    const k = keyFor(o);
    if (k) byKey.set(k, o);
  });

  remoteOrders.forEach((remote) => {
    const existingById = remote.id ? byKey.get(remote.id) : undefined;
    const existingByOrderNo = !existingById && remote.orderNo
      ? Array.from(byKey.values()).find((o) => o.orderNo === remote.orderNo)
      : undefined;
    const match = existingById || existingByOrderNo;
    if (match) {
      const merged: Order = {
        ...match,
        ...remote,
        lineItems:
          remote.lineItems && remote.lineItems.length > 0
            ? remote.lineItems
            : match.lineItems,
      };
      byKey.set(keyFor(merged), merged);
      if (existingByOrderNo && existingByOrderNo.id !== merged.id) {
        byKey.delete(existingByOrderNo.id);
      }
    } else {
      const k = keyFor(remote);
      if (k) byKey.set(k, remote);
    }
  });

  return Array.from(byKey.values());
}

/**
 * Merges local and remote StoreCustomer lists keyed by normalized 8-digit phone,
 * reconciling order counts and spend from the combined order list.
 */
export function mergeStoreCustomersLists(
  localCustomers: StoreCustomer[],
  remoteCustomers: StoreCustomer[],
  orders: Order[],
  deletedPhoneKeys: ReadonlySet<string> = new Set(),
): StoreCustomer[] {
  const byPhone = new Map<string, StoreCustomer>();

  const upsert = (cust: StoreCustomer, preferIncoming: boolean) => {
    const phoneKey = normalizePhoneKey(cust.phone);
    if (!phoneKey || deletedPhoneKeys.has(phoneKey)) return;
    const existing = byPhone.get(phoneKey);
    if (!existing) {
      byPhone.set(phoneKey, { ...cust });
      return;
    }
    byPhone.set(phoneKey, {
      ...(preferIncoming ? existing : cust),
      ...(preferIncoming ? cust : existing),
      id: preferIncoming ? cust.id || existing.id : existing.id || cust.id,
      name: (preferIncoming ? cust.name : existing.name) || existing.name || cust.name,
      status: preferIncoming ? cust.status : existing.status,
      ordersCount: Math.max(existing.ordersCount, cust.ordersCount),
      totalSpentNumeric: Math.max(existing.totalSpentNumeric, cust.totalSpentNumeric),
      lastOrderNo: (preferIncoming ? cust.lastOrderNo : existing.lastOrderNo) || cust.lastOrderNo || existing.lastOrderNo,
      lastActive: (preferIncoming ? cust.lastActive : existing.lastActive) || cust.lastActive || existing.lastActive,
    });
  };

  localCustomers.forEach((c) => upsert(c, false));
  remoteCustomers.forEach((c) => upsert(c, true));

  // Reconcile live order stats from merged orders
  const statsByPhone = new Map<string, { count: number; spent: number; latestOrderNo?: string }>();
  orders.forEach((ord) => {
    const phoneKey = normalizePhoneKey(ord.phone);
    if (!phoneKey) return;
    const cur = statsByPhone.get(phoneKey) || { count: 0, spent: 0 };
    cur.count += 1;
    cur.spent += parseOrderAmountNumeric(ord.total);
    if (!cur.latestOrderNo && ord.orderNo) {
      cur.latestOrderNo = ord.orderNo;
    }
    statsByPhone.set(phoneKey, cur);
  });

  return Array.from(byPhone.entries()).map(([phoneKey, cust]) => {
    const stats = statsByPhone.get(phoneKey);
    if (!stats) return cust;
    return {
      ...cust,
      ordersCount: Math.max(cust.ordersCount, stats.count),
      totalSpentNumeric: Math.max(cust.totalSpentNumeric, stats.spent),
      lastOrderNo: stats.latestOrderNo || cust.lastOrderNo,
    };
  });
}
