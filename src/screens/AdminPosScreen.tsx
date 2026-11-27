import { useEffect, useState, type FormEvent } from 'react';
import { Check, Minus, Plus, Trash2 } from 'lucide-react';
import { CakeImage } from '../components/Motifs.tsx';
import { listSales, submitInPersonSale } from '../services/dataAdapter.ts';
import type { InPersonSale, Product } from '../types.ts';
import { formatCurrency, formatDateTime } from '../utils/format.ts';

interface AdminPosScreenProps {
  token: string;
  adminName: string;
  products: Product[];
}

interface PosTicketItem {
  key: string;
  productId: string;
  productName: string;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
}

export function AdminPosScreen({ token, adminName, products }: AdminPosScreenProps) {
  const [ticket, setTicket] = useState<PosTicketItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Efectivo' | 'Transferencia'>('Efectivo');
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [sales, setSales] = useState<InPersonSale[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lastSuccessFolio, setLastSuccessFolio] = useState('');

  const loadSales = async () => {
    try {
      const list = await listSales(token);
      setSales(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar el historial de ventas.'
      );
    }
  };

  useEffect(() => {
    loadSales();
  }, [token]);

  const addToTicket = (product: Product, sizeLabel: string, unitPrice: number) => {
    const key = `${product.id}::${sizeLabel}`;
    setTicket((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        if (existing.quantity >= 100) return prev;
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
      }
      if (prev.length >= 10) {
        setError('Puedes agregar hasta 10 líneas distintas por ticket.');
        return prev;
      }
      setError('');
      return [
        ...prev,
        {
          key,
          productId: product.id,
          productName: product.name,
          sizeLabel,
          unitPrice,
          quantity: 1,
        },
      ];
    });
    setLastSuccessFolio('');
  };

  const subtotal = ticket.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const safeDiscount = Math.max(0, Math.min(subtotal, Math.round(discount)));
  const total = subtotal - safeDiscount;

  const handleRegisterSale = async (e: FormEvent) => {
    e.preventDefault();
    if (ticket.length === 0 || ticket.length > 10) {
      setError('Agrega entre 1 y 10 líneas de pasteles al ticket de mostrador.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const sale = await submitInPersonSale({
        token,
        adminName,
        customerName: (customerName.trim() || 'Público general').slice(0, 120),
        paymentMethod,
        discount: safeDiscount,
        notes: notes.trim().slice(0, 200),
        items: ticket.map((t) => ({
          productId: t.productId,
          sizeLabel: t.sizeLabel,
          quantity: t.quantity,
        })),
        catalogProducts: products,
      });
      setTicket([]);
      setCustomerName('');
      setDiscount(0);
      setNotes('');
      setLastSuccessFolio(sale.folio);
      await loadSales();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión al registrar la venta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
          Registro de ventas presenciales
        </h1>
        <p className="mt-1 text-sm text-[#6D4C48]">
          Registra ventas en mostrador y sincronízalas automáticamente con los reportes de ingresos.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Product Quick Selector */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {products.map((product) => (
            <div
              key={product.id}
              className="rounded-xl bg-white border border-[#EBC5CF] overflow-hidden flex flex-col"
            >
              <div className="flex items-center gap-3 p-3.5 border-b border-[#EBC5CF]/60">
                <div className="w-16 aspect-[4/3] rounded-md overflow-hidden shrink-0">
                  <CakeImage src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#6D4C48]">{product.category}</p>
                  <h2 className="font-display text-lg font-semibold text-[#432D2B] truncate">
                    {product.name}
                  </h2>
                </div>
              </div>

              <div className="p-3.5 space-y-2">
                {product.sizes.map((size) => (
                  <button
                    key={size.label}
                    type="button"
                    onClick={() => addToTicket(product, size.label, size.price)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[#EBC5CF] bg-[#FFF9F5] hover:border-[#87515D] hover:bg-[#F7E4E8]/50 text-xs transition-colors cursor-pointer"
                  >
                    <span className="font-medium text-[#432D2B]">{size.label}</span>
                    <span className="font-semibold text-[#87515D] tabular-nums">
                      + {formatCurrency(size.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Right: Ticket Builder */}
        <form
          onSubmit={handleRegisterSale}
          className="lg:col-span-5 rounded-2xl bg-white border border-[#EBC5CF] p-5 sm:p-6 space-y-4 lg:sticky lg:top-6"
        >
          <h2 className="font-display text-2xl font-semibold text-[#432D2B]">Ticket de mostrador</h2>

          {lastSuccessFolio && (
            <div className="p-3 rounded-lg bg-[#DCFCE7]/70 border border-[#86EFAC] text-xs text-[#166534] flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>Venta <strong className="font-mono">{lastSuccessFolio}</strong> registrada correctamente.</span>
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#87515D]/10 border border-[#87515D]/35 text-xs text-[#87515D]">
              {error}
            </div>
          )}

          {ticket.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6D4C48] border border-dashed border-[#EBC5CF] rounded-xl">
              Selecciona uno o más pasteles de la izquierda para armar el ticket.
            </div>
          ) : (
            <ul className="divide-y divide-[#EBC5CF]/60 max-h-60 overflow-y-auto pr-1">
              {ticket.map((item) => (
                <li key={item.key} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-[#432D2B] truncate">{item.productName}</p>
                    <p className="text-xs text-[#6D4C48]">{item.sizeLabel}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setTicket((prev) =>
                          prev
                            .map((i) => (i.key === item.key ? { ...i, quantity: i.quantity - 1 } : i))
                            .filter((i) => i.quantity > 0)
                        )
                      }
                      aria-label="Disminuir"
                      className="w-7 h-7 rounded border border-[#D8B9A5] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-semibold tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setTicket((prev) =>
                          prev.map((i) =>
                            i.key === item.key ? { ...i, quantity: Math.min(100, i.quantity + 1) } : i
                          )
                        )
                      }
                      aria-label="Aumentar"
                      className="w-7 h-7 rounded border border-[#D8B9A5] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <span className="w-16 text-right font-semibold text-[#87515D] tabular-nums text-xs">
                      {formatCurrency(item.unitPrice * item.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTicket((prev) => prev.filter((i) => i.key !== item.key))}
                      aria-label="Quitar"
                      className="p-1 text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EBC5CF]">
            <div>
              <label htmlFor="pos-client" className="block text-xs font-medium text-[#432D2B] mb-1">
                Cliente (opcional)
              </label>
              <input
                id="pos-client"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Público general"
                className="w-full px-3 py-2 rounded-lg border border-[#D8B9A5] text-sm"
              />
            </div>
            <div>
              <label htmlFor="pos-pay" className="block text-xs font-medium text-[#432D2B] mb-1">
                Método de pago
              </label>
              <select
                id="pos-pay"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as 'Efectivo' | 'Transferencia')}
                className="w-full px-3 py-2 rounded-lg border border-[#D8B9A5] text-sm"
              >
                <option value="Efectivo">Efectivo</option>
                <option value="Transferencia">Transferencia</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pos-discount" className="block text-xs font-medium text-[#432D2B] mb-1">
                Descuento ($)
              </label>
              <input
                id="pos-discount"
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-lg border border-[#D8B9A5] text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="pos-notes" className="block text-xs font-medium text-[#432D2B] mb-1">
                Notas
              </label>
              <input
                id="pos-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 rounded-lg border border-[#D8B9A5] text-sm"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#EBC5CF] space-y-1.5 text-sm">
            <div className="flex justify-between text-[#6D4C48]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            {safeDiscount > 0 && (
              <div className="flex justify-between text-[#6D4C48]">
                <span>Descuento</span>
                <span className="tabular-nums">-{formatCurrency(safeDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold text-[#432D2B]">
              <span>Total cobrado</span>
              <span className="text-[#87515D] tabular-nums">{formatCurrency(total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || ticket.length === 0}
            className="w-full py-3 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Registrando...' : 'Registrar venta presencial'}
          </button>
        </form>
      </div>

      {/* History Table */}
      <section className="rounded-xl bg-white border border-[#EBC5CF] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EBC5CF]">
          <h2 className="font-display text-xl font-semibold text-[#432D2B]">
            Historial de ventas presenciales
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EBC5CF] bg-[#FFF9F5] text-xs text-[#6D4C48]">
                <th className="py-2.5 px-4 font-medium">Folio</th>
                <th className="py-2.5 px-4 font-medium">Cliente</th>
                <th className="py-2.5 px-4 font-medium">Detalle</th>
                <th className="py-2.5 px-4 font-medium">Pago</th>
                <th className="py-2.5 px-4 font-medium">Fecha</th>
                <th className="py-2.5 px-4 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBC5CF]/50">
              {sales.map((sale) => (
                <tr key={sale.id}>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#432D2B]">{sale.folio}</td>
                  <td className="py-3 px-4 text-[#432D2B]">{sale.customerName}</td>
                  <td className="py-3 px-4 text-xs text-[#6D4C48]">
                    {sale.items.map((i) => `${i.quantity}× ${i.productName} (${i.sizeLabel})`).join(', ')}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#6D4C48]">{sale.paymentMethod}</td>
                  <td className="py-3 px-4 text-xs text-[#6D4C48]">{formatDateTime(sale.createdAt)}</td>
                  <td className="py-3 px-4 text-right font-semibold text-[#87515D] tabular-nums">
                    {formatCurrency(sale.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
