import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { changeOrderStatus, listAllOrders } from '../services/dataAdapter.ts';
import type { Order, OrderStatus } from '../types.ts';
import { formatCurrency, formatDateTime, formatShortDate } from '../utils/format.ts';

interface AdminOrdersScreenProps {
  token: string;
}

const STATUS_OPTIONS: OrderStatus[] = [
  'Pendiente',
  'Confirmado',
  'En preparación',
  'Listo para recoger',
  'Listo para entrega',
  'Entregado',
  'Cancelado',
];

export function AdminOrdersScreen({ token }: AdminOrdersScreenProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState<'Todos' | OrderStatus>('Todos');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const loadOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await listAllOrders(token);
      setOrders(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los pedidos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [token]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filterStatus !== 'Todos' && o.status !== filterStatus) return false;
      if (!q) return true;
      return (
        o.folio.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q)
      );
    });
  }, [orders, filterStatus, search]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setError('');
    try {
      const updated = await changeOrderStatus(token, orderId, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(updated);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado del pedido.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
          Gestión de pedidos
        </h1>
        <p className="mt-1 text-sm text-[#6D4C48]">
          Supervisa órdenes en línea, actualiza su estado de preparación y revisa dedicatorias.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#87515D]/10 border border-[#87515D]/35 text-sm text-[#87515D]"
        >
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F7E4E8]/60 border border-[#EBC5CF] rounded-xl">
          {(['Todos', ...STATUS_OPTIONS] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                filterStatus === st
                  ? 'bg-[#87515D] text-[#FFF9F5]'
                  : 'text-[#6D4C48] hover:text-[#432D2B]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#6D4C48] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar folio o cliente..."
            className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Orders Table */}
        <div className={`${selectedOrder ? 'lg:col-span-8' : 'lg:col-span-12'} rounded-xl bg-white border border-[#EBC5CF] overflow-hidden`}>
          {loading ? (
            <div className="p-8 text-sm text-[#6D4C48]">Cargando pedidos...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6D4C48]">
              No se encontraron pedidos con el filtro seleccionado.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EBC5CF] bg-[#FFF9F5] text-xs text-[#6D4C48]">
                    <th className="py-3 px-4 font-medium">Folio</th>
                    <th className="py-3 px-4 font-medium">Cliente</th>
                    <th className="py-3 px-4 font-medium">Entrega</th>
                    <th className="py-3 px-4 font-medium">Estado</th>
                    <th className="py-3 px-4 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBC5CF]/60">
                  {filtered.map((ord) => (
                    <tr
                      key={ord.id}
                      onClick={() => setSelectedOrder(ord)}
                      className={`cursor-pointer transition-colors ${
                        selectedOrder?.id === ord.id ? 'bg-[#F7E4E8]/55' : 'hover:bg-[#F7E4E8]/25'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#432D2B]">
                        {ord.folio}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#432D2B]">{ord.customerName}</p>
                        <p className="text-xs text-[#6D4C48]">{ord.customerPhone || ord.customerEmail}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6D4C48]">
                        <span className="block">{ord.deliveryType}</span>
                        <span>{formatShortDate(ord.deliveryDate)}</span>
                      </td>
                      <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={ord.status}
                          onChange={(e) => handleStatusChange(ord.id, e.target.value as OrderStatus)}
                          aria-label={`Cambiar estado de ${ord.folio}`}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FFF9F5] border border-[#D8B9A5] text-xs font-medium text-[#432D2B]"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#87515D] tabular-nums">
                        {formatCurrency(ord.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected Order Detail */}
        {selectedOrder && (
          <aside className="lg:col-span-4 rounded-xl bg-white border border-[#87515D]/40 p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-xs font-semibold text-[#87515D]">{selectedOrder.folio}</p>
                <h2 className="font-display text-2xl font-semibold text-[#432D2B]">
                  {selectedOrder.customerName}
                </h2>
                <p className="text-xs text-[#6D4C48]">{formatDateTime(selectedOrder.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Cerrar detalle"
                className="p-1.5 text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1.5 text-[#6D4C48] pt-3 border-t border-[#EBC5CF]">
              <p><strong className="text-[#432D2B]">Teléfono:</strong> {selectedOrder.customerPhone || '—'}</p>
              <p><strong className="text-[#432D2B]">Entrega:</strong> {selectedOrder.deliveryType}</p>
              <p><strong className="text-[#432D2B]">Dirección:</strong> {selectedOrder.deliveryAddress}</p>
              <p><strong className="text-[#432D2B]">Pago:</strong> {selectedOrder.paymentMethod}</p>
              {selectedOrder.notes && (
                <p><strong className="text-[#432D2B]">Notas:</strong> {selectedOrder.notes}</p>
              )}
            </div>

            <div className="pt-3 border-t border-[#EBC5CF] space-y-2 text-sm">
              {selectedOrder.items.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <div>
                    <p className="font-medium text-[#432D2B]">
                      {item.quantity} × {item.productName} ({item.sizeLabel})
                    </p>
                    {item.dedication && (
                      <p className="text-xs text-[#87515D]">
                        Dedicatoria: &ldquo;{item.dedication}&rdquo;
                      </p>
                    )}
                  </div>
                  <span className="tabular-nums font-medium">{formatCurrency(item.subtotal)}</span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#EBC5CF] flex justify-between font-semibold text-[#432D2B]">
              <span>Total</span>
              <span className="text-[#87515D] tabular-nums">{formatCurrency(selectedOrder.total)}</span>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
