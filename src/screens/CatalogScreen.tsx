import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { BowDivider, CakeImage } from '../components/Motifs.tsx';
import type { CakeCategory, Product } from '../types.ts';
import { formatCurrency } from '../utils/format.ts';

interface CatalogScreenProps {
  products: Product[];
  loading: boolean;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

const CATEGORIES: Array<'Todos' | CakeCategory> = ['Todos', 'Clásicos', 'Frutales', 'Chocolate', 'Eventos'];

export function CatalogScreen({
  products,
  loading,
  onSelectProduct,
  onQuickAdd,
}: CatalogScreenProps) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<'Todos' | CakeCategory>('Todos');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeCategory !== 'Todos' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.flavorNotes.toLowerCase().includes(q)
      );
    });

    const minPrice = (p: Product) => Math.min(...p.sizes.map((s) => s.price));
    if (sortBy === 'price-asc') return [...list].sort((a, b) => minPrice(a) - minPrice(b));
    if (sortBy === 'price-desc') return [...list].sort((a, b) => minPrice(b) - minPrice(a));
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, search, activeCategory, sortBy]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-12">
      <div className="max-w-2xl">
        <p className="text-xs tracking-[0.18em] text-[#87515D] font-medium">CATÁLOGO DE PASTELES</p>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl font-semibold text-[#432D2B]">
          Creaciones para cada celebración
        </h1>
        <p className="mt-3 text-sm sm:text-base text-[#6D4C48]">
          Elige tu sabor favorito, selecciona el tamaño ideal y personaliza una dedicatoria escrita a mano en betún.
        </p>
      </div>

      <BowDivider className="my-8" />

      {/* Search, Category Filter & Sort */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F7E4E8]/60 border border-[#EBC5CF] rounded-xl">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#87515D] text-[#FFF9F5]'
                    : 'text-[#6D4C48] hover:text-[#432D2B]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#6D4C48] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar sabor o pastel..."
              aria-label="Buscar sabor o pastel"
              className="w-full pl-10 pr-3.5 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/35 focus:border-[#87515D]"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Ordenar catálogo"
            className="px-3.5 py-2 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
          >
            <option value="featured">Destacados primero</option>
            <option value="price-asc">Precio: menor a mayor</option>
            <option value="price-desc">Precio: mayor a menor</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-xl border border-[#EBC5CF] bg-[#FFF9F5] overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-[#F7E4E8]" />
              <div className="p-5 space-y-3">
                <div className="h-3 w-1/3 bg-[#F7E4E8] rounded" />
                <div className="h-6 w-2/3 bg-[#F7E4E8] rounded" />
                <div className="h-4 w-full bg-[#F7E4E8] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 px-6 rounded-2xl border border-[#EBC5CF] bg-[#F7E4E8]/35">
          <h2 className="font-display text-2xl font-semibold text-[#432D2B]">
            No encontramos pasteles con esa búsqueda
          </h2>
          <p className="mt-2 text-sm text-[#6D4C48]">
            Prueba seleccionando otra categoría o limpiando el filtro de texto.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setActiveCategory('Todos');
            }}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] transition-colors cursor-pointer"
          >
            Mostrar todo el catálogo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {filtered.map((cake) => {
            const minPrice = Math.min(...cake.sizes.map((s) => s.price));
            return (
              <article
                key={cake.id}
                className="group flex flex-col bg-[#FFF9F5] border border-[#EBC5CF]/85 rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#87515D]/50"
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
                    <span>{cake.sizes.length} tamaños</span>
                    {cake.featured && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#87515D] font-medium">Favorito</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectProduct(cake)}
                    className="mt-1.5 text-left cursor-pointer"
                  >
                    <h2 className="font-display text-2xl font-semibold text-[#432D2B] group-hover:text-[#87515D] transition-colors">
                      {cake.name}
                    </h2>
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
                        Ver detalle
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
      )}
    </main>
  );
}
