import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminLayout } from './components/AdminLayout.tsx';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { AdminDashboardScreen } from './screens/AdminDashboardScreen.tsx';
import { AdminOrdersScreen } from './screens/AdminOrdersScreen.tsx';
import { AdminPosScreen } from './screens/AdminPosScreen.tsx';
import { AdminProductsScreen } from './screens/AdminProductsScreen.tsx';
import { AdminReportsScreen } from './screens/AdminReportsScreen.tsx';
import { AuthScreens } from './screens/AuthScreens.tsx';
import { CartScreen } from './screens/CartScreen.tsx';
import { CatalogScreen } from './screens/CatalogScreen.tsx';
import { HomeScreen } from './screens/HomeScreen.tsx';
import { OrderConfirmationScreen } from './screens/OrderConfirmationScreen.tsx';
import { OrderHistoryScreen } from './screens/OrderHistoryScreen.tsx';
import { ProductDetailScreen } from './screens/ProductDetailScreen.tsx';
import {
  fetchAuthStatus as loadAuthStatus,
  getActiveAuthSource,
  listProducts,
  logoutAccount,
  retryAuthVerification,
  subscribeAuthSession,
  verifyActiveAdminSession,
  type AuthSessionResult,
} from './services/dataAdapter.ts';
import type { CartItem, Order, Product, ScreenId, User } from './types.ts';

const CART_STORAGE_KEY = 'dulcette_cart_v1';

function loadStoredCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('home');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [authChecking, setAuthChecking] = useState(getActiveAuthSource() === 'firebase');
  const [authError, setAuthError] = useState<{
    message: string;
    uid: string;
    email: string;
  } | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>(loadStoredCart);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [toastMessage, setToastMessage] = useState('');
  const [adminGateNotice, setAdminGateNotice] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  const screenRef = useRef<ScreenId>(screen);
  screenRef.current = screen;
  const hasAutoRoutedAdminRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 3200);
  }, []);

  const fetchProducts = useCallback(async (authToken?: string | null, role?: string) => {
    setLoadingProducts(true);
    setProductsError('');
    try {
      const items = await listProducts(authToken, role);
      setProducts(items);
    } catch (err) {
      setProductsError(
        err instanceof Error ? err.message : 'No se pudo cargar el catálogo de pasteles.'
      );
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const data = await loadAuthStatus();
      setAdminConfigured(Boolean(data.adminConfigured));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus();
    fetchProducts(null);
    let prevUid = '';
    let prevRole = '';
    const unsubscribe = subscribeAuthSession((event) => {
      if (event.kind === 'loading') {
        setAuthChecking(true);
        setAuthError(null);
        return;
      }

      setAuthChecking(false);

      if (event.kind === 'unauthenticated') {
        prevUid = '';
        prevRole = '';
        hasAutoRoutedAdminRef.current = false;
        setToken(null);
        setUser(null);
        setAuthError(null);
        return;
      }

      if (event.kind === 'error') {
        prevUid = '';
        prevRole = '';
        hasAutoRoutedAdminRef.current = false;
        setToken(null);
        setUser(null);
        setAuthError({
          message: event.errorMessage,
          uid: event.uid,
          email: event.email,
        });
        setAdminGateNotice(event.errorMessage);
        return;
      }

      const { session } = event;
      setAuthError(null);
      setAdminGateNotice('');
      setToken(session.token);
      setUser((curr) => {
        if (
          curr &&
          curr.id === session.user.id &&
          curr.role === 'admin' &&
          session.user.role !== 'admin'
        ) {
          return curr;
        }
        return session.user;
      });

      if (session.user.role === 'admin') {
        if (
          !hasAutoRoutedAdminRef.current ||
          screenRef.current === 'login' ||
          screenRef.current === 'register'
        ) {
          hasAutoRoutedAdminRef.current = true;
          setScreen('admin-dashboard');
        }
      } else {
        hasAutoRoutedAdminRef.current = false;
      }

      if (prevUid !== session.user.id || prevRole !== session.user.role) {
        prevUid = session.user.id;
        prevRole = session.user.role;
        fetchProducts(session.token, session.user.role);
      }
    });
    return () => unsubscribe();
  }, [fetchAuthStatus, fetchProducts]);

  const navigate = useCallback(
    async (next: ScreenId) => {
      if (next.startsWith('admin-')) {
        if (!user || !token || user.role !== 'admin') {
          setScreen(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (getActiveAuthSource() === 'firebase') {
          const check = await verifyActiveAdminSession();
          if (!check.isAdmin) {
            const msg =
              check.errorMessage ||
              'Acceso denegado: tu documento /admins/{uid} no está activo (active: true).';
            setAdminGateNotice(msg);
            setAuthError({
              message: msg,
              uid: user.id,
              email: user.email,
            });
            showToast(msg);
            setUser(null);
            setToken(null);
            setScreen('login');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
        }
      }
      setScreen(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [showToast, token, user]
  );

  const handleRetryVerification = useCallback(async () => {
    setAuthChecking(true);
    const result = await retryAuthVerification();
    setAuthChecking(false);

    if (result.kind === 'authenticated') {
      setAuthError(null);
      setAdminGateNotice('');
      setToken(result.session.token);
      setUser(result.session.user);
      await fetchProducts(result.session.token, result.session.user.role);
      if (result.session.user.role === 'admin') {
        hasAutoRoutedAdminRef.current = true;
        setScreen('admin-dashboard');
      }
      return;
    }

    if (result.kind === 'error') {
      hasAutoRoutedAdminRef.current = false;
      setUser(null);
      setToken(null);
      setAuthError({
        message: result.errorMessage,
        uid: result.uid,
        email: result.email,
      });
      setAdminGateNotice(result.errorMessage);
      return;
    }

    hasAutoRoutedAdminRef.current = false;
    setUser(null);
    setToken(null);
    setAuthError(null);
  }, [fetchProducts]);

  const handleAuthenticated = useCallback(
    async (session: AuthSessionResult) => {
      setAuthChecking(false);
      setAuthError(null);
      setAdminGateNotice('');
      setToken(session.token);
      setUser(session.user);
      await fetchAuthStatus();
      await fetchProducts(session.token, session.user.role);

      if (session.user.role === 'admin') {
        hasAutoRoutedAdminRef.current = true;
        setScreen('admin-dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      hasAutoRoutedAdminRef.current = false;
      if (cart.length > 0) {
        navigate('cart');
      } else {
        navigate('catalog');
      }
    },
    [cart.length, fetchAuthStatus, fetchProducts, navigate]
  );

  const handleLogout = useCallback(async () => {
    hasAutoRoutedAdminRef.current = false;
    await logoutAccount();
    setToken(null);
    setUser(null);
    setAuthError(null);
    setAdminGateNotice('');
    fetchProducts(null);
    navigate('home');
  }, [fetchProducts, navigate]);

  const handleSelectProduct = useCallback(
    (product: Product) => {
      setSelectedProduct(product);
      navigate('product-detail');
    },
    [navigate]
  );

  const handleAddToCart = useCallback(
    (params: {
      product: Product;
      sizeLabel: string;
      servings: string;
      unitPrice: number;
      quantity: number;
      dedication: string;
    }) => {
      const key = `${params.product.id}::${params.sizeLabel}::${params.dedication}`;
      setCart((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) =>
            i.key === key ? { ...i, quantity: i.quantity + params.quantity } : i
          );
        }
        return [
          ...prev,
          {
            key,
            productId: params.product.id,
            productName: params.product.name,
            imageUrl: params.product.imageUrl,
            sizeLabel: params.sizeLabel,
            servings: params.servings,
            unitPrice: params.unitPrice,
            quantity: params.quantity,
            dedication: params.dedication,
          },
        ];
      });
    },
    []
  );

  const handleQuickAdd = useCallback(
    (product: Product) => {
      const defaultSize = product.sizes[0];
      if (!defaultSize) return;
      handleAddToCart({
        product,
        sizeLabel: defaultSize.label,
        servings: defaultSize.servings,
        unitPrice: defaultSize.price,
        quantity: 1,
        dedication: '',
      });
      showToast(`${product.name} (${defaultSize.label}) agregado al carrito`);
    },
    [handleAddToCart, showToast]
  );

  const handleUpdateQuantity = useCallback((key: string, quantity: number) => {
    const capped = Math.min(50, quantity);
    setCart((prev) =>
      capped <= 0
        ? prev.filter((i) => i.key !== key)
        : prev.map((i) => (i.key === key ? { ...i, quantity: capped } : i))
    );
  }, []);

  const handleRemoveItem = useCallback((key: string) => {
    setCart((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const isAdminScreen = screen.startsWith('admin-');

  // Admin Workspace (Screens 9-13)
  if (isAdminScreen) {
    if (authChecking && !user) {
      return (
        <div className="min-h-screen flex flex-col bg-[#FFF9F5]">
          <Navbar
            currentScreen="login"
            onNavigate={navigate}
            cartCount={cartCount}
            user={user}
            onLogout={handleLogout}
          />
          <main className="flex-1 flex items-center justify-center px-4 py-16">
            <div className="bg-[#FFF9F5] border border-[#EBC5CF] rounded-2xl p-8 text-center max-w-md w-full">
              <p className="font-display text-2xl font-semibold text-[#432D2B]">
                Verificando acceso de administrador
              </p>
              <p className="mt-2 text-sm text-[#6D4C48]">
                Consultando /admins/&#123;uid&#125; en Firestore antes de abrir el panel...
              </p>
            </div>
          </main>
          <Footer onNavigate={navigate} user={user} />
        </div>
      );
    }

    if (!user || !token || user.role !== 'admin') {
      return (
        <div className="min-h-screen flex flex-col bg-[#FFF9F5]">
          <Navbar
            currentScreen="login"
            onNavigate={navigate}
            cartCount={cartCount}
            user={user}
            onLogout={handleLogout}
          />
          <AuthScreens
            mode="login"
            adminConfigured={adminConfigured}
            notice={
              authError?.message ||
              adminGateNotice ||
              (user && user.role !== 'admin'
                ? `Tu cuenta actual (${user.email}, UID: ${user.id}) no está autorizada como administrador en /admins/${user.id}.`
                : undefined)
            }
            onNavigate={navigate}
            onAuthenticated={handleAuthenticated}
          />
          <Footer onNavigate={navigate} user={user} />
        </div>
      );
    }

    return (
      <AdminLayout
        currentScreen={screen}
        onNavigate={navigate}
        user={user}
        onLogout={handleLogout}
      >
        {screen === 'admin-dashboard' && (
          <AdminDashboardScreen token={token} products={products} onNavigate={navigate} />
        )}
        {screen === 'admin-products' && (
          <AdminProductsScreen
            token={token}
            products={products}
            onRefreshProducts={() => fetchProducts(token, user.role)}
          />
        )}
        {screen === 'admin-orders' && <AdminOrdersScreen token={token} />}
        {screen === 'admin-pos' && (
          <AdminPosScreen
            token={token}
            adminName={user.name}
            products={products.filter((p) => p.available)}
          />
        )}
        {screen === 'admin-reports' && <AdminReportsScreen token={token} />}
      </AdminLayout>
    );
  }

  // Public Storefront & Client Screens (Screens 1-8)
  const publicProducts = products.filter((p) => p.available);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F5]">
      <Navbar
        currentScreen={screen}
        onNavigate={navigate}
        cartCount={cartCount}
        user={user}
        onLogout={handleLogout}
      />

      {authError && (
        <div
          role="alert"
          className="bg-[#87515D]/10 border-b border-[#87515D]/35 px-4 sm:px-6 lg:px-8 py-3"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#432D2B]">
            <div>
              <p className="font-semibold text-[#87515D]">
                No se pudo validar la sesión en Firestore ({authError.email || authError.uid})
              </p>
              <p className="text-xs sm:text-sm text-[#6D4C48] mt-0.5">{authError.message}</p>
              <p className="text-xs text-[#6D4C48] mt-0.5">
                UID autenticado: <span className="font-mono">{authError.uid}</span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRetryVerification}
                disabled={authChecking}
                className="px-3 py-1.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-xs font-medium hover:bg-[#6D4C48] disabled:opacity-60 cursor-pointer"
              >
                {authChecking ? 'Verificando...' : 'Reintentar'}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg border border-[#D8B9A5] bg-[#FFF9F5] text-xs font-medium text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}

      {productsError && (
        <div
          role="alert"
          className="bg-[#87515D]/10 border-b border-[#87515D]/35 px-4 sm:px-6 lg:px-8 py-2.5 text-xs sm:text-sm text-[#87515D]"
        >
          <div className="max-w-7xl mx-auto">{productsError}</div>
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#432D2B] text-[#FFF9F5] text-xs sm:text-sm shadow-lg border border-[#D8B9A5]/40"
        >
          {toastMessage}
        </div>
      )}

      <div className="flex-1">
        {screen === 'home' && (
          <HomeScreen
            products={publicProducts}
            onNavigate={navigate}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={handleQuickAdd}
          />
        )}

        {(screen === 'login' || screen === 'register') && (
          <AuthScreens
            mode={screen}
            adminConfigured={adminConfigured}
            notice={screen === 'login' ? adminGateNotice : undefined}
            onNavigate={navigate}
            onAuthenticated={handleAuthenticated}
          />
        )}

        {screen === 'catalog' && (
          <CatalogScreen
            products={publicProducts}
            loading={loadingProducts}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={handleQuickAdd}
          />
        )}

        {screen === 'product-detail' && (
          <ProductDetailScreen
            key={selectedProduct?.id || 'empty'}
            product={selectedProduct}
            onNavigate={navigate}
            onAddToCart={handleAddToCart}
          />
        )}

        {screen === 'cart' && (
          <CartScreen
            items={cart}
            products={publicProducts}
            user={user}
            token={token}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onClearCart={() => setCart([])}
            onOrderCreated={(order) => {
              setLastOrder(order);
              navigate('order-confirmation');
            }}
            onNavigate={navigate}
          />
        )}

        {screen === 'order-confirmation' && (
          <OrderConfirmationScreen order={lastOrder} onNavigate={navigate} />
        )}

        {screen === 'order-history' && (
          <OrderHistoryScreen user={user} token={token} onNavigate={navigate} />
        )}
      </div>

      <Footer onNavigate={navigate} user={user} />
    </div>
  );
}
