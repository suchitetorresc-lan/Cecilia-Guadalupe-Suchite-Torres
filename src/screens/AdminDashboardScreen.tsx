import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  fetchReportsSummary,
  listAllOrders,
  listSales,
} from '../services/dataAdapter.ts';
import type { InPersonSale, Order, Product, ReportsSummary, ScreenId } from '../types.ts';
import { formatCurrency, formatDateTime } from '../utils/format.ts';

interface AdminDashboardScreenProps {
  token: string;
  products: Product[];
  onNavigate: (screen: ScreenId) => void;
}

export function AdminDashboardScreen({ token, products, onNavigate }: AdminDashboardScreenProps) {
  const [report, setReport] = useState<ReportsSummary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sales, setSales] = useState<InPersonSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([
      fetchReportsSummary(token, '30d'),
      listAllOrders(token),
      listSales(token),
    ])
      .then(([repData, ordData, salData]) => {
        if (cancelled) return;
        if (repData) setReport(repData);
        setOrders(ordData);
        setSales(salData);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los datos del panel de administración.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const activeOrders = orders.filter((o) => o.status !== 'Entregado' && o.status !== 'Cancelado');

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            Panel de administración
          </h1>
          <p className="mt-1 text-sm text-[#6D4C48]">
            Resumen operativo de pedidos en línea, ventas de mostrador y catálogo de Dulcette.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('admin-pos')}
            className="px-4 py-2 rounded-lg bg-[#87515D] text-[#FFF9F5] text-xs font-medium hover:bg-[#6D4C48] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Nueva venta presencial
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin-products')}
            className="px-4 py-2 rounded-lg border border-[#D8B9A5] bg-white text-[#6D4C48] text-xs font-medium hover:border-[#87515D] hover:text-[#87515D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Administrar pasteles
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#87515D]/10 border border-[#87515D]/35 text-sm text-[#87515D]"
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
          <p className="text-xs text-[#6D4C48]">Ingresos (últimos 30 días)</p>
          <p className="mt-2 text-2xl font-semibold text-[#432D2B] tabular-nums">
            {loading || !report ? '—' : formatCurrency(report.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#87515D] tabular-nums">
            {report ? `${report.onlineOrdersCount + report.posSalesCount} operaciones` : 'Cargando...'}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
          <p className="text-xs text-[#6D4C48]">Pedidos activos</p>
          <p className="mt-2 text-2xl font-semibold text-[#432D2B] tabular-nums">
            {loading ? '—' : activeOrders.length}
          </p>
          <p className="mt-1 text-xs text-[#6D4C48]">Pendientes o en preparación</p>
        </div>

        <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
          <p className="text-xs text-[#6D4C48]">Ventas presenciales</p>
          <p className="mt-2 text-2xl font-semibold text-[#432D2B] tabular-nums">
            {loading ? '—' : sales.length}
          </p>
          <p className="mt-1 text-xs text-[#6D4C48] tabular-nums">
            {report ? formatCurrency(report.posRevenue) : '—'} en mostrador
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
          <p className="text-xs text-[#6D4C48]">Pasteles en catálogo</p>
          <p className="mt-2 text-2xl font-semibold text-[#432D2B] tabular-nums">
            {products.length}
          </p>
          <p className="mt-1 text-xs text-[#6D4C48] tabular-nums">
            {products.filter((p) => p.available).length} disponibles
          </p>
        </div>
      </div>

      {/* Two-Column Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Online Orders */}
        <section className="lg:col-span-7 rounded-xl bg-white border border-[#EBC5CF] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EBC5CF]/70 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[#432D2B]">
              Pedidos recientes en línea
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('admin-orders')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#87515D] hover:underline cursor-pointer"
            >
              <span>Ver todos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="p-6 text-sm text-[#6D4C48]">No hay pedidos registrados todavía.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EBC5CF]/60 text-xs text-[#6D4C48] bg-[#FFF9F5]">
                    <th className="py-2.5 px-4 font-medium">Folio</th>
                    <th className="py-2.5 px-4 font-medium">Cliente</th>
                    <th className="py-2.5 px-4 font-medium">Estado</th>
                    <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBC5CF]/50">
                  {orders.slice(0, 5).map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#F7E4E8]/25">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#432D2B]">
                        {ord.folio}
                      </td>
                      <td className="py-3 px-4">
                        <span className="block font-medium text-[#432D2B]">{ord.customerName}</span>
                        <span className="block text-xs text-[#6D4C48]">{ord.deliveryType}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6D4C48]">{ord.status}</td>
                      <td className="py-3 px-4 text-right font-semibold text-[#87515D] tabular-nums">
                        {formatCurrency(ord.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent In-Person Sales */}
        <section className="lg:col-span-5 rounded-xl bg-white border border-[#EBC5CF] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EBC5CF]/70 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[#432D2B]">
              Últimas ventas en tienda
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('admin-pos')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#87515D] hover:underline cursor-pointer"
            >
              <span>Ir a caja</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {sales.length === 0 ? (
            <div className="p-6 text-sm text-[#6D4C48]">No hay ventas presenciales registradas.</div>
          ) : (
            <ul className="divide-y divide-[#EBC5CF]/50">
              {sales.slice(0, 5).map((sale) => (
                <li key={sale.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#432D2B] truncate">
                      <span className="font-mono text-xs text-[#87515D] mr-2">{sale.folio}</span>
                      {sale.customerName}
                    </p>
                    <p className="text-xs text-[#6D4C48] mt-0.5">
                      {sale.paymentMethod} · {formatDateTime(sale.createdAt)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[#432D2B] tabular-nums shrink-0">
                    {formatCurrency(sale.total)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
