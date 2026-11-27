import { CheckCircle2 } from 'lucide-react';
import { BowDivider, RibbonBow } from '../components/Motifs.tsx';
import type { Order, ScreenId } from '../types.ts';
import { formatCurrency, formatShortDate } from '../utils/format.ts';

interface OrderConfirmationScreenProps {
  order: Order | null;
  onNavigate: (screen: ScreenId) => void;
}

export function OrderConfirmationScreen({ order, onNavigate }: OrderConfirmationScreenProps) {
  if (!order) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#432D2B]">
          No hay un pedido reciente para mostrar
        </h1>
        <button
          type="button"
          onClick={() => onNavigate('order-history')}
          className="mt-6 px-6 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium cursor-pointer"
        >
          Ver historial de pedidos
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-[#FFF9F5] border border-[#EBC5CF] rounded-2xl p-6 sm:p-10">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#F7E4E8] text-[#87515D]">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <p className="mt-4 text-xs tracking-[0.16em] text-[#87515D] font-medium">
            PEDIDO CONFIRMADO · <span className="font-mono">{order.folio}</span>
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            ¡Gracias por tu pedido, {order.customerName}!
          </h1>
          <p className="mt-2 text-sm text-[#6D4C48]">
            Hemos registrado tu orden con estado <strong className="text-[#432D2B]">{order.status}</strong>. Comenzaremos a preparar tu pastel con todo cariño.
          </p>
        </div>

        <BowDivider className="my-7" />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div>
            <p className="text-xs text-[#6D4C48]">Entrega</p>
            <p className="mt-1 font-medium text-[#432D2B]">{order.deliveryType}</p>
            <p className="text-[#6D4C48]">{order.deliveryAddress}</p>
            <p className="text-xs text-[#87515D] mt-1">
              Fecha programada: {formatShortDate(order.deliveryDate)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6D4C48]">Método de pago</p>
            <p className="mt-1 font-medium text-[#432D2B]">{order.paymentMethod}</p>
            <p className="text-xs text-[#6D4C48] mt-1">
              {order.paymentMethod === 'Transferencia bancaria'
                ? 'Te confirmaremos los datos bancarios sin comisión al preparar tu pedido.'
                : 'Se liquida directamente al recibir o recoger tu pastel.'}
            </p>
          </div>
        </div>

        <div className="mt-7 pt-6 border-t border-[#EBC5CF]">
          <div className="flex items-center gap-2 mb-3">
            <RibbonBow className="w-5 h-3.5 text-[#87515D]" />
            <h2 className="font-display text-xl font-semibold text-[#432D2B]">Resumen de pasteles</h2>
          </div>

          <ul className="divide-y divide-[#EBC5CF]/60 text-sm">
            {order.items.map((item, idx) => (
              <li key={`${item.productId}-${idx}`} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium text-[#432D2B]">
                    {item.quantity} × {item.productName} ({item.sizeLabel})
                  </p>
                  {item.dedication && (
                    <p className="text-xs text-[#87515D] mt-0.5">
                      Dedicatoria: &ldquo;{item.dedication}&rdquo;
                    </p>
                  )}
                </div>
                <span className="font-semibold text-[#432D2B] tabular-nums">
                  {formatCurrency(item.subtotal)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 pt-4 border-t border-[#EBC5CF] space-y-1.5 text-sm">
            <div className="flex justify-between text-[#6D4C48]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#6D4C48]">
              <span>Envío</span>
              <span className="tabular-nums">
                {order.shippingFee === 0 ? 'Sin costo' : formatCurrency(order.shippingFee)}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#432D2B] pt-2">
              <span>Total</span>
              <span className="text-[#87515D] tabular-nums">{formatCurrency(order.total)}</span>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => onNavigate('order-history')}
            className="px-6 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] transition-colors cursor-pointer"
          >
            Ver mi historial de pedidos
          </button>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="px-6 py-2.5 rounded-lg border border-[#D8B9A5] text-[#6D4C48] text-sm font-medium hover:bg-[#F7E4E8]/50 transition-colors cursor-pointer"
          >
            Seguir explorando
          </button>
        </div>
      </div>
    </main>
  );
}
