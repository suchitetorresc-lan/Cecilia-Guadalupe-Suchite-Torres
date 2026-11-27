export type DataSourceMode = 'local' | 'firebase';

export type ScreenId =
  | 'home'
  | 'register'
  | 'login'
  | 'catalog'
  | 'product-detail'
  | 'cart'
  | 'order-confirmation'
  | 'order-history'
  | 'admin-dashboard'
  | 'admin-products'
  | 'admin-orders'
  | 'admin-pos'
  | 'admin-reports';

export type UserRole = 'client' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
  createdAt: string;
}

export interface ProductSize {
  label: string;
  servings: string;
  price: number;
}

export type CakeCategory = 'Clásicos' | 'Frutales' | 'Chocolate' | 'Eventos';

export interface Product {
  id: string;
  name: string;
  category: CakeCategory;
  shortDescription: string;
  description: string;
  ingredients: string[];
  flavorNotes: string;
  imageUrl: string;
  featured: boolean;
  available: boolean;
  sizes: ProductSize[];
  sizePrices?: Record<string, number>;
  createdAt: string;
  updatedAt?: string;
  isHistorical?: boolean;
  migratedByUid?: string;
}

export interface CartItem {
  key: string;
  productId: string;
  productName: string;
  imageUrl: string;
  sizeLabel: string;
  servings: string;
  unitPrice: number;
  quantity: number;
  dedication: string;
}

export type OrderStatus =
  | 'Pendiente'
  | 'Confirmado'
  | 'En preparación'
  | 'Listo para recoger'
  | 'Listo para entrega'
  | 'Entregado'
  | 'Cancelado';

export type DeliveryType = 'Envío a domicilio' | 'Recoger en sucursal';
export type PaymentMethod =
  | 'Efectivo al recoger'
  | 'Efectivo contra entrega'
  | 'Efectivo en tienda'
  | 'Transferencia bancaria';

export interface OrderItem {
  productId: string;
  productName: string;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  dedication: string;
}

export interface Order {
  id: string;
  folio: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryType: DeliveryType;
  deliveryAddress: string;
  deliveryDate: string;
  paymentMethod: PaymentMethod;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt?: string;
  isHistorical?: boolean;
  migratedByUid?: string;
}

export interface InPersonSale {
  id: string;
  folio: string;
  customerName: string;
  paymentMethod: 'Efectivo' | 'Transferencia';
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  notes: string;
  registeredByUid?: string;
  registeredBy: string;
  createdAt: string;
  isHistorical?: boolean;
  migratedByUid?: string;
}

export interface ReportsSummary {
  period: 'today' | '7d' | '30d' | 'all';
  totalRevenue: number;
  onlineRevenue: number;
  posRevenue: number;
  onlineOrdersCount: number;
  posSalesCount: number;
  averageTicket: number;
  topProducts: Array<{
    productId: string;
    productName: string;
    unitsSold: number;
    revenue: number;
  }>;
  paymentBreakdown: Array<{
    method: string;
    count: number;
    amount: number;
  }>;
  statusBreakdown: Array<{
    status: OrderStatus;
    count: number;
  }>;
}

export type ProductMigrationStatus = 'prepared' | 'migrated' | 'skipped' | 'error';

export interface ProductMigrationItemResult {
  id: string;
  name: string;
  category: CakeCategory;
  status: ProductMigrationStatus;
  sizePrices: Record<string, number>;
  createdAtIso: string;
  isHistorical: true;
  migratedByUid: string;
  message: string;
}

export interface CatalogMigrationSummary {
  sourceFile: string;
  adminUid: string;
  adminEmail: string;
  prepared: number;
  migrated: number;
  skipped: number;
  errors: number;
  executed: boolean;
  executedAt?: string;
  items: ProductMigrationItemResult[];
}

export interface FirestoreReadCheckItem {
  order: number;
  path: string;
  label: string;
  role: 'admin-doc' | 'pending-product' | 'migrated-product';
  ok: boolean;
  exists: boolean;
  fromCache: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  details?: string;
}

export interface CatalogPermissionsDiagnostic {
  checkedAt: string;
  adminUid: string;
  adminEmail: string;
  sessionAuthenticated: boolean;
  adminDocReadable: boolean;
  migratedProductExists: boolean;
  checks: FirestoreReadCheckItem[];
}
