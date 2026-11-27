import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { fetchReportsSummary } from '../services/dataAdapter.ts';
import type { ReportsSummary } from '../types.ts';
import { downloadCsv, formatCurrency } from '../utils/format.ts';

interface AdminReportsScreenProps {
  token: string;
}

const PERIODS: Array<{ id: ReportsSummary['period']; label: string }> = [
  { id: 'today', label: 'Hoy' },
  { id: '7d', label: 'Últimos 7 días' },
  { id: '30d', label: 'Últimos 30 días' },
  { id: 'all', label: 'Todo el historial' },
];

export function AdminReportsScreen({ token }: AdminReportsScreenProps) {
  const [period, setPeriod] = useState<ReportsSummary['period']>('30d');
  const [report, setReport] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchReportsSummary(token, period)
      .then((summary) => {
        if (!cancelled && summary) {
          setReport(summary);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'No se pudo cargar el reporte de ventas.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, period]);

  const handleExportCsv = () => {
    if (!report) return;
    const rows: Array<Array<string | number>> = [
      ['Ingresos totales', report.totalRevenue],
      ['Ingresos pedidos en línea', report.onlineRevenue],
      ['Ingresos ventas presenciales', report.posRevenue],
      ['Cantidad pedidos en línea', report.onlineOrdersCount],
      ['Cantidad ventas presenciales', report.posSalesCount],
      ['Ticket promedio', report.averageTicket],
      ['', ''],
      ['Pastel más vendido', 'Unidades / Ingresos'],
      ...report.topProducts.map((p) => [`${p.productName} (${p.unitsSold} u.)`, p.revenue]),
    ];
    downloadCsv(`dulcette-reporte-${period}.csv`, ['Concepto', 'Valor'], rows);
  };

  const maxProductRev = report?.topProducts[0]?.revenue || 1;
  const onlinePct =
    report && report.totalRevenue > 0
      ? Math.round((report.onlineRevenue / report.totalRevenue) * 100)
      : 0;
  const posPct = report && report.totalRevenue > 0 ? 100 - onlinePct : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            Reportes de ventas e ingresos
          </h1>
          <p className="mt-1 text-sm text-[#6D4C48]">
            Consolidado gratuito de pedidos en línea y ventas registradas en mostrador.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!report}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#87515D] text-xs font-medium text-[#87515D] hover:bg-[#87515D] hover:text-[#FFF9F5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Exportar CSV</span>
        </button>
      </div>

      {/* Period Filter */}
      <div className="inline-flex flex-wrap gap-1 p-1 bg-[#F7E4E8]/60 border border-[#EBC5CF] rounded-xl">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPeriod(p.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              period === p.id
                ? 'bg-[#87515D] text-[#FFF9F5]'
                : 'text-[#6D4C48] hover:text-[#432D2B]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#87515D]/10 border border-[#87515D]/35 text-sm text-[#87515D]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-10 rounded-xl bg-white border border-[#EBC5CF] text-sm text-[#6D4C48]">
          Calculando reporte...
        </div>
      ) : !report ? (
        <div className="p-10 rounded-xl bg-white border border-[#EBC5CF] text-sm text-[#6D4C48]">
          No hay datos de reporte disponibles.
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
              <p className="text-xs text-[#6D4C48]">Ingresos totales</p>
              <p className="mt-2 text-2xl font-semibold text-[#87515D] tabular-nums">
                {formatCurrency(report.totalRevenue)}
              </p>
            </div>
            <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
              <p className="text-xs text-[#6D4C48]">Pedidos en línea ({report.onlineOrdersCount})</p>
              <p className="mt-2 text-2xl font-semibold text-[#432D2B] tabular-nums">
                {formatCurrency(report.onlineRevenue)}
              </p>
            </div>
            <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
              <p className="text-xs text-[#6D4C48]">Mostrador ({report.posSalesCount})</p>
              <p className="mt-2 text-2xl font-semibold text-[#432D2B] tabular-nums">
                {formatCurrency(report.posRevenue)}
              </p>
            </div>
            <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
              <p className="text-xs text-[#6D4C48]">Ticket promedio</p>
              <p className="mt-2 text-2xl font-semibold text-[#432D2B] tabular-nums">
                {formatCurrency(report.averageTicket)}
              </p>
            </div>
          </div>

          {/* Channel Split */}
          <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
            <div className="flex items-center justify-between text-xs font-medium text-[#432D2B] mb-2">
              <span>Distribución por canal</span>
              <span className="tabular-nums">
                En línea {onlinePct}% · Presencial {posPct}%
              </span>
            </div>
            <div className="h-3 rounded-full overflow-hidden bg-[#F7E4E8] flex">
              <div
                style={{ width: `${onlinePct}%` }}
                className="bg-[#87515D] h-full"
                title={`En línea: ${onlinePct}%`}
              />
              <div
                style={{ width: `${posPct}%` }}
                className="bg-[#D8B9A5] h-full"
                title={`Presencial: ${posPct}%`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Top Products */}
            <section className="lg:col-span-7 p-5 rounded-xl bg-white border border-[#EBC5CF] space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#432D2B]">
                Pasteles más vendidos
              </h2>

              {report.topProducts.length === 0 ? (
                <p className="text-sm text-[#6D4C48]">No hay ventas registradas en este periodo.</p>
              ) : (
                <div className="space-y-3.5">
                  {report.topProducts.map((item) => {
                    const widthPct = Math.max(6, Math.round((item.revenue / maxProductRev) * 100));
                    return (
                      <div key={item.productId} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium text-[#432D2B]">{item.productName}</span>
                          <span className="text-xs text-[#6D4C48] tabular-nums">
                            {item.unitsSold} u. · <strong className="text-[#87515D]">{formatCurrency(item.revenue)}</strong>
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F7E4E8]/70 overflow-hidden">
                          <div style={{ width: `${widthPct}%` }} className="h-full bg-[#87515D] rounded-full" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Payment & Status Breakdown */}
            <section className="lg:col-span-5 space-y-6">
              <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
                <h2 className="font-display text-xl font-semibold text-[#432D2B] mb-3">
                  Ingresos por método de pago
                </h2>
                {report.paymentBreakdown.length === 0 ? (
                  <p className="text-sm text-[#6D4C48]">Sin movimientos en este periodo.</p>
                ) : (
                  <ul className="divide-y divide-[#EBC5CF]/60 text-sm">
                    {report.paymentBreakdown.map((pm) => (
                      <li key={pm.method} className="py-2.5 flex justify-between gap-3">
                        <div>
                          <span className="text-[#432D2B] font-medium">{pm.method}</span>
                          <span className="block text-xs text-[#6D4C48] tabular-nums">{pm.count} operaciones</span>
                        </div>
                        <span className="font-semibold text-[#87515D] tabular-nums">
                          {formatCurrency(pm.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-5 rounded-xl bg-white border border-[#EBC5CF]">
                <h2 className="font-display text-xl font-semibold text-[#432D2B] mb-3">
                  Estado de pedidos en línea
                </h2>
                <ul className="space-y-2 text-sm">
                  {report.statusBreakdown.map((st) => (
                    <li key={st.status} className="flex justify-between">
                      <span className="text-[#6D4C48]">{st.status}</span>
                      <span className="font-semibold text-[#432D2B] tabular-nums">{st.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
