import { ArrowRight } from 'lucide-react';
import { BlossomAccent, BowDivider, CakeImage, PearlRow, RibbonBow } from '../components/Motifs.tsx';
import type { Product, ScreenId } from '../types.ts';
import { formatCurrency } from '../utils/format.ts';

interface HomeScreenProps {
  products: Product[];
  onNavigate: (screen: ScreenId) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export function HomeScreen({
  products,
  onNavigate,
  onSelectProduct,
  onQuickAdd,
}: HomeScreenProps) {
  const featured = products.filter((p) => p.featured).slice(0, 3);
  const showcase = featured.length > 0 ? featured : products.slice(0, 3);

  return (
    <main>
      {/* 1. Storefront Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-12 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center py-4 lg:py-8">
            <div className="flex items-center gap-3 text-xs tracking-[0.2em] text-[#87515D] font-medium">
              <RibbonBow className="w-6 h-4 text-[#87515D]" />
              <span>CAKES &amp; SWEET MOMENTS</span>
            </div>

            <h1 className="mt-5 font-display italic text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] text-[#432D2B] text-balance">
              Hecho con dulzura, pensado para ti.
            </h1>

            <p className="mt-5 text-base text-[#6D4C48] leading-relaxed max-w-lg">
              Pastelería artesanal elaborada diariamente con mantequilla europea, fruta fresca de temporada y detalles románticos hechos a mano para acompañar tus momentos más memorables.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#87515D] focus-visible:ring-offset-2"
              >
                <span>Explorar catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('order-history')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#D8B9A5] text-[#6D4C48] text-sm font-medium hover:bg-[#F7E4E8]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mis pedidos
              </button>
            </div>

            <div className="mt-10 pt-6 border-t border-[#EBC5CF]/80 grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="font-display text-xl font-semibold text-[#432D2B]">100% Artesanal</p>
                <p className="text-xs text-[#6D4C48] mt-0.5">Horneado bajo pedido</p>
              </div>
              <div>
                <p className="font-display text-xl font-semibold text-[#432D2B]">Dedicatoria</p>
                <p className="text-xs text-[#6D4C48] mt-0.5">Personalización en betún</p>
              </div>
              <div>
                <p className="font-display text-xl font-semibold text-[#432D2B]">Sin comisiones</p>
                <p className="text-xs text-[#6D4C48] mt-0.5">Entrega o sucursal</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[300px] sm:min-h-[420px] rounded-2xl overflow-hidden border border-[#EBC5CF] bg-[#F7E4E8]/40">
              <CakeImage
                src="/src/assets/images/hero_dulcette_cake_1795486837260.jpg"
                alt="Pastel ceremonial Dulcette de tres pisos con olanes, perlas y lazo rosa"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Featured Collection */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <BowDivider className="mb-10" />

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#87515D] tracking-[0.14em] font-medium">
              <PearlRow />
              <span>Selección de la casa</span>
            </div>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
              Pasteles favoritos del atelier
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#87515D] hover:text-[#6D4C48] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Ver todos los pasteles</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {showcase.map((cake) => {
            const minPrice = Math.min(...cake.sizes.map((s) => s.price));
            return (
              <article
                key={cake.id}
                className="group flex flex-col bg-[#FFF9F5] border border-[#EBC5CF]/80 rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#87515D]/50"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(cake)}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#F7E4E8]/35 cursor-pointer text-left"
                >
                  <CakeImage
                    src={cake.imageUrl}
                    alt={cake.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center gap-2 text-xs text-[#6D4C48]">
                    <span>{cake.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{cake.sizes[0]?.servings || 'Porciones'}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectProduct(cake)}
                    className="mt-1.5 text-left cursor-pointer"
                  >
                    <h3 className="font-display text-2xl font-semibold text-[#432D2B] group-hover:text-[#87515D] transition-colors">
                      {cake.name}
                    </h3>
                  </button>

                  <p className="mt-2 text-sm text-[#6D4C48] line-clamp-2 flex-1">
                    {cake.shortDescription}
                  </p>

                  <div className="mt-5 pt-4 border-t border-[#EBC5CF]/60 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-[#6D4C48] block">Desde</span>
                      <span className="text-base font-semibold text-[#87515D] tabular-nums">
                        {formatCurrency(minPrice)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(cake)}
                        className="px-3 py-2 rounded-lg border border-[#EBC5CF] text-xs font-medium text-[#6D4C48] hover:border-[#87515D] hover:text-[#87515D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Detalle
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickAdd(cake)}
                        className="px-3.5 py-2 rounded-lg bg-[#87515D] text-[#FFF9F5] text-xs font-medium hover:bg-[#6D4C48] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Agregar
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Craftsmanship & Story */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="rounded-2xl bg-[#F7E4E8]/55 border border-[#EBC5CF] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 min-h-[280px]">
            <CakeImage
              src="/src/assets/images/atelier_patisserie_craft_1795486841028.jpg"
              alt="Repostera decorando a mano un pastel artesanal en el taller de Dulcette"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 p-8 sm:p-10 lg:p-12 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs text-[#87515D] tracking-[0.16em] font-medium">
              <BlossomAccent className="w-4 h-4 text-[#87515D]" />
              <span>Nuestro oficio</span>
            </div>

            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold text-[#432D2B] text-balance">
              Ingredientes honestos y decoración con calma
            </h2>

            <p className="mt-4 text-sm sm:text-base text-[#6D4C48] leading-relaxed">
              Cada pastel Dulcette comienza con huevos de libre pastoreo, vainilla natural, frutas seleccionadas cada mañana y betunes suaves que equilibran textura y dulzor. Personalizamos mensajes y detalles florales sin perder la armonía clásica.
            </p>

            <div className="mt-7">
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#87515D] text-sm font-medium text-[#87515D] hover:bg-[#87515D] hover:text-[#FFF9F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ver sabores disponibles
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
