import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Database, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { CatalogMigrationPanel } from '../components/CatalogMigrationPanel.tsx';
import { CakeImage } from '../components/Motifs.tsx';
import {
  removeProduct,
  saveProduct,
  toggleProductAvailability,
} from '../services/dataAdapter.ts';
import type { CakeCategory, Product, ProductSize } from '../types.ts';
import { formatCurrency, isSafeDisplayUrl } from '../utils/format.ts';

interface AdminProductsScreenProps {
  token: string;
  products: Product[];
  onRefreshProducts: () => Promise<void>;
}

const GALLERY_PRESETS = [
  { label: 'Fresa & Chantilly', url: '/src/assets/images/cake_fresa_chantilly_1795486837445.jpg' },
  { label: 'Rosa & Frambuesa', url: '/src/assets/images/cake_frambuesa_rosa_1795486838700.jpg' },
  { label: 'Vainilla & Perlas', url: '/src/assets/images/cake_vainilla_perlas_1795486839910.jpg' },
  { label: 'Cacao & Avellana', url: '/src/assets/images/cake_chocolate_avellana_1795486838601.jpg' },
  { label: 'Limón & Manzanilla', url: '/src/assets/images/cake_limon_lavanda_1795486840077.jpg' },
  { label: 'Ceremonia Tres Pisos', url: '/src/assets/images/hero_dulcette_cake_1795486837260.jpg' },
];

const CATEGORIES: CakeCategory[] = ['Clásicos', 'Frutales', 'Chocolate', 'Eventos'];

export function AdminProductsScreen({
  token,
  products,
  onRefreshProducts,
}: AdminProductsScreenProps) {
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showMigration, setShowMigration] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<CakeCategory>('Clásicos');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [flavorNotes, setFlavorNotes] = useState('');
  const [ingredientsText, setIngredientsText] = useState('');
  const [imageUrl, setImageUrl] = useState(GALLERY_PRESETS[0].url);
  const [featured, setFeatured] = useState(false);
  const [available, setAvailable] = useState(true);
  const [sizes, setSizes] = useState<ProductSize[]>([
    { label: 'Chico', servings: '8 – 10 porciones', price: 540 },
    { label: 'Mediano', servings: '14 – 18 porciones', price: 780 },
  ]);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditingProduct(null);
    setName('');
    setCategory('Clásicos');
    setShortDescription('');
    setDescription('');
    setFlavorNotes('');
    setIngredientsText('');
    setImageUrl(GALLERY_PRESETS[0].url);
    setFeatured(false);
    setAvailable(true);
    setSizes([
      { label: 'Chico', servings: '8 – 10 porciones', price: 540 },
      { label: 'Mediano', servings: '14 – 18 porciones', price: 780 },
    ]);
    setError('');
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setCategory(p.category);
    setShortDescription(p.shortDescription);
    setDescription(p.description);
    setFlavorNotes(p.flavorNotes);
    setIngredientsText(p.ingredients.join(', '));
    setImageUrl(p.imageUrl);
    setFeatured(p.featured);
    setAvailable(p.available);
    setSizes(p.sizes.map((s) => ({ ...s })));
    setError('');
    setShowForm(true);
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Solo se permiten imágenes PNG, JPG o WEBP.');
      return;
    }
    if (file.size > 500_000) {
      setError('La imagen debe pesar menos de 500 KB para cumplir el límite de Firestore.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (reader.result.length > 700_000) {
          setError('La imagen codificada supera el límite permitido de Firestore (700 KB).');
          return;
        }
        setError('');
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedIngredients = ingredientsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (parsedIngredients.length > 15) {
      setError('Puedes agregar máximo 15 ingredientes.');
      return;
    }
    if (parsedIngredients.some((ing) => ing.length > 60)) {
      setError('Cada ingrediente debe tener máximo 60 caracteres.');
      return;
    }
    if (!isSafeDisplayUrl(imageUrl)) {
      setError(
        'La imagen debe ser de la galería, una URL https:// válida o un archivo PNG/JPG/WEBP menor a 500 KB.'
      );
      return;
    }
    if (sizes.length < 1 || sizes.length > 6) {
      setError('Debes definir entre 1 y 6 tamaños para el pastel.');
      return;
    }

    const seenLabels = new Set<string>();
    for (const s of sizes) {
      const label = s.label.trim();
      if (!label || seenLabels.has(label)) {
        setError('Cada tamaño debe tener una etiqueta única.');
        return;
      }
      seenLabels.add(label);
      if (!Number.isFinite(Number(s.price)) || Number(s.price) <= 0 || Number(s.price) > 100_000) {
        setError('Cada tamaño debe tener un precio válido entre 1 y 100,000.');
        return;
      }
    }

    setSaving(true);
    try {
      await saveProduct({
        token,
        editingProduct,
        payload: {
          name: name.trim().slice(0, 120),
          category,
          shortDescription: shortDescription.trim().slice(0, 240),
          description: description.trim().slice(0, 1500),
          flavorNotes: flavorNotes.trim().slice(0, 240),
          ingredients: parsedIngredients,
          imageUrl: imageUrl.trim(),
          featured,
          available,
          sizes: sizes.map((s) => ({
            label: s.label.trim().slice(0, 50),
            servings: (s.servings || '').trim().slice(0, 60) || 'Porciones estándar',
            price: Math.round(Number(s.price)),
          })),
        },
      });
      await onRefreshProducts();
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión al guardar.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (product: Product) => {
    try {
      await toggleProductAvailability(token, product);
      await onRefreshProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la disponibilidad.');
    }
  };

  const handleDelete = async (product: Product) => {
    try {
      await removeProduct(token, product.id);
      await onRefreshProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el pastel.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            Gestión de productos
          </h1>
          <p className="mt-1 text-sm text-[#6D4C48]">
            Administra pasteles, tamaños, precios, disponibilidad e imágenes del catálogo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowMigration((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D8B9A5] bg-white text-[#6D4C48] text-sm font-medium hover:border-[#87515D] hover:text-[#87515D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            <span>Migración a Firestore</span>
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo pastel</span>
          </button>
        </div>
      </div>

      {showMigration && (
        <CatalogMigrationPanel
          token={token}
          onClose={() => setShowMigration(false)}
          onMigrationCompleted={onRefreshProducts}
        />
      )}

      {!showForm && error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#87515D]/10 border border-[#87515D]/35 text-sm text-[#87515D]"
        >
          {error}
        </div>
      )}

      {/* Create / Edit Modal Drawer */}
      {showForm && (
        <div className="rounded-2xl bg-white border border-[#87515D]/40 p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#432D2B]">
              {editingProduct ? `Editar: ${editingProduct.name}` : 'Agregar nuevo pastel'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Cerrar formulario"
              className="p-2 text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#87515D]/10 border border-[#87515D]/35 text-xs text-[#87515D]">
              {error}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prod-name" className="block text-xs font-medium text-[#432D2B] mb-1">
                  Nombre del pastel
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Pastel Tres Leches con Rosas"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
                />
              </div>

              <div>
                <label htmlFor="prod-cat" className="block text-xs font-medium text-[#432D2B] mb-1">
                  Categoría
                </label>
                <select
                  id="prod-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CakeCategory)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prod-short" className="block text-xs font-medium text-[#432D2B] mb-1">
                Resumen breve (tarjeta del catálogo)
              </label>
              <input
                id="prod-short"
                type="text"
                required
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="Descripción corta en una línea"
                className="w-full px-3.5 py-2 rounded-lg border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
              />
            </div>

            <div>
              <label htmlFor="prod-desc" className="block text-xs font-medium text-[#432D2B] mb-1">
                Descripción completa
              </label>
              <textarea
                id="prod-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalles de bizcocho, relleno y cobertura"
                className="w-full px-3.5 py-2 rounded-lg border border-[#D8B9A5] text-sm focus:outline-none focus:ring-2 focus:ring-[#87515D]/35"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prod-flavor" className="block text-xs font-medium text-[#432D2B] mb-1">
                  Notas de sabor
                </label>
                <input
                  id="prod-flavor"
                  type="text"
                  value={flavorNotes}
                  onChange={(e) => setFlavorNotes(e.target.value)}
                  placeholder="Ej. Suave, cítrico y ligeramente dulce"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#D8B9A5] text-sm"
                />
              </div>
              <div>
                <label htmlFor="prod-ing" className="block text-xs font-medium text-[#432D2B] mb-1">
                  Ingredientes (separados por coma)
                </label>
                <input
                  id="prod-ing"
                  type="text"
                  value={ingredientsText}
                  onChange={(e) => setIngredientsText(e.target.value)}
                  placeholder="Harina orgánica, Vainilla, Fresas frescas"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#D8B9A5] text-sm"
                />
              </div>
            </div>

            {/* Image Management */}
            <div className="p-4 rounded-xl bg-[#FFF9F5] border border-[#EBC5CF] space-y-3">
              <span className="block text-xs font-semibold text-[#432D2B]">
                Imagen del producto
              </span>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-3 aspect-[4/3] rounded-lg overflow-hidden border border-[#EBC5CF]">
                  <CakeImage src={imageUrl} alt={name || 'Vista previa'} className="w-full h-full object-cover" />
                </div>

                <div className="md:col-span-9 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {GALLERY_PRESETS.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setImageUrl(preset.url)}
                        className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                          imageUrl === preset.url
                            ? 'border-[#87515D] bg-[#F7E4E8] text-[#87515D] font-medium'
                            : 'border-[#EBC5CF] bg-white text-[#6D4C48]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://... o ruta de galería"
                      aria-label="URL de imagen"
                      className="flex-1 px-3 py-2 rounded-lg bg-white border border-[#D8B9A5] text-xs"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8B9A5] bg-white text-xs font-medium text-[#6D4C48] hover:border-[#87515D] cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Subir archivo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleImageUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Sizes & Prices */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#432D2B]">Tamaños y precios</span>
                <button
                  type="button"
                  disabled={sizes.length >= 6}
                  onClick={() =>
                    setSizes((prev) =>
                      prev.length >= 6 ? prev : [...prev, { label: '', servings: '', price: 650 }]
                    )
                  }
                  className="text-xs font-medium text-[#87515D] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  + Agregar tamaño
                </button>
              </div>

              {sizes.map((size, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    required
                    value={size.label}
                    onChange={(e) =>
                      setSizes((prev) => prev.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)))
                    }
                    placeholder="Tamaño (Ej. Chico)"
                    className="sm:col-span-4 px-3 py-2 rounded-lg border border-[#D8B9A5] text-sm"
                  />
                  <input
                    type="text"
                    value={size.servings}
                    onChange={(e) =>
                      setSizes((prev) => prev.map((s, i) => (i === idx ? { ...s, servings: e.target.value } : s)))
                    }
                    placeholder="Porciones (Ej. 10 porciones)"
                    className="sm:col-span-4 px-3 py-2 rounded-lg border border-[#D8B9A5] text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={size.price}
                    onChange={(e) =>
                      setSizes((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, price: Number(e.target.value) } : s))
                      )
                    }
                    placeholder="Precio"
                    className="sm:col-span-3 px-3 py-2 rounded-lg border border-[#D8B9A5] text-sm tabular-nums"
                  />
                  {sizes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSizes((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Quitar tamaño"
                      className="sm:col-span-1 p-2 text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-sm text-[#432D2B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={available}
                  onChange={(e) => setAvailable(e.target.checked)}
                  className="accent-[#87515D]"
                />
                <span>Disponible en catálogo</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-[#432D2B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="accent-[#87515D]"
                />
                <span>Mostrar en inicio (Destacado)</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-[#EBC5CF]">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg border border-[#D8B9A5] text-sm text-[#6D4C48] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Guardando...' : editingProduct ? 'Guardar cambios' : 'Crear pastel'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Products Table */}
      <div className="rounded-xl bg-white border border-[#EBC5CF] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EBC5CF] bg-[#FFF9F5] text-xs text-[#6D4C48]">
                <th className="py-3 px-4 font-medium">Pastel</th>
                <th className="py-3 px-4 font-medium">Categoría</th>
                <th className="py-3 px-4 font-medium">Tamaños y precios</th>
                <th className="py-3 px-4 font-medium">Estado</th>
                <th className="py-3 px-4 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBC5CF]/60">
              {products.map((product) => (
                <tr key={product.id} className="hover:bg-[#F7E4E8]/20">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-14 aspect-[4/3] rounded-md overflow-hidden border border-[#EBC5CF] shrink-0">
                        <CakeImage src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-[#432D2B]">{product.name}</p>
                        <p className="text-xs text-[#6D4C48] truncate max-w-xs">{product.shortDescription}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#6D4C48]">{product.category}</td>
                  <td className="py-3 px-4">
                    <div className="space-y-0.5 text-xs tabular-nums">
                      {product.sizes.map((s) => (
                        <div key={s.label} className="text-[#432D2B]">
                          {s.label}: <span className="font-semibold text-[#87515D]">{formatCurrency(s.price)}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleToggleAvailable(product)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                        product.available
                          ? 'bg-[#DCFCE7]/70 border-[#86EFAC] text-[#166534]'
                          : 'bg-[#F7E4E8] border-[#EBC5CF] text-[#6D4C48]'
                      }`}
                    >
                      {product.available ? 'Activo' : 'Oculto'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(product)}
                        aria-label={`Editar ${product.name}`}
                        className="p-2 rounded-lg text-[#6D4C48] hover:text-[#87515D] hover:bg-[#F7E4E8]/60 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(product)}
                        aria-label={`Eliminar ${product.name}`}
                        className="p-2 rounded-lg text-[#6D4C48] hover:text-[#991B1B] hover:bg-[#FEE2E2]/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
