import type { ScreenId, User } from '../types.ts';
import { RibbonBow } from './Motifs.tsx';

interface FooterProps {
  onNavigate: (screen: ScreenId) => void;
  user: User | null;
}

export function Footer({ onNavigate, user }: FooterProps) {
  return (
    <footer className="border-t border-[#EBC5CF] bg-[#F7E4E8]/45 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-display text-3xl font-semibold text-[#6D4C48]">Dulcette</span>
              <RibbonBow className="w-6 h-4 text-[#87515D]" />
            </div>
            <p className="mt-2 text-xs tracking-[0.18em] text-[#87515D] font-medium">
              CAKES &amp; SWEET MOMENTS
            </p>
            <p className="mt-3 text-sm text-[#6D4C48] italic font-display text-lg">
              &ldquo;Hecho con dulzura, pensado para ti.&rdquo;
            </p>
          </div>

          <div>
            <h3 className="font-display text-lg font-semibold text-[#432D2B]">Explorar</h3>
            <ul className="mt-3 space-y-2 text-sm text-[#6D4C48]">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-[#87515D] cursor-pointer">
                  Inicio
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('catalog')} className="hover:text-[#87515D] cursor-pointer">
                  Catálogo de pasteles
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('cart')} className="hover:text-[#87515D] cursor-pointer">
                  Carrito de compras
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('order-history')} className="hover:text-[#87515D] cursor-pointer">
                  Historial de pedidos
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-lg font-semibold text-[#432D2B]">Atelier &amp; Atención</h3>
            <p className="mt-3 text-sm text-[#6D4C48]">
              Martes a domingo · 9:30 a 20:00 h
            </p>
            <p className="mt-1 text-sm text-[#6D4C48]">
              Pedidos contra entrega o transferencia directa sin comisiones.
            </p>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              {!user ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="text-[#87515D] font-medium hover:underline cursor-pointer"
                  >
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
                  >
                    Crear cuenta
                  </button>
                </>
              ) : user.role === 'admin' ? (
                <button
                  type="button"
                  onClick={() => onNavigate('admin-dashboard')}
                  className="text-[#87515D] font-medium hover:underline cursor-pointer"
                >
                  Ir al Panel de administración
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#EBC5CF]/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6D4C48]">
          <span>&copy; {new Date().getFullYear()} Dulcette. Todos los derechos reservados.</span>
          <span>Repostería artesanal · Hecho con dulzura, pensado para ti.</span>
        </div>
      </div>
    </footer>
  );
}
