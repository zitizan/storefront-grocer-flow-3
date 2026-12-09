import { useMemo, useState } from 'react';
import { SidebarShell } from '../components/SidebarShell';
import { useAppState } from '../context/AppStateContext';
import type { Order, OrderStatus } from '../types';
import { sanitizeWhatsAppPhone } from '../utils/whatsappOrder';

const STATUS_FILTERS: Array<'ALL' | OrderStatus> = [
  'ALL',
  'PENDING_WHATSAPP',
  'CONFIRMED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
];

const KANBAN_COLUMNS: Array<{
  status: OrderStatus;
  titleClass: string;
  countClass: string;
}> = [
  {
    status: 'PENDING_WHATSAPP',
    titleClass: 'text-warning',
    countClass: 'bg-warning-container text-on-warning-container',
  },
  {
    status: 'CONFIRMED',
    titleClass: 'text-light-primary dark:text-dark-primary',
    countClass:
      'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container',
  },
  {
    status: 'OUT_FOR_DELIVERY',
    titleClass: 'text-light-on-surface dark:text-dark-on-surface',
    countClass:
      'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface',
  },
  {
    status: 'DELIVERED',
    titleClass: 'text-success',
    countClass: 'bg-success-container text-on-success-container',
  },
];

function getNextStatusAction(status: OrderStatus): { next: OrderStatus; label: string } | null {
  switch (status) {
    case 'PENDING_WHATSAPP':
      return { next: 'CONFIRMED', label: 'Confirm Order' };
    case 'CONFIRMED':
      return { next: 'OUT_FOR_DELIVERY', label: 'Dispatch for Delivery' };
    case 'OUT_FOR_DELIVERY':
      return { next: 'DELIVERED', label: 'Mark Delivered' };
    case 'CANCELLED':
      return { next: 'PENDING_WHATSAPP', label: 'Reopen Order' };
    case 'DELIVERED':
    default:
      return null;
  }
}

function statusPillClasses(status: OrderStatus): string {
  switch (status) {
    case 'PENDING_WHATSAPP':
      return 'bg-warning-container text-on-warning-container';
    case 'CONFIRMED':
      return 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
    case 'OUT_FOR_DELIVERY':
      return 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface';
    case 'DELIVERED':
      return 'bg-success-container text-on-success-container';
    case 'CANCELLED':
      return 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container';
  }
}

export function OrderManager() {
  const { orders, updateOrderStatus, branding, showToast } = useAppState();
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id ?? '');
  const [chatOrder, setChatOrder] = useState<Order | null>(null);
  const [chatMessage, setChatMessage] = useState('');

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? orders[0],
    [orders, selectedOrderId],
  );

  const visibleColumns = useMemo(() => {
    if (statusFilter === 'CANCELLED') {
      return [
        {
          status: 'CANCELLED' as OrderStatus,
          titleClass: 'text-light-error dark:text-dark-error',
          countClass:
            'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
        },
      ];
    }
    if (statusFilter === 'ALL') {
      const hasCancelled = orders.some((o) => o.status === 'CANCELLED');
      return hasCancelled
        ? [
            ...KANBAN_COLUMNS,
            {
              status: 'CANCELLED' as OrderStatus,
              titleClass: 'text-light-error dark:text-dark-error',
              countClass:
                'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
            },
          ]
        : KANBAN_COLUMNS;
    }
    return KANBAN_COLUMNS.filter((c) => c.status === statusFilter);
  }, [statusFilter, orders]);

  const filteredTableOrders = useMemo(() => {
    if (statusFilter === 'ALL') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const openChatModal = (order: Order) => {
    setChatOrder(order);
    setChatMessage(
      `Hi ${order.customer}, your ${branding.storeName} order ${order.orderNo} (${order.total}) is currently ${order.status}. Reply here if you need any changes!`,
    );
  };

  const nextAction = selectedOrder ? getNextStatusAction(selectedOrder.status) : null;

  return (
    <SidebarShell
      shell="merchant"
      title="Real-Time Order Manager"
      subtitle="Incoming WhatsApp grocery orders, Kanban pipeline & customer chat"
    >
      <main className="flex-1 p-page-margin pb-24 flex flex-col gap-gutter-lg max-w-7xl w-full mx-auto">
        {/* Filter & View Mode Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div
            className="inline-flex flex-wrap rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-xs gap-gutter-xs"
            role="group"
            aria-label="Filter orders by status"
          >
            {STATUS_FILTERS.map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-gutter-sm py-gutter-xs rounded-sm font-mono text-mono-sm transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-xs gap-gutter-xs self-start"
            role="group"
            aria-label="Switch order view"
          >
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md whitespace-nowrap shrink-0 ${
                viewMode === 'kanban'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md whitespace-nowrap shrink-0 ${
                viewMode === 'table'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              Table
            </button>
          </div>
        </div>

        {/* Kanban + Inspector Split */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
          {/* Left 8 Cols: Kanban Pipeline (or Table) */}
          <div className="xl:col-span-8 flex flex-col gap-gutter-md">
            {viewMode === 'kanban' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {visibleColumns.map((col) => {
                  const colOrders = orders.filter((o) => o.status === col.status);
                  return (
                    <section
                      key={col.status}
                      className="bg-light-surface-container-low dark:bg-dark-surface-container rounded-md p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <header className="flex items-center justify-between gap-gutter-sm">
                        <span className={`font-mono text-mono-sm ${col.titleClass}`}>{col.status}</span>
                        <span
                          className={`font-mono text-mono-sm tabular-nums px-gutter-sm py-gutter-xs rounded-full ${col.countClass}`}
                        >
                          {colOrders.length}
                        </span>
                      </header>

                      {colOrders.length === 0 ? (
                        <div className="p-gutter-md rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center">
                          <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            No orders in this stage
                          </span>
                        </div>
                      ) : (
                        colOrders.map((order) => {
                          const isSelected = selectedOrder?.id === order.id;
                          return (
                            <article
                              key={order.id}
                              onClick={() => setSelectedOrderId(order.id)}
                              className={`cursor-pointer bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded p-gutter-md flex flex-col gap-gutter-sm transition-colors duration-state-change ${
                                isSelected
                                  ? 'border border-light-primary dark:border-dark-primary'
                                  : 'border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                                <span
                                  className={`font-mono text-mono-sm break-words ${
                                    isSelected
                                      ? 'text-light-primary dark:text-dark-primary'
                                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                  }`}
                                >
                                  {order.orderNo}
                                </span>
                                <span className="font-title text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface shrink-0">
                                  {order.total}
                                </span>
                              </div>
                              <div className="flex flex-col">
                                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                                  {order.customer}
                                </span>
                                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                  {order.itemsCount} items · {order.channel}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openChatModal(order);
                                }}
                                className={`w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change ${
                                  isSelected
                                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90'
                                    : 'border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                                }`}
                              >
                                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                  chat
                                </span>
                                <span>Chat with Customer</span>
                              </button>
                            </article>
                          );
                        })
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="font-label text-label-md">Order</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="font-label text-label-md">Customer</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="font-label text-label-md">Channel</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="font-label text-label-md">Total</span>
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="font-label text-label-md">Status</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {filteredTableOrders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-gutter-md py-gutter-lg text-center">
                          <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            No orders yet. Incoming WhatsApp and storefront orders will appear here.
                          </span>
                        </td>
                      </tr>
                    ) : (
                      filteredTableOrders.map((order) => (
                        <tr
                          key={order.id}
                          onClick={() => setSelectedOrderId(order.id)}
                          className={`cursor-pointer transition-colors duration-state-change ${
                            selectedOrder?.id === order.id
                              ? 'bg-light-surface-container-low dark:bg-dark-surface-container'
                              : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                          }`}
                        >
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                              {order.orderNo}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-body text-body-md">{order.customer}</span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {order.channel}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-body text-body-md tabular-nums">{order.total}</span>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <span className="font-mono text-mono-sm">{order.status}</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right 4 Cols: Order Details Inspector */}
          {selectedOrder ? (
            <aside className="xl:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex flex-col gap-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary break-words">
                    {selectedOrder.orderNo}
                  </span>
                  <span
                    className={`font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-full ${statusPillClasses(
                      selectedOrder.status,
                    )}`}
                  >
                    {selectedOrder.status}
                  </span>
                </div>
                <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {selectedOrder.customer}
                </h2>
                <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {selectedOrder.phone}
                </p>
              </header>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Delivery Address
                </span>
                <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {selectedOrder.address}
                </p>
              </div>

              {/* Line-by-Line Item Summary */}
              <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Order Line Items
                </span>
                {selectedOrder.lineItems.map((item, idx) => (
                  <div key={`${item.name}-${idx}`} className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {item.name} ({item.variantQty})
                    </span>
                    <span className="font-body text-body-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {item.amount}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Delivery Fee
                  </span>
                  <span className="font-label text-label-md text-success">
                    {selectedOrder.deliveryFee}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Final Total
                  </span>
                  <span className="font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    {selectedOrder.total}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm pt-gutter-sm">
                {nextAction && (
                  <button
                    type="button"
                    onClick={() => {
                      updateOrderStatus(selectedOrder.id, nextAction.next);
                      showToast(`Order ${selectedOrder.orderNo} updated to ${nextAction.next}`);
                    }}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-lg transition-colors duration-state-change"
                  >
                    <span>{nextAction.label}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openChatModal(selectedOrder)}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-lg transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    chat
                  </span>
                  <span>Chat with Customer</span>
                </button>

                {selectedOrder.status !== 'CANCELLED' && selectedOrder.status !== 'DELIVERED' && (
                  <button
                    type="button"
                    onClick={() => {
                      updateOrderStatus(selectedOrder.id, 'CANCELLED');
                      showToast(`Order ${selectedOrder.orderNo} cancelled`);
                    }}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container font-label text-label-md transition-colors duration-state-change"
                  >
                    Cancel Order
                  </button>
                )}
              </div>
            </aside>
          ) : (
            <aside className="xl:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col items-center text-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-display-sm"
                aria-hidden="true"
              >
                receipt_long
              </span>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                No Orders Yet
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Your order desk is empty. Once customers place WhatsApp orders from {branding.storeName}, they will appear here.
              </p>
            </aside>
          )}
        </div>
      </main>

      {/* WhatsApp Customer Dispatch Modal */}
      {chatOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="WhatsApp Customer Chat"
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                  aria-hidden="true"
                >
                  chat
                </span>
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    WhatsApp Message · {chatOrder.customer}
                  </h3>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {chatOrder.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatOrder(null)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <textarea
              rows={4}
              value={chatMessage}
              onChange={(e) => setChatMessage(e.target.value)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
            />

            <div className="flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setChatOrder(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const phone = sanitizeWhatsAppPhone(chatOrder.phone);
                  const anchor = document.createElement('a');
                  anchor.href = `https://wa.me/${phone}?text=${encodeURIComponent(chatMessage)}`;
                  anchor.target = '_blank';
                  anchor.rel = 'noopener noreferrer';
                  anchor.style.display = 'none';
                  document.body.appendChild(anchor);
                  anchor.click();
                  document.body.removeChild(anchor);
                  showToast(`Dispatched WhatsApp update to ${chatOrder.customer}`);
                  setChatOrder(null);
                }}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
              >
                Send WhatsApp Update
              </button>
            </div>
          </div>
        </div>
      )}
    </SidebarShell>
  );
}
