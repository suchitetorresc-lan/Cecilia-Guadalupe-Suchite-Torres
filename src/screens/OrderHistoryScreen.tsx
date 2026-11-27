import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Receipt } from 'lucide-react';
import { BowDivider } from '../components/Motifs.tsx';
import { listMyOrders } from '../services/dataAdapter.ts';
import type { Order, OrderStatus, ScreenId, User } from '../types.ts';
import { formatCurrency, formatDateTime, formatShortDate } from '../utils/format.ts';

interface OrderHistoryScreenProps {
  user: User | null;
  token: string | null;
  onNavigate: (screen: ScreenId) => void;
}

function statusStyle(status: OrderStatus): string {
  switch (status) {
    case 'Entregado':
      return 'text-[#166534] bg-[#DCFCE7]/70 border-[#86EFAC]';
    case 'Listo para recoger':
    case 'Listo para entrega':
      return 'text-[#87515D] bg-[#F7E4E8] border-[#EBC5CF]';
    case 'Confirmado':
    case 'En preparación':
      return 'text-[#92400E] bg-[#FEF3C7]/70 border-[#FDE68A]';
    case 'Cancelado':
      return 'text-[#991B1B] bg-[#FEE2E2]/70 border-[#FCA5A5]';
    default:
      return 'text-[#6D4C48] bg-[#FFF9F5] border-[#D8B9A5]';
  }
}

export function OrderHistoryScreen({ user, token, onNavigate }: OrderHistoryScreenProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !token) return;
    let cancelled = false;
    setLoading(true);
    listMyOrders(token, user.id)
      .then((list) => {
        if (!cancelled) {
          setOrders(list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, token]);

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-[#FFF9F5] border border-[#EBC5CF] rounded-2xl p-10">
          <Receipt className="w-10 h-10 text-[#87515D]/70 mx-auto" />
          <h1 className="mt-4 font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            Historial de pedidos
          </h1>
          <p className="mt-2 text-sm text-[#6D4C48]">
            Inicia sesión para consultar el estado y detalle de tus pedidos realizados en Dulcette.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-6 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium cursor-pointer"
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="px-6 py-2.5 rounded-lg border border-[#D8B9A5] text-[#6D4C48] text-sm font-medium cursor-pointer"
            >
              Crear cuenta
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div>
        <p className="text-xs tracking-[0.18em] text-[#87515D] font-medium">HISTORIAL DE PEDIDOS</p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-[#432D2B]">
          Tus pedidos en Dulcette
        </h1>
        <p className="mt-2 text-sm text-[#6D4C48]">
          Cuenta activa: {user.name} · {user.email}
        </p>
      </div>

      <BowDivider className="my-7" />

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-[#F7E4E8]/40 border border-[#EBC5CF] animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-14 px-6 rounded-2xl border border-[#EBC5CF] bg-[#FFF9F5]">
          <h2 className="font-display text-2xl font-semibold text-[#432D2B]">
            Aún no has realizado pedidos
          </h2>
          <p className="mt-2 text-sm text-[#6D4C48]">
            Cuando confirmes tu primer pastel, aparecerá aquí con su folio y estado de preparación.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="mt-5 px-6 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium cursor-pointer"
          >
            Explorar catálogo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const open = expandedId === order.id;
            return (
              <div
                key={order.id}
                className="rounded-xl bg-[#FFF9F5] border border-[#EBC5CF] overflow-hidden"
              >
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-[#432D2B]">
                        {order.folio}
                      </span>
                      <span className={`text-xs font-medium px-2.5 py-0.5 rounded-md border ${statusStyle(order.status)}`}>
                        {order.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#6D4C48]">
                      Realizado el {formatDateTime(order.createdAt)} · Entrega: {formatShortDate(order.deliveryDate)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-5">
                    <div className="text-left sm:text-right">
                      <span className="text-xs text-[#6D4C48] block">Total</span>
                      <span className="text-base font-semibold text-[#87515D] tabular-nums">
                        {formatCurrency(order.total)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(open ? null : order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#EBC5CF] text-xs font-medium text-[#6D4C48] hover:border-[#87515D] hover:text-[#87515D] cursor-pointer"
                    >
                      <span>{open ? 'Ocultar' : 'Ver detalle'}</span>
                      {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="px-5 pb-5 pt-4 border-t border-[#EBC5CF]/60 bg-[#F7E4E8]/25 text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4 text-xs text-[#6D4C48]">
                      <div>
                        <span className="font-semibold text-[#432D2B]">Entrega:</span> {order.deliveryType} ({order.deliveryAddress})
                      </div>
                      <div>
                        <span className="font-semibold text-[#432D2B]">Pago:</span> {order.paymentMethod}
                      </div>
                    </div>

                    <ul className="space-y-2 border-t border-[#EBC5CF]/50 pt-3">
                      {order.items.map((item, idx) => (
                        <li key={idx} className="flex justify-between gap-4">
                          <div>
                            <span className="font-medium text-[#432D2B]">
                              {item.quantity} × {item.productName} ({item.sizeLabel})
                            </span>
                            {item.dedication && (
                              <span className="block text-xs text-[#87515D]">
                                Dedicatoria: &ldquo;{item.dedication}&rdquo;
                              </span>
                            )}
                          </div>
                          <span className="tabular-nums text-[#432D2B]">
                            {formatCurrency(item.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
