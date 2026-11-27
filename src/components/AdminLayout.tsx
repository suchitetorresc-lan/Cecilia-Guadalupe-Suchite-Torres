import type { ReactNode } from 'react';
import {
  BarChart3,
  Cake,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Store,
  ShoppingBag,
} from 'lucide-react';
import type { ScreenId, User } from '../types.ts';
import { RibbonBow } from './Motifs.tsx';

interface AdminLayoutProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  user: User;
  onLogout: () => void;
  children: ReactNode;
}

const ADMIN_NAV: Array<{ id: ScreenId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'admin-dashboard', label: 'Panel principal', icon: LayoutDashboard },
  { id: 'admin-products', label: 'Gestión de productos', icon: Cake },
  { id: 'admin-orders', label: 'Gestión de pedidos', icon: ClipboardList },
  { id: 'admin-pos', label: 'Ventas presenciales', icon: ShoppingBag },
  { id: 'admin-reports', label: 'Reportes', icon: BarChart3 },
];

export function AdminLayout({
  currentScreen,
  onNavigate,
  user,
  onLogout,
  children,
}: AdminLayoutProps) {
  const activeItem = ADMIN_NAV.find((n) => n.id === currentScreen) || ADMIN_NAV[0];

  return (
    <div className="min-h-screen bg-[#FFF9F5] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[#EBC5CF] bg-[#F7E4E8]/35 shrink-0">
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#EBC5CF]">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-2xl font-semibold text-[#6D4C48] cursor-pointer"
          >
            Dulcette
          </button>
          <RibbonBow className="w-5 h-3.5 text-[#87515D]" />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Menú de administración">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = currentScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#87515D] text-[#FFF9F5]'
                    : 'text-[#6D4C48] hover:bg-[#F7E4E8] hover:text-[#432D2B]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#EBC5CF] space-y-2">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border border-[#D8B9A5] bg-[#FFF9F5] text-xs font-medium text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
          >
            <Store className="w-4 h-4" />
            <span>Ver tienda pública</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-[#EBC5CF] bg-[#FFF9F5] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="lg:hidden font-display text-2xl font-semibold text-[#6D4C48] shrink-0"
            >
              Dulcette
            </button>
            <span className="hidden lg:inline text-xs text-[#6D4C48]">Administración</span>
            <span className="hidden lg:inline text-xs text-[#D8B9A5]" aria-hidden="true">/</span>
            <span className="text-sm font-semibold text-[#432D2B] truncate">
              {activeItem.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#6D4C48]">
              {user.name}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="lg:hidden px-3 py-1.5 rounded-lg border border-[#D8B9A5] text-xs font-medium text-[#6D4C48]"
            >
              Tienda
            </button>
          </div>
        </header>

        {/* Mobile/Tablet Admin Tabs */}
        <div className="lg:hidden border-b border-[#EBC5CF] bg-[#F7E4E8]/35 px-4 py-2 overflow-x-auto flex items-center gap-2">
          {ADMIN_NAV.map((item) => {
            const active = currentScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#87515D] text-[#FFF9F5]'
                    : 'bg-[#FFF9F5] border border-[#EBC5CF] text-[#6D4C48]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
