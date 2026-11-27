import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { auth, db, DEFAULT_AUTH_SOURCE, DEFAULT_DATA_SOURCE } from '../firebase.ts';
import type {
  CakeCategory,
  CartItem,
  CatalogMigrationSummary,
  CatalogPermissionsDiagnostic,
  DataSourceMode,
  DeliveryType,
  InPersonSale,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductSize,
  ReportsSummary,
  User,
} from '../types.ts';
import {
  computeReportsSummary,
  createInPersonSaleInFirestore,
  createOrderInFirestore,
  createProductInFirestore,
  deleteProductInFirestore,
  executeCatalogProductsMigration,
  fetchAllOrdersFromFirestore,
  fetchMyOrdersFromFirestore,
  fetchProductsFromFirestore,
  fetchSalesFromFirestore,
  getFriendlyFirebaseError,
  loginWithFirebase,
  logoutFirebase,
  prepareCatalogProductsMigration,
  registerClientWithFirebase,
  retryCurrentFirebaseSession,
  runCatalogPermissionsReadDiagnostic,
  subscribeFirebaseAuth,
  timestampToIso,
  updateOrderStatusInFirestore,
  updateProductInFirestore,
  verifyCurrentFirebaseAdmin,
  type AdminVerificationResult,
  type FirebaseAuthEvent,
} from './firestoreData.ts';

let currentAuthSource: DataSourceMode = DEFAULT_AUTH_SOURCE;
let currentDataSource: DataSourceMode = DEFAULT_DATA_SOURCE;

export type { AdminVerificationResult, FirebaseAuthEvent };

export interface AuthSessionResult {
  token: string;
  user: User;
  adminStatus?: 'active' | 'none';
}

export function getActiveAuthSource(): DataSourceMode {
  return currentAuthSource;
}

export function setActiveAuthSource(mode: DataSourceMode): void {
  currentAuthSource = mode;
}

export function getActiveDataSource(): DataSourceMode {
  return currentDataSource;
}

export function setActiveDataSource(mode: DataSourceMode): void {
  currentDataSource = mode;
}

function normalizeFirebaseSessionRole(session: AuthSessionResult): AuthSessionResult {
  const isVerifiedAdmin = session.user.role === 'admin' && session.adminStatus === 'active';
  const assignedRole: User['role'] = isVerifiedAdmin ? 'admin' : 'client';
  if (session.user.role === 'admin' && !isVerifiedAdmin) {
    console.warn(
      `[Dulcette Auth] Rol degradado a "client" para ${session.user.email || session.user.id} porque adminStatus !== "active".`
    );
  }
  return {
    ...session,
    adminStatus: isVerifiedAdmin ? 'active' : 'none',
    user: {
      ...session.user,
      role: assignedRole,
    },
  };
}

export async function verifyActiveAdminSession(): Promise<AdminVerificationResult> {
  if (currentAuthSource !== 'firebase') {
    return { isAdmin: true, status: 'active', role: 'admin' };
  }

  const fbUser = auth.currentUser;
  if (!fbUser) {
    const errorMessage = 'No hay una sesión de Firebase iniciada.';
    console.warn('[Dulcette Auth]', errorMessage);
    return {
      isAdmin: false,
      status: 'none',
      role: 'client',
      errorMessage,
    };
  }

  const adminPath = `admins/${fbUser.uid}`;
  const adminRef = doc(db, 'admins', fbUser.uid);

  try {
    let adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists() && adminSnap.metadata.fromCache) {
      adminSnap = await getDocFromServer(adminRef);
    }

    if (!adminSnap.exists()) {
      const errorMessage = `La cuenta ${fbUser.email || fbUser.uid} tiene rol "client" porque no existe /${adminPath} en Firestore.`;
      console.info(`[Dulcette Auth] ${errorMessage}`);
      return {
        isAdmin: false,
        status: 'none',
        role: 'client',
        errorMessage,
      };
    }

    const data = adminSnap.data() as Record<string, unknown>;
    const docUid = typeof data.uid === 'string' ? data.uid.trim() : '';
    const docIdField = typeof data.id === 'string' ? data.id.trim() : '';
    const docRole = typeof data.role === 'string' ? data.role.trim() : '';
    const docEmail = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    const authEmail = (fbUser.email || '').trim().toLowerCase();

    const failures: string[] = [];
    if (docUid !== fbUser.uid) {
      failures.push(`uid ("${String(data.uid ?? 'ausente')}") no coincide con "${fbUser.uid}"`);
    }
    if (data.id !== undefined && docIdField !== fbUser.uid) {
      failures.push(`id ("${String(data.id)}") no coincide con "${fbUser.uid}"`);
    }
    if (!docEmail || !authEmail || docEmail !== authEmail) {
      failures.push(`email ("${docEmail || 'ausente'}") no coincide con "${authEmail || 'sin correo'}"`);
    }
    if (data.active !== true) {
      failures.push(`active debe ser true (valor actual: ${String(data.active)})`);
    }
    if (docRole !== 'admin') {
      failures.push(`role debe ser "admin" (valor actual: "${String(data.role ?? 'ausente')}")`);
    }

    if (failures.length > 0) {
      const errorMessage = `Validación de administrador denegada en /${adminPath}: ${failures.join('; ')}. Rol asignado: client.`;
      console.warn(`[Dulcette Auth] ${errorMessage}`);
      return {
        isAdmin: false,
        status: 'inactive',
        role: 'client',
        errorMessage,
      };
    }

    const docName =
      typeof data.name === 'string' && data.name.trim()
        ? data.name.trim()
        : fbUser.displayName || 'Administrador Dulcette';

    return {
      isAdmin: true,
      status: 'active',
      role: 'admin',
      adminUser: {
        id: fbUser.uid,
        name: docName,
        email: docEmail,
        phone: '',
        address: 'Sucursal Dulcette Atelier',
        role: 'admin',
        createdAt: data.createdAt ? timestampToIso(data.createdAt) : new Date().toISOString(),
      },
    };
  } catch (error) {
    console.warn(`[Dulcette Auth] Error directo leyendo /${adminPath}; ejecutando respaldo:`, error);
    const fallback = await verifyCurrentFirebaseAdmin();
    const resolvedRole: User['role'] = fallback.isAdmin ? 'admin' : 'client';
    if (!fallback.isAdmin && !fallback.errorMessage) {
      return {
        ...fallback,
        role: resolvedRole,
        errorMessage: `No se pudo confirmar acceso de administrador en /${adminPath}. Rol asignado: ${resolvedRole}.`,
      };
    }
    return {
      ...fallback,
      role: resolvedRole,
    };
  }
}

export async function fetchAuthStatus(): Promise<{ adminConfigured: boolean }> {
  if (currentAuthSource === 'firebase') {
    // En modo Firebase, el registro público de administrador está deshabilitado;
    // el administrador se autoriza únicamente mediante /admins/{uid} con active: true en Firebase Console.
    return { adminConfigured: true };
  }
  const res = await fetch('/api/auth/status');
  const data = await res.json();
  return { adminConfigured: Boolean(data.adminConfigured) };
}

export async function loginAccount(
  email: string,
  password: string
): Promise<AuthSessionResult> {
  if (currentAuthSource === 'firebase') {
    try {
      const session = await loginWithFirebase(email, password);
      return normalizeFirebaseSessionRole(session);
    } catch (error) {
      const friendly = getFriendlyFirebaseError(error, 'Correo o contraseña incorrectos.');
      console.error('[Dulcette Auth] Error al iniciar sesión con Firebase:', friendly, error);
      throw new Error(friendly);
    }
  }
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Correo o contraseña incorrectos.');
  }
  return { token: data.token, user: data.user };
}

export async function registerClientAccount(params: {
  name: string;
  email: string;
  phone: string;
  address: string;
  password: string;
}): Promise<AuthSessionResult> {
  if (currentAuthSource === 'firebase') {
    try {
      const session = await registerClientWithFirebase(params, {
        requireFirestoreProfile: currentDataSource === 'firebase',
      });
      return normalizeFirebaseSessionRole(session);
    } catch (error) {
      const friendly = getFriendlyFirebaseError(error, 'No se pudo completar el registro.');
      console.error('[Dulcette Auth] Error al registrar cliente en Firebase:', friendly, error);
      throw new Error(friendly);
    }
  }
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo completar el registro.');
  }
  return { token: data.token, user: data.user };
}

export async function claimLocalAdminAccount(params: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthSessionResult> {
  if (currentAuthSource === 'firebase') {
    throw new Error(
      'El alta pública de administrador está deshabilitada en Firebase. Configura /admins/{uid} con active: true desde Firebase Console.'
    );
  }
  const res = await fetch('/api/auth/claim-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo configurar el administrador.');
  }
  return { token: data.token, user: data.user };
}

export async function logoutAccount(): Promise<void> {
  if (currentAuthSource === 'firebase') {
    await logoutFirebase();
  }
}

export async function retryAuthVerification(): Promise<
  Exclude<FirebaseAuthEvent, { kind: 'loading' }>
> {
  if (currentAuthSource === 'firebase') {
    const result = await retryCurrentFirebaseSession();
    if (result.kind === 'authenticated') {
      const normalized = normalizeFirebaseSessionRole(result.session);
      return {
        kind: 'authenticated',
        session: {
          token: normalized.token,
          user: normalized.user,
          adminStatus: normalized.adminStatus === 'active' ? 'active' : 'none',
        },
      };
    }
    if (result.kind === 'error') {
      console.error('[Dulcette Auth] Reintento fallido:', result.status, result.errorMessage);
    }
    return result;
  }
  return { kind: 'unauthenticated' };
}

export function subscribeAuthSession(
  onEvent: (event: FirebaseAuthEvent) => void
): () => void {
  if (currentAuthSource === 'firebase') {
    return subscribeFirebaseAuth((event) => {
      if (event.kind === 'authenticated') {
        const normalized = normalizeFirebaseSessionRole(event.session);
        onEvent({
          kind: 'authenticated',
          session: {
            token: normalized.token,
            user: normalized.user,
            adminStatus: normalized.adminStatus === 'active' ? 'active' : 'none',
          },
        });
        return;
      }
      if (event.kind === 'error') {
        console.error(
          `[Dulcette Auth] Error en sesión (${event.status}) para ${event.email || event.uid}: ${event.errorMessage}`
        );
      }
      onEvent(event);
    });
  }
  return () => {};
}

export async function listProducts(authToken?: string | null, role?: string): Promise<Product[]> {
  const isAdmin = role === 'admin' && Boolean(authToken);
  if (currentDataSource === 'firebase') {
    return await fetchProductsFromFirestore(isAdmin);
  }
  const url = isAdmin ? '/api/products?all=true' : '/api/products';
  const res = await fetch(url, {
    headers: isAdmin && authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo cargar el catálogo de pasteles.');
  }
  return Array.isArray(data.products) ? data.products : [];
}

export async function saveProduct(params: {
  token: string;
  editingProduct: Product | null;
  payload: {
    name: string;
    category: CakeCategory;
    shortDescription: string;
    description: string;
    flavorNotes: string;
    ingredients: string[];
    imageUrl: string;
    featured: boolean;
    available: boolean;
    sizes: ProductSize[];
  };
}): Promise<Product> {
  if (currentDataSource === 'firebase') {
    try {
      return params.editingProduct
        ? await updateProductInFirestore(params.editingProduct, params.payload)
        : await createProductInFirestore(params.payload);
    } catch (error) {
      throw new Error(getFriendlyFirebaseError(error, 'No se pudo guardar el pastel.'));
    }
  }
  const url = params.editingProduct
    ? `/api/admin/products/${params.editingProduct.id}`
    : '/api/admin/products';
  const method = params.editingProduct ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify(params.payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo guardar el pastel.');
  }
  return data.product;
}

export async function toggleProductAvailability(token: string, product: Product): Promise<void> {
  if (currentDataSource === 'firebase') {
    await updateProductInFirestore(product, { available: !product.available });
    return;
  }
  const res = await fetch(`/api/admin/products/${product.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ available: !product.available }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'No se pudo actualizar la disponibilidad.');
  }
}

export async function removeProduct(token: string, productId: string): Promise<void> {
  if (currentDataSource === 'firebase') {
    await deleteProductInFirestore(productId);
    return;
  }
  const res = await fetch(`/api/admin/products/${productId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'No se pudo eliminar el pastel.');
  }
}

export async function submitOrder(params: {
  token: string;
  user: User;
  customerName: string;
  customerPhone: string;
  deliveryType: DeliveryType;
  deliveryAddress: string;
  deliveryDate: string;
  paymentMethod: PaymentMethod;
  notes: string;
  cartItems: CartItem[];
  catalogProducts: Product[];
}): Promise<Order> {
  if (currentDataSource === 'firebase') {
    try {
      return await createOrderInFirestore(params);
    } catch (error) {
      throw new Error(getFriendlyFirebaseError(error, 'No se pudo registrar el pedido.'));
    }
  }
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      deliveryType: params.deliveryType,
      deliveryAddress: params.deliveryAddress,
      deliveryDate: params.deliveryDate,
      paymentMethod: params.paymentMethod,
      notes: params.notes,
      items: params.cartItems.map((i) => ({
        productId: i.productId,
        sizeLabel: i.sizeLabel,
        quantity: i.quantity,
        dedication: i.dedication,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo registrar el pedido.');
  }
  return data.order;
}

export async function listMyOrders(token: string, userId: string): Promise<Order[]> {
  if (currentDataSource === 'firebase') {
    return await fetchMyOrdersFromFirestore(userId);
  }
  const res = await fetch('/api/orders/mine', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo cargar tu historial de pedidos.');
  }
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function listAllOrders(token: string): Promise<Order[]> {
  if (currentDataSource === 'firebase') {
    return await fetchAllOrdersFromFirestore();
  }
  const res = await fetch('/api/admin/orders', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar los pedidos.');
  }
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function changeOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus
): Promise<Order> {
  if (currentDataSource === 'firebase') {
    try {
      return await updateOrderStatusInFirestore(orderId, status);
    } catch (error) {
      throw new Error(getFriendlyFirebaseError(error, 'No se pudo actualizar el estado del pedido.'));
    }
  }
  const res = await fetch(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo actualizar el estado del pedido.');
  }
  return data.order;
}

export async function listSales(token: string): Promise<InPersonSale[]> {
  if (currentDataSource === 'firebase') {
    return await fetchSalesFromFirestore();
  }
  const res = await fetch('/api/admin/sales', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar las ventas presenciales.');
  }
  return Array.isArray(data.sales) ? data.sales : [];
}

export async function submitInPersonSale(params: {
  token: string;
  adminName: string;
  customerName: string;
  paymentMethod: 'Efectivo' | 'Transferencia';
  discount: number;
  notes: string;
  items: Array<{ productId: string; sizeLabel: string; quantity: number }>;
  catalogProducts: Product[];
}): Promise<InPersonSale> {
  if (currentDataSource === 'firebase') {
    try {
      return await createInPersonSaleInFirestore(params);
    } catch (error) {
      throw new Error(getFriendlyFirebaseError(error, 'No se pudo registrar la venta.'));
    }
  }
  const res = await fetch('/api/admin/sales', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      customerName: params.customerName,
      paymentMethod: params.paymentMethod,
      discount: params.discount,
      notes: params.notes,
      items: params.items,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo registrar la venta.');
  }
  return data.sale;
}

export async function fetchReportsSummary(
  token: string,
  period: ReportsSummary['period']
): Promise<ReportsSummary | null> {
  if (currentDataSource === 'firebase') {
    const [orders, sales] = await Promise.all([
      fetchAllOrdersFromFirestore(),
      fetchSalesFromFirestore(),
    ]);
    return computeReportsSummary(orders, sales, period);
  }
  const res = await fetch(`/api/admin/reports?period=${period}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo cargar el reporte de ventas.');
  }
  return data.report || null;
}

async function fetchLocalCatalogProductsForMigration(
  token: string
): Promise<{ sourceFile: string; products: Product[] }> {
  if (currentAuthSource !== 'firebase') {
    throw new Error('La migración a Firestore requiere autenticación activa con Firebase Auth.');
  }
  const adminCheck = await verifyActiveAdminSession();
  if (!adminCheck.isAdmin || adminCheck.role !== 'admin') {
    throw new Error(
      adminCheck.errorMessage ||
        'Acceso denegado: solo un administrador activo en /admins/{uid} puede preparar o ejecutar la migración.'
    );
  }

  const res = await fetch('/api/admin/migration/products-source', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data.error || 'No se pudieron leer los productos desde data/dulcette-db.json.'
    );
  }
  if (!Array.isArray(data.products)) {
    throw new Error('El origen data/dulcette-db.json no devolvió una lista válida de productos.');
  }
  return {
    sourceFile: typeof data.sourceFile === 'string' ? data.sourceFile : 'data/dulcette-db.json',
    products: data.products as Product[],
  };
}

export async function prepareCatalogMigrationToFirestore(
  token: string
): Promise<CatalogMigrationSummary> {
  const { sourceFile, products } = await fetchLocalCatalogProductsForMigration(token);
  return prepareCatalogProductsMigration(products, sourceFile);
}

export async function executeCatalogMigrationToFirestore(
  token: string
): Promise<CatalogMigrationSummary> {
  const { sourceFile, products } = await fetchLocalCatalogProductsForMigration(token);
  return executeCatalogProductsMigration(products, sourceFile);
}

export async function runCatalogPermissionsDiagnostic(): Promise<CatalogPermissionsDiagnostic> {
  if (currentAuthSource !== 'firebase') {
    throw new Error('La comprobación de permisos en Firestore requiere autenticación con Firebase.');
  }
  return runCatalogPermissionsReadDiagnostic();
}

