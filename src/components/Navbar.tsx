import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import type { ScreenId, User } from '../types.ts';

interface NavbarProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  cartCount: number;
  user: User | null;
  onLogout: () => void;
}

export function Navbar({
  currentScreen,
  onNavigate,
  cartCount,
  user,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (screen: ScreenId) => {
    setMobileOpen(false);
    onNavigate(screen);
  };

  const linkClass = (active: boolean) =>
    `text-sm whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
      active
        ? 'text-[#87515D] font-semibold border-b border-[#87515D]'
        : 'text-[#6D4C48] hover:text-[#87515D]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#FFF9F5]/95 backdrop-blur-sm border-b border-[#EBC5CF]/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark (single line, no attached descriptor/badges) */}
        <button
          type="button"
          onClick={() => go('home')}
          className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#6D4C48] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#87515D] rounded"
        >
          Dulcette
        </button>

        {/* Zone 2: 4–5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Navegación principal">
          <button
            type="button"
            onClick={() => go('home')}
            className={linkClass(currentScreen === 'home')}
          >
            Inicio
          </button>
          <button
            type="button"
            onClick={() => go('catalog')}
            className={linkClass(currentScreen === 'catalog' || currentScreen === 'product-detail')}
          >
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => go('order-history')}
            className={linkClass(currentScreen === 'order-history' || currentScreen === 'order-confirmation')}
          >
            Mis pedidos
          </button>
          {user?.role === 'admin' ? (
            <button
              type="button"
              onClick={() => go('admin-dashboard')}
              className={linkClass(currentScreen.startsWith('admin-'))}
            >
              Administración
            </button>
          ) : null}
          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="text-sm text-[#6D4C48] hover:text-[#87515D] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Salir
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go('login')}
              className={linkClass(currentScreen === 'login' || currentScreen === 'register')}
            >
              Ingresar
            </button>
          )}
        </nav>

        {/* Zone 3: Primary Action + Admin Shortcut on compact viewports + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => go('admin-dashboard')}
              className="md:hidden inline-flex items-center px-3 py-2 rounded-lg border border-[#87515D] text-[#87515D] text-xs font-semibold hover:bg-[#F7E4E8]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Administración
            </button>
          )}
          <button
            type="button"
            onClick={() => go('cart')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#87515D] focus-visible:ring-offset-2"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Carrito</span>
            <span className="tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#EBC5CF] text-[#6D4C48] hover:bg-[#F7E4E8]/60 transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#EBC5CF]/70 bg-[#FFF9F5] px-4 py-4 space-y-1">
          <button
            type="button"
            onClick={() => go('home')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#432D2B] hover:bg-[#F7E4E8]/60"
          >
            Inicio
          </button>
          <button
            type="button"
            onClick={() => go('catalog')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#432D2B] hover:bg-[#F7E4E8]/60"
          >
            Catálogo de pasteles
          </button>
          <button
            type="button"
            onClick={() => go('order-history')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#432D2B] hover:bg-[#F7E4E8]/60"
          >
            Historial de pedidos
          </button>
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => go('admin-dashboard')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#87515D] hover:bg-[#F7E4E8]/60"
            >
              Panel de administración
            </button>
          )}
          <div className="pt-2 border-t border-[#EBC5CF]/50">
            {user ? (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-xs text-[#6D4C48] truncate">{user.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="text-sm font-medium text-[#87515D]"
                >
                  Cerrar sesión
                </button>
              </div>
            ) : (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => go('login')}
                  className="flex-1 py-2.5 px-3 rounded-lg border border-[#EBC5CF] text-sm font-medium text-[#6D4C48]"
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => go('register')}
                  className="flex-1 py-2.5 px-3 rounded-lg bg-[#87515D] text-sm font-medium text-[#FFF9F5]"
                >
                  Registrarse
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
