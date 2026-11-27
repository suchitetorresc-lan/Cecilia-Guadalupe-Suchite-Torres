import { useEffect, useState, type FormEvent } from 'react';
import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { BowDivider, CakeImage } from '../components/Motifs.tsx';
import { submitOrder } from '../services/dataAdapter.ts';
import type { CartItem, DeliveryType, Order, PaymentMethod, Product, ScreenId, User } from '../types.ts';
import { formatCurrency } from '../utils/format.ts';

interface CartScreenProps {
  items: CartItem[];
  products: Product[];
  user: User | null;
  token: string | null;
  onUpdateQuantity: (key: string, quantity: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
  onOrderCreated: (order: Order) => void;
  onNavigate: (screen: ScreenId) => void;
}

export function CartScreen({
  items,
  products,
  user,
  token,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
  onNavigate,
}: CartScreenProps) {
  const defaultDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('Envío a domicilio');
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [deliveryDate, setDeliveryDate] = useState(defaultDate);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo contra entrega');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setCustomerName((prev) => prev || user.name || '');
    setCustomerPhone((prev) => prev || user.phone || '');
    setDeliveryAddress((prev) => prev || user.address || '');
  }, [user]);

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const shippingFee = deliveryType === 'Envío a domicilio' && subtotal > 0 && subtotal < 900 ? 75 : 0;
  const total = subtotal + shippingFee;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user || !token) {
      onNavigate('login');
      return;
    }

    if (items.length === 0 || items.length > 8) {
      setError('Tu pedido debe incluir entre 1 y 8 líneas de pasteles.');
      return;
    }

    if (deliveryType === 'Envío a domicilio' && deliveryAddress.trim().length < 5) {
      setError('Ingresa una dirección completa para tu envío.');
      return;
    }

    setSubmitting(true);
    try {
      const order = await submitOrder({
        token,
        user,
        customerName: (customerName.trim() || user.name).slice(0, 120),
        customerPhone: (customerPhone.trim() || user.phone).slice(0, 30),
        deliveryType,
        deliveryAddress:
          deliveryType === 'Recoger en sucursal'
            ? 'Sucursal Dulcette Atelier'
            : deliveryAddress.trim().slice(0, 240),
        deliveryDate,
        paymentMethod,
        notes: notes.trim().slice(0, 240),
        cartItems: items.map((i) => ({
          ...i,
          dedication: (i.dedication || '').trim().slice(0, 80),
        })),
        catalogProducts: products,
      });
      onClearCart();
      onOrderCreated(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión al confirmar tu pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-[#FFF9F5] border border-[#EBC5CF] rounded-2xl p-10">
          <ShoppingBag className="w-10 h-10 text-[#87515D]/70 mx-auto" />
          <h1 className="mt-4 font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            Tu carrito está vacío
          </h1>
          <p className="mt-2 text-sm text-[#6D4C48] max-w-md mx-auto">
            Explora nuestra selección artesanal y agrega tu pastel favorito para comenzar tu pedido.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="mt-6 px-6 py-3 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] transition-colors cursor-pointer"
          >
            Explorar catálogo
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div>
        <p className="text-xs tracking-[0.18em] text-[#87515D] font-medium">CARRITO DE COMPRAS</p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-[#432D2B]">
          Revisa tu selección
        </h1>
      </div>

      <BowDivider className="my-7" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Itemized Cart List */}
        <div className="lg:col-span-7 space-y-4">
          {items.map((item) => (
            <div
              key={item.key}
              className="flex flex-col sm:flex-row gap-4 p-4 sm:p-5 rounded-xl bg-[#FFF9F5] border border-[#EBC5CF]"
            >
              <div className="w-full sm:w-28 aspect-[4/3] rounded-lg overflow-hidden bg-[#F7E4E8]/40 shrink-0">
                <CakeImage src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#432D2B]">
                      {item.productName}
                    </h2>
                    <p className="text-xs text-[#6D4C48] mt-0.5">
                      {item.sizeLabel} · {item.servings}
                    </p>
                    {item.dedication && (
                      <p className="text-xs text-[#87515D] mt-1">
                        Dedicatoria: &ldquo;{item.dedication}&rdquo;
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.key)}
                    aria-label={`Eliminar ${item.productName}`}
                    className="p-2 text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="inline-flex items-center border border-[#D8B9A5] rounded-lg bg-white">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.key, item.quantity - 1)}
                      aria-label="Disminuir cantidad"
                      className="w-9 h-9 inline-flex items-center justify-center text-[#6D4C48] hover:bg-[#F7E4E8]/60 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.key, item.quantity + 1)}
                      aria-label="Aumentar cantidad"
                      className="w-9 h-9 inline-flex items-center justify-center text-[#6D4C48] hover:bg-[#F7E4E8]/60 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="text-base font-semibold text-[#87515D] tabular-nums">
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Right: Checkout Details & Summary */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-[#FFF9F5] border border-[#EBC5CF] rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-2xl font-semibold text-[#432D2B]">
            Datos de entrega y pago
          </h2>

          {!user && (
            <div className="p-3.5 rounded-xl bg-[#F7E4E8]/70 border border-[#EBC5CF] text-xs text-[#432D2B]">
              Inicia sesión o regístrate para confirmar tu pedido y guardarlo en tu historial.{' '}
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="font-semibold text-[#87515D] hover:underline cursor-pointer"
              >
                Ir a iniciar sesión
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#87515D]/10 border border-[#87515D]/35 text-xs text-[#87515D]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="chk-name" className="block text-xs font-medium text-[#432D2B] mb-1">
                Nombre quien recibe
              </label>
              <input
                id="chk-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nombre completo"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
              />
            </div>
            <div>
              <label htmlFor="chk-phone" className="block text-xs font-medium text-[#432D2B] mb-1">
                Teléfono de contacto
              </label>
              <input
                id="chk-phone"
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="55 1234 5678"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#432D2B] mb-1.5">Tipo de entrega</span>
            <div className="grid grid-cols-2 gap-2">
              {(['Envío a domicilio', 'Recoger en sucursal'] as DeliveryType[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDeliveryType(opt)}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    deliveryType === opt
                      ? 'border-[#87515D] bg-[#F7E4E8]/80 text-[#87515D]'
                      : 'border-[#EBC5CF] bg-white text-[#6D4C48]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {deliveryType === 'Envío a domicilio' && (
            <div>
              <label htmlFor="chk-address" className="block text-xs font-medium text-[#432D2B] mb-1">
                Dirección de entrega
              </label>
              <input
                id="chk-address"
                type="text"
                required
                maxLength={240}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Calle, número, colonia y referencias"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
              />
              <p className="mt-1 text-[11px] text-[#6D4C48]">
                Envío gratis en pedidos desde {formatCurrency(900)}.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="chk-date" className="block text-xs font-medium text-[#432D2B] mb-1">
                Fecha deseada
              </label>
              <input
                id="chk-date"
                type="date"
                required
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
              />
            </div>

            <div>
              <label htmlFor="chk-payment" className="block text-xs font-medium text-[#432D2B] mb-1">
                Método de pago
              </label>
              <select
                id="chk-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
              >
                <option value="Efectivo contra entrega">Efectivo contra entrega</option>
                <option value="Efectivo al recoger">Efectivo al recoger</option>
                <option value="Transferencia bancaria">Transferencia bancaria</option>
                <option value="Efectivo en tienda">Efectivo en tienda</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="chk-notes" className="block text-xs font-medium text-[#432D2B] mb-1">
              Indicaciones adicionales (opcional)
            </label>
            <textarea
              id="chk-notes"
              rows={2}
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Horario preferente o detalles de entrega"
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
            />
          </div>

          <div className="pt-4 border-t border-[#EBC5CF] space-y-2 text-sm">
            <div className="flex justify-between text-[#6D4C48]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#6D4C48]">
              <span>Envío</span>
              <span className="tabular-nums">
                {shippingFee === 0 ? 'Sin costo' : formatCurrency(shippingFee)}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#432D2B] pt-2 border-t border-[#EBC5CF]/60">
              <span>Total a pagar</span>
              <span className="text-[#87515D] tabular-nums">{formatCurrency(total)}</span>
            </div>
          </div>

          <p className="text-[11px] text-[#6D4C48]">
            Sin cargos por plataforma ni tarjetas bancarias: pagas al recibir o mediante transferencia directa.
          </p>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Confirmando pedido...'
              : user
                ? 'Confirmar pedido'
                : 'Iniciar sesión para confirmar'}
          </button>
        </form>
      </div>
    </main>
  );
}
