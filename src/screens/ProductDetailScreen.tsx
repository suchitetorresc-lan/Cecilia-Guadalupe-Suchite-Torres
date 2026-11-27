import { useState } from 'react';
import { ArrowLeft, Check, Minus, Plus, ShoppingBag } from 'lucide-react';
import { BowDivider, CakeImage } from '../components/Motifs.tsx';
import type { Product, ScreenId } from '../types.ts';
import { formatCurrency } from '../utils/format.ts';

interface ProductDetailScreenProps {
  product: Product | null;
  onNavigate: (screen: ScreenId) => void;
  onAddToCart: (params: {
    product: Product;
    sizeLabel: string;
    servings: string;
    unitPrice: number;
    quantity: number;
    dedication: string;
  }) => void;
}

export function ProductDetailScreen({
  product,
  onNavigate,
  onAddToCart,
}: ProductDetailScreenProps) {
  const [selectedSizeIndex, setSelectedSizeIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [dedication, setDedication] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  if (!product) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#432D2B]">
          Selecciona un pastel del catálogo
        </h1>
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className="mt-6 px-6 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium cursor-pointer"
        >
          Ir al catálogo
        </button>
      </main>
    );
  }

  const activeSize = product.sizes[selectedSizeIndex] || product.sizes[0];
  const lineTotal = activeSize.price * quantity;

  const handleAdd = () => {
    onAddToCart({
      product,
      sizeLabel: activeSize.label,
      servings: activeSize.servings,
      unitPrice: activeSize.price,
      quantity,
      dedication: dedication.trim(),
    });
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 pb-28 md:pb-12">
      <button
        type="button"
        onClick={() => onNavigate('catalog')}
        className="inline-flex items-center gap-2 text-sm text-[#6D4C48] hover:text-[#87515D] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Volver al catálogo</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Sticky Image */}
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#EBC5CF] bg-[#F7E4E8]/35">
            <CakeImage
              src={product.imageUrl}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>

          {product.ingredients.length > 0 && (
            <div className="mt-6 p-5 rounded-xl border border-[#EBC5CF]/80 bg-[#FFF9F5]">
              <h2 className="font-display text-xl font-semibold text-[#432D2B]">
                Ingredientes principales
              </h2>
              <p className="mt-2 text-sm text-[#6D4C48]">
                {product.ingredients.join(' · ')}
              </p>
            </div>
          )}
        </div>

        {/* Right Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-[#FFF9F5] border border-[#EBC5CF] rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs text-[#87515D] font-medium">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{product.available ? 'Disponible bajo pedido' : 'No disponible'}</span>
          </div>

          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            {product.name}
          </h1>

          <p className="mt-3 text-2xl font-semibold text-[#87515D] tabular-nums">
            {formatCurrency(activeSize.price)}
          </p>

          <p className="mt-4 text-sm sm:text-base text-[#6D4C48] leading-relaxed">
            {product.description || product.shortDescription}
          </p>

          {product.flavorNotes && (
            <p className="mt-3 text-sm text-[#6D4C48] italic">
              Notas de sabor: {product.flavorNotes}
            </p>
          )}

          <BowDivider className="my-6" />

          {/* Size Selector */}
          <div>
            <span className="block text-sm font-medium text-[#432D2B] mb-2.5">
              Elige el tamaño
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {product.sizes.map((size, idx) => {
                const selected = idx === selectedSizeIndex;
                return (
                  <button
                    key={size.label}
                    type="button"
                    onClick={() => setSelectedSizeIndex(idx)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#87515D] bg-[#F7E4E8]/70'
                        : 'border-[#EBC5CF] bg-white hover:border-[#D8B9A5]'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-[#432D2B]">{size.label}</span>
                    <span className="block text-xs text-[#6D4C48] mt-0.5">{size.servings}</span>
                    <span className="block text-sm font-semibold text-[#87515D] mt-1 tabular-nums">
                      {formatCurrency(size.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dedication */}
          <div className="mt-5">
            <label htmlFor="cake-dedication" className="block text-sm font-medium text-[#432D2B] mb-1.5">
              Dedicatoria en betún (opcional, sin costo)
            </label>
            <input
              id="cake-dedication"
              type="text"
              maxLength={80}
              value={dedication}
              onChange={(e) => setDedication(e.target.value)}
              placeholder="Ej. Feliz cumpleaños Camila"
              className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/35 focus:border-[#87515D]"
            />
          </div>

          {/* Quantity & CTA */}
          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <div className="inline-flex items-center justify-between border border-[#D8B9A5] rounded-lg bg-white px-2 py-1 sm:w-36">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Disminuir cantidad"
                className="w-9 h-9 inline-flex items-center justify-center rounded-md text-[#6D4C48] hover:bg-[#F7E4E8]/60 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-[#432D2B] tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                aria-label="Aumentar cantidad"
                className="w-9 h-9 inline-flex items-center justify-center rounded-md text-[#6D4C48] hover:bg-[#F7E4E8]/60 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAdd}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] transition-colors cursor-pointer"
            >
              {addedFeedback ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Agregado al carrito</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4" />
                  <span>Agregar al carrito · {formatCurrency(lineTotal)}</span>
                </>
              )}
            </button>
          </div>

          {addedFeedback && (
            <div className="mt-4 flex items-center justify-between p-3 rounded-lg bg-[#F7E4E8]/70 border border-[#EBC5CF] text-sm">
              <span className="text-[#432D2B]">Pastel agregado a tu bolsa.</span>
              <button
                type="button"
                onClick={() => onNavigate('cart')}
                className="font-semibold text-[#87515D] hover:underline cursor-pointer"
              >
                Ir al carrito
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Sticky Bottom Buy Bar (<= 15% mobile viewport cap) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FFF9F5]/95 backdrop-blur-sm border-t border-[#EBC5CF] px-4 py-2.5 flex items-center justify-between gap-3">
        <div>
          <span className="text-xs text-[#6D4C48] block">{activeSize.label}</span>
          <span className="text-base font-semibold text-[#87515D] tabular-nums">
            {formatCurrency(lineTotal)}
          </span>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="px-5 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          {addedFeedback ? 'Agregado' : 'Agregar al carrito'}
        </button>
      </div>
    </main>
  );
}
