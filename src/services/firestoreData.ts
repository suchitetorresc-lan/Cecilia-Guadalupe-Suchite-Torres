import {
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Unsubscribe,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, DEFAULT_DATA_SOURCE } from '../firebase.ts';
import type {
  CakeCategory,
  CartItem,
  CatalogMigrationSummary,
  CatalogPermissionsDiagnostic,
  DeliveryType,
  FirestoreReadCheckItem,
  InPersonSale,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductMigrationItemResult,
  ProductSize,
  ReportsSummary,
  User,
} from '../types.ts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyFirebaseError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'Ya existe una cuenta registrada con este correo.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Ingresa un correo electrónico válido.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Demasiados intentos seguidos. Espera un momento antes de volver a intentar.';
  }
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as FirestoreErrorInfo;
      if (parsed.error?.includes('Missing or insufficient permissions')) {
        return 'No tienes permisos suficientes en Firestore para realizar esta operación.';
      }
      if (parsed.error) {
        return fallback;
      }
    } catch {
      // fall through
    }
  }
  return raw || fallback;
}

export const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Pendiente',
  'Confirmado',
  'En preparación',
  'Listo para recoger',
  'Listo para entrega',
  'Entregado',
  'Cancelado',
];

export const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'Efectivo al recoger',
  'Efectivo contra entrega',
  'Efectivo en tienda',
  'Transferencia bancaria',
];

export const VALID_CAKE_CATEGORIES: CakeCategory[] = [
  'Clásicos',
  'Frutales',
  'Chocolate',
  'Eventos',
];

export const MAX_FIRESTORE_IMAGE_LENGTH = 700_000;

export function buildSizePrices(sizes: ProductSize[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const s of sizes) {
    const label = s.label.trim();
    if (!label) {
      throw new Error('Cada tamaño debe tener una etiqueta válida.');
    }
    if (Object.prototype.hasOwnProperty.call(map, label)) {
      throw new Error(`El tamaño "${label}" está duplicado. Usa nombres distintos.`);
    }
    const price = Math.round(Number(s.price));
    if (!Number.isFinite(price) || price <= 0 || price > 100_000) {
      throw new Error(`El precio de "${label}" debe ser mayor a 0 y menor o igual a 100,000.`);
    }
    map[label] = price;
  }
  return map;
}

export function isoToTimestamp(iso?: string): Timestamp {
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }
  return Timestamp.now();
}

export function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'seconds' in value &&
    typeof (value as { seconds: number }).seconds === 'number'
  ) {
    const sec = (value as { seconds: number }).seconds;
    const ns = (value as { nanoseconds?: number }).nanoseconds || 0;
    return new Date(sec * 1000 + Math.floor(ns / 1_000_000)).toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

export function sanitizeProductImageUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed || trimmed.length < 5) return null;
  if (trimmed.length > MAX_FIRESTORE_IMAGE_LENGTH) return null;
  if (trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function calculateOrderTotals(
  items: OrderItem[],
  deliveryType: DeliveryType
): { subtotal: number; shippingFee: number; total: number } {
  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const shippingFee =
    deliveryType === 'Envío a domicilio' && subtotal > 0 && subtotal < 900 ? 75 : 0;
  return {
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
  };
}

function mapDocToProduct(docId: string, raw: Record<string, unknown>): Product {
  const rawSizes = Array.isArray(raw.sizes) ? raw.sizes : [];
  const sizes: ProductSize[] = rawSizes.map((s) => {
    const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
    return {
      label: String(obj.label || ''),
      servings: String(obj.servings || ''),
      price: Number(obj.price || 0),
    };
  });

  let sizePrices: Record<string, number> | undefined;
  if (raw.sizePrices && typeof raw.sizePrices === 'object') {
    sizePrices = Object.fromEntries(
      Object.entries(raw.sizePrices as Record<string, unknown>).map(([k, v]) => [k, Number(v)])
    );
  } else if (sizes.length > 0) {
    sizePrices = Object.fromEntries(sizes.map((s) => [s.label, Math.round(s.price)]));
  }

  return {
    id: docId,
    name: String(raw.name || ''),
    category: VALID_CAKE_CATEGORIES.includes(raw.category as CakeCategory)
      ? (raw.category as CakeCategory)
      : 'Clásicos',
    shortDescription: String(raw.shortDescription || ''),
    description: String(raw.description || ''),
    ingredients: Array.isArray(raw.ingredients)
      ? raw.ingredients.map((i) => String(i))
      : [],
    flavorNotes: String(raw.flavorNotes || ''),
    imageUrl: String(raw.imageUrl || ''),
    featured: Boolean(raw.featured),
    available: raw.available !== false,
    sizes,
    sizePrices,
    createdAt: timestampToIso(raw.createdAt),
    ...(raw.updatedAt !== undefined ? { updatedAt: timestampToIso(raw.updatedAt) } : {}),
    ...(raw.isHistorical === true ? { isHistorical: true } : {}),
    ...(typeof raw.migratedByUid === 'string' ? { migratedByUid: raw.migratedByUid } : {}),
  };
}

function mapOrderItems(rawItems: unknown): OrderItem[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems.map((entry) => {
    const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const unitPrice = Number(item.unitPrice || 0);
    const quantity = Number(item.quantity || 1);
    return {
      productId: String(item.productId || ''),
      productName: String(item.productName || ''),
      sizeLabel: String(item.sizeLabel || ''),
      unitPrice,
      quantity,
      subtotal: Number(item.subtotal ?? unitPrice * quantity),
      dedication: String(item.dedication || ''),
    };
  });
}

function mapDocToOrder(docId: string, raw: Record<string, unknown>): Order {
  return {
    id: docId,
    folio: String(raw.folio || ''),
    userId: String(raw.userId || ''),
    customerName: String(raw.customerName || ''),
    customerEmail: String(raw.customerEmail || ''),
    customerPhone: String(raw.customerPhone || ''),
    deliveryType:
      raw.deliveryType === 'Recoger en sucursal' ? 'Recoger en sucursal' : 'Envío a domicilio',
    deliveryAddress: String(raw.deliveryAddress || ''),
    deliveryDate: String(raw.deliveryDate || ''),
    paymentMethod: ALL_PAYMENT_METHODS.includes(raw.paymentMethod as PaymentMethod)
      ? (raw.paymentMethod as PaymentMethod)
      : 'Efectivo contra entrega',
    notes: String(raw.notes || ''),
    items: mapOrderItems(raw.items),
    subtotal: Number(raw.subtotal || 0),
    shippingFee: Number(raw.shippingFee || 0),
    total: Number(raw.total || 0),
    status: ALL_ORDER_STATUSES.includes(raw.status as OrderStatus)
      ? (raw.status as OrderStatus)
      : 'Pendiente',
    createdAt: timestampToIso(raw.createdAt),
    ...(raw.updatedAt !== undefined ? { updatedAt: timestampToIso(raw.updatedAt) } : {}),
    ...(raw.isHistorical === true ? { isHistorical: true } : {}),
    ...(typeof raw.migratedByUid === 'string' ? { migratedByUid: raw.migratedByUid } : {}),
  };
}

function mapDocToInPersonSale(docId: string, raw: Record<string, unknown>): InPersonSale {
  return {
    id: docId,
    folio: String(raw.folio || ''),
    customerName: String(raw.customerName || 'Público general'),
    paymentMethod: raw.paymentMethod === 'Transferencia' ? 'Transferencia' : 'Efectivo',
    items: mapOrderItems(raw.items),
    subtotal: Number(raw.subtotal || 0),
    discount: Number(raw.discount || 0),
    total: Number(raw.total || 0),
    notes: String(raw.notes || ''),
    registeredByUid: typeof raw.registeredByUid === 'string' ? raw.registeredByUid : undefined,
    registeredBy: String(raw.registeredBy || 'Mostrador Dulcette'),
    createdAt: timestampToIso(raw.createdAt),
    ...(raw.isHistorical === true ? { isHistorical: true } : {}),
    ...(typeof raw.migratedByUid === 'string' ? { migratedByUid: raw.migratedByUid } : {}),
  };
}

// ============================================================================
// AUTHENTICATION (Firebase Auth + /admins/{uid} con active: true + /users/{uid})
// ============================================================================

export type AdminVerificationStatus =
  | 'active'
  | 'inactive'
  | 'none'
  | 'permission-denied'
  | 'offline'
  | 'error';

export interface AdminVerificationResult {
  isAdmin: boolean;
  status: AdminVerificationStatus;
  role?: 'admin' | 'client';
  adminUser?: User;
  errorMessage?: string;
}

export interface FirebaseSessionPayload {
  token: string;
  user: User;
  adminStatus: 'active' | 'none';
}

export type FirebaseAuthEvent =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'authenticated'; session: FirebaseSessionPayload }
  | {
      kind: 'error';
      status: 'inactive' | 'permission-denied' | 'offline' | 'error';
      errorMessage: string;
      uid: string;
      email: string;
    };

function validateAdminDocFields(
  fbUser: FirebaseUser,
  data: Record<string, unknown>
): AdminVerificationResult {
  const authEmail = (fbUser.email || '').trim().toLowerCase();
  const docUid = typeof data.uid === 'string' ? data.uid.trim() : '';
  const docIdField = typeof data.id === 'string' ? data.id.trim() : '';
  const docEmail = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const docRole = typeof data.role === 'string' ? data.role.trim() : '';
  const docName =
    typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : fbUser.displayName || 'Administrador Dulcette';

  const reasons: string[] = [];
  if (!docUid || docUid !== fbUser.uid) {
    reasons.push(`uid ("${String(data.uid ?? 'ausente')}") no coincide con "${fbUser.uid}"`);
  }
  if (data.id !== undefined && docIdField !== fbUser.uid) {
    reasons.push(`id ("${String(data.id)}") no coincide con "${fbUser.uid}"`);
  }
  if (!docEmail || !authEmail || docEmail !== authEmail) {
    reasons.push(`email ("${docEmail || 'ausente'}") no coincide con "${authEmail || 'sin correo'}"`);
  }
  if (docRole !== 'admin') {
    reasons.push(`role es "${String(data.role ?? 'ausente')}" en lugar de "admin"`);
  }
  if (data.active !== true) {
    reasons.push(`active es ${String(data.active)} en lugar de true`);
  }

  if (reasons.length > 0) {
    console.warn('[Dulcette Auth] Validación fallida en /admins/' + fbUser.uid, reasons);
    return {
      isAdmin: false,
      status: 'inactive',
      role: 'client',
      errorMessage: `El documento /admins/${fbUser.uid} no autoriza acceso de administrador: ${reasons.join('; ')}.`,
    };
  }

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
}

async function fetchAdminDocViaRestFallback(
  fbUser: FirebaseUser
): Promise<
  | { ok: true; exists: boolean; data?: Record<string, unknown> }
  | { ok: false; status: 'permission-denied' | 'offline' | 'error'; errorMessage: string }
> {
  try {
    const idToken = await fbUser.getIdToken();
    const url = `https://firestore.googleapis.com/v1/projects/dulcette-pasteleria/databases/(default)/documents/admins/${encodeURIComponent(fbUser.uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (res.status === 404) {
      return { ok: true, exists: false };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: 'permission-denied',
        errorMessage: `Firestore denegó la lectura de /admins/${fbUser.uid} (HTTP ${res.status}). Verifica en Firebase Console que las reglas permitan leer /admins/{uid} cuando request.auth.uid == uid.`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: 'offline',
        errorMessage: `No se pudo leer /admins/${fbUser.uid} en Firestore (HTTP ${res.status}).`,
      };
    }

    const json = (await res.json()) as {
      fields?: Record<string, { stringValue?: string; booleanValue?: boolean; timestampValue?: string }>;
    };
    const fields = json.fields || {};
    const mapped: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(fields)) {
      if (val.stringValue !== undefined) mapped[key] = val.stringValue;
      else if (val.booleanValue !== undefined) mapped[key] = val.booleanValue;
      else if (val.timestampValue !== undefined) mapped[key] = val.timestampValue;
    }
    return { ok: true, exists: true, data: mapped };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: 'offline',
      errorMessage: `No se pudo consultar /admins/${fbUser.uid} en Firestore (${detail}).`,
    };
  }
}

export async function verifyAdminAccountInFirestore(
  fbUser: FirebaseUser
): Promise<AdminVerificationResult> {
  const adminPath = `admins/${fbUser.uid}`;
  const adminRef = doc(db, 'admins', fbUser.uid);

  try {
    let adminSnap = await getDoc(adminRef);

    // Si el SDK devolvió respuesta en caché sin existencia, confirmar directamente con el servidor.
    if (!adminSnap.exists() && adminSnap.metadata.fromCache) {
      try {
        adminSnap = await getDocFromServer(adminRef);
      } catch {
        const rest = await fetchAdminDocViaRestFallback(fbUser);
        if (rest.ok) {
          if (!rest.exists) {
            console.info(`[Dulcette Auth] /${adminPath} no existe en servidor (REST 404).`);
            return { isAdmin: false, status: 'none', role: 'client' };
          }
          return validateAdminDocFields(fbUser, rest.data || {});
        }
        return {
          isAdmin: false,
          status: rest.status,
          errorMessage: rest.errorMessage,
        };
      }
    }

    if (!adminSnap.exists()) {
      console.info(`[Dulcette Auth] Documento /${adminPath} no encontrado (exists=false).`);
      return { isAdmin: false, status: 'none', role: 'client' };
    }

    const rawData = adminSnap.data() as Record<string, unknown>;
    const validation = validateAdminDocFields(fbUser, rawData);
    console.info(`[Dulcette Auth] Lectura /${adminPath}:`, {
      exists: true,
      fromCache: adminSnap.metadata.fromCache,
      roleResolved: validation.role ?? (validation.isAdmin ? 'admin' : 'client'),
      status: validation.status,
    });
    return validation;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    const msg = error instanceof Error ? error.message : String(error);

    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      return {
        isAdmin: false,
        status: 'permission-denied',
        errorMessage: `Firestore denegó la lectura de /${adminPath} para la cuenta ${fbUser.email || fbUser.uid}. Revisa en Firebase Console que las reglas permitan leer /admins/{uid} al propio UID autenticado.`,
      };
    }

    if (
      code === 'unavailable' ||
      msg.includes('the client is offline') ||
      msg.includes('Failed to get document because the client is offline')
    ) {
      const rest = await fetchAdminDocViaRestFallback(fbUser);
      if (rest.ok) {
        if (!rest.exists) {
          return { isAdmin: false, status: 'none', role: 'client' };
        }
        return validateAdminDocFields(fbUser, rest.data || {});
      }
      return {
        isAdmin: false,
        status: rest.status,
        errorMessage: rest.errorMessage,
      };
    }

    return {
      isAdmin: false,
      status: 'error',
      errorMessage: `Error al consultar /${adminPath} en Firestore: ${msg}`,
    };
  }
}

export async function verifyCurrentFirebaseAdmin(): Promise<AdminVerificationResult> {
  if (!auth.currentUser) {
    return { isAdmin: false, status: 'none' };
  }
  return verifyAdminAccountInFirestore(auth.currentUser);
}

export async function resolveFirebaseSession(
  fbUser: FirebaseUser
): Promise<Exclude<FirebaseAuthEvent, { kind: 'loading' } | { kind: 'unauthenticated' }>> {
  const [token, adminCheck] = await Promise.all([
    fbUser.getIdToken(),
    verifyAdminAccountInFirestore(fbUser),
  ]);

  if (adminCheck.isAdmin && adminCheck.role === 'admin' && adminCheck.adminUser) {
    return {
      kind: 'authenticated',
      session: {
        token,
        user: {
          ...adminCheck.adminUser,
          role: 'admin',
        },
        adminStatus: 'active',
      },
    };
  }

  // NUNCA convertir silenciosamente en cliente si hubo error de permisos, lectura, conexión o validación de /admins/{uid}
  if (adminCheck.status !== 'none') {
    return {
      kind: 'error',
      status: adminCheck.status === 'active' ? 'error' : adminCheck.status,
      errorMessage:
        adminCheck.errorMessage ||
        `No se pudo verificar el documento /admins/${fbUser.uid} en Firestore.`,
      uid: fbUser.uid,
      email: fbUser.email || '',
    };
  }

  // Solo si Firestore confirmó explícitamente que /admins/{uid} NO existe, se resuelve el perfil de cliente
  const userPath = `users/${fbUser.uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
    if (userSnap.exists()) {
      const data = userSnap.data() as Record<string, unknown>;
      return {
        kind: 'authenticated',
        session: {
          token,
          user: {
            id: fbUser.uid,
            name: String(data.name || fbUser.displayName || 'Cliente Dulcette'),
            email: String(data.email || fbUser.email || ''),
            phone: String(data.phone || ''),
            address: String(data.address || ''),
            role: 'client',
            createdAt: timestampToIso(data.createdAt),
          },
          adminStatus: 'none',
        },
      };
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isPermDenied =
      msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied');
    if (!isPermDenied || DEFAULT_DATA_SOURCE === 'firebase') {
      return {
        kind: 'error',
        status: isPermDenied ? 'permission-denied' : 'error',
        errorMessage: `Error al consultar /${userPath} en Firestore: ${msg}`,
        uid: fbUser.uid,
        email: fbUser.email || '',
      };
    }
  }

  return {
    kind: 'authenticated',
    session: {
      token,
      user: {
        id: fbUser.uid,
        name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Cliente Dulcette',
        email: fbUser.email || '',
        phone: '',
        address: '',
        role: 'client',
        createdAt: new Date().toISOString(),
      },
      adminStatus: 'none',
    },
  };
}

export async function registerClientWithFirebase(
  params: {
    name: string;
    email: string;
    phone: string;
    address: string;
    password: string;
  },
  options?: { requireFirestoreProfile?: boolean }
): Promise<FirebaseSessionPayload> {
  const cleanName = params.name.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanPhone = params.phone.trim().slice(0, 30);
  const cleanAddress = params.address.trim().slice(0, 240);

  if (cleanName.length < 2 || cleanName.length > 120) {
    throw new Error('Ingresa un nombre válido (entre 2 y 120 caracteres).');
  }
  if (!cleanEmail.includes('@') || cleanEmail.length > 160) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  if (params.password.length < 6) {
    throw new Error('La contraseña debe tener al menos 6 caracteres.');
  }

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
  const uid = cred.user.uid;
  const path = `users/${uid}`;

  await updateProfile(cred.user, { displayName: cleanName }).catch(() => {
    // non-fatal if displayName update fails
  });

  try {
    await setDoc(doc(db, 'users', uid), {
      id: uid,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      address: cleanAddress,
      role: 'client',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isPermDenied =
      msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied');
    if (options?.requireFirestoreProfile || !isPermDenied) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    console.warn(
      `Registro de cliente completado en Firebase Auth (${uid}); el perfil en ${path} quedó pendiente por reglas de Firestore.`
    );
  }

  const token = await cred.user.getIdToken();
  return {
    token,
    user: {
      id: uid,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      address: cleanAddress,
      role: 'client',
      createdAt: new Date().toISOString(),
    },
    adminStatus: 'none',
  };
}

export async function loginWithFirebase(
  email: string,
  password: string
): Promise<FirebaseSessionPayload> {
  const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  const resolved = await resolveFirebaseSession(cred.user);
  if (resolved.kind === 'error') {
    throw new Error(resolved.errorMessage);
  }
  return resolved.session;
}

export async function retryCurrentFirebaseSession(): Promise<
  Exclude<FirebaseAuthEvent, { kind: 'loading' }>
> {
  if (!auth.currentUser) {
    return { kind: 'unauthenticated' };
  }
  return resolveFirebaseSession(auth.currentUser);
}

export async function logoutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeFirebaseAuth(
  onEvent: (event: FirebaseAuthEvent) => void
): Unsubscribe {
  let seq = 0;
  return onIdTokenChanged(auth, async (fbUser) => {
    const currentSeq = ++seq;
    if (!fbUser) {
      onEvent({ kind: 'unauthenticated' });
      return;
    }
    onEvent({ kind: 'loading' });
    try {
      const resolved = await resolveFirebaseSession(fbUser);
      if (currentSeq !== seq) return;
      onEvent(resolved);
    } catch (error) {
      if (currentSeq !== seq) return;
      const msg = error instanceof Error ? error.message : String(error);
      onEvent({
        kind: 'error',
        status: 'error',
        errorMessage: `Error al verificar la sesión de Firebase (${fbUser.email || fbUser.uid}): ${msg}`,
        uid: fbUser.uid,
        email: fbUser.email || '',
      });
    }
  });
}

// ============================================================================
// PRODUCTS (/products)
// ============================================================================

export async function fetchProductsFromFirestore(includeUnavailable: boolean): Promise<Product[]> {
  const path = 'products';
  try {
    const q = includeUnavailable
      ? query(collection(db, 'products'))
      : query(collection(db, 'products'), where('available', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToProduct(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function validateAndBuildProductFields(input: {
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
}) {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    throw new Error('El nombre del pastel debe tener entre 2 y 120 caracteres.');
  }
  if (!VALID_CAKE_CATEGORIES.includes(input.category)) {
    throw new Error('Selecciona una categoría válida.');
  }
  const shortDescription = input.shortDescription.trim();
  if (shortDescription.length > 240) {
    throw new Error('El resumen breve no puede superar 240 caracteres.');
  }
  const description = input.description.trim();
  if (description.length > 1500) {
    throw new Error('La descripción completa no puede superar 1500 caracteres.');
  }
  const flavorNotes = input.flavorNotes.trim();
  if (flavorNotes.length > 240) {
    throw new Error('Las notas de sabor no pueden superar 240 caracteres.');
  }
  const safeImage = sanitizeProductImageUrl(input.imageUrl);
  if (!safeImage) {
    throw new Error(
      'Imagen inválida. Usa galería local, URL https:// o archivo PNG/JPG/WEBP menor a ~500 KB.'
    );
  }
  const rawNonEmptyIngredients = input.ingredients
    .map((i) => i.trim())
    .filter((i) => i.length > 0);
  if (rawNonEmptyIngredients.length > 15) {
    throw new Error('Puedes registrar máximo 15 ingredientes.');
  }
  if (rawNonEmptyIngredients.some((i) => i.length > 60)) {
    throw new Error('Cada ingrediente debe tener máximo 60 caracteres.');
  }
  const ingredients = rawNonEmptyIngredients;
  if (!Array.isArray(input.sizes) || input.sizes.length < 1 || input.sizes.length > 6) {
    throw new Error('Agrega entre 1 y 6 tamaños con su precio.');
  }

  const parsedSizes: ProductSize[] = input.sizes.map((s) => ({
    label: s.label.trim().slice(0, 50),
    servings: (s.servings || '').trim().slice(0, 60) || 'Porciones estándar',
    price: Math.round(Number(s.price)),
  }));
  const sizePrices = buildSizePrices(parsedSizes);

  return {
    name,
    category: input.category,
    shortDescription,
    description,
    ingredients,
    flavorNotes,
    imageUrl: safeImage,
    featured: Boolean(input.featured),
    available: Boolean(input.available),
    sizes: parsedSizes,
    sizePrices,
  };
}

export async function createProductInFirestore(input: {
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
}): Promise<Product> {
  const fields = validateAndBuildProductFields(input);
  const productId = `cake-${crypto.randomUUID().slice(0, 8)}`;
  const path = `products/${productId}`;

  try {
    await setDoc(doc(db, 'products', productId), {
      id: productId,
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    id: productId,
    ...fields,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateProductInFirestore(
  existing: Product,
  patch: Partial<{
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
  }>
): Promise<Product> {
  const merged = validateAndBuildProductFields({
    name: patch.name ?? existing.name,
    category: patch.category ?? existing.category,
    shortDescription: patch.shortDescription ?? existing.shortDescription,
    description: patch.description ?? existing.description,
    ingredients: patch.ingredients ?? existing.ingredients,
    flavorNotes: patch.flavorNotes ?? existing.flavorNotes,
    imageUrl: patch.imageUrl ?? existing.imageUrl,
    featured: patch.featured ?? existing.featured,
    available: patch.available ?? existing.available,
    sizes: patch.sizes ?? existing.sizes,
  });

  const path = `products/${existing.id}`;
  const payload: Record<string, unknown> = {
    id: existing.id,
    ...merged,
    createdAt: isoToTimestamp(existing.createdAt),
    updatedAt: serverTimestamp(),
  };

  if (existing.isHistorical && existing.migratedByUid) {
    payload.isHistorical = true;
    payload.migratedByUid = existing.migratedByUid;
  }

  try {
    await setDoc(doc(db, 'products', existing.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    ...existing,
    ...merged,
    updatedAt: new Date().toISOString(),
  };
}

export async function deleteProductInFirestore(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// ORDERS (/orders)
// ============================================================================

export async function fetchMyOrdersFromFirestore(userId: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, 'orders'), where('userId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToOrder(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersFromFirestore(): Promise<Order[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(collection(db, 'orders'));
    return snap.docs
      .map((d) => mapDocToOrder(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOrderInFirestore(params: {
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
  if (!auth.currentUser) {
    throw new Error('Debes iniciar sesión para confirmar tu pedido.');
  }
  if (params.cartItems.length === 0 || params.cartItems.length > 8) {
    throw new Error('Tu pedido debe tener entre 1 y 8 líneas de pasteles.');
  }

  const customerName = (params.customerName.trim() || params.user.name).slice(0, 120);
  if (customerName.length < 2) {
    throw new Error('Ingresa el nombre de quien recibe el pedido.');
  }
  const customerPhone = (params.customerPhone.trim() || params.user.phone).slice(0, 30);
  const deliveryAddress =
    params.deliveryType === 'Recoger en sucursal'
      ? 'Sucursal Dulcette Atelier'
      : params.deliveryAddress.trim().slice(0, 240);

  if (params.deliveryType === 'Envío a domicilio' && deliveryAddress.length < 5) {
    throw new Error('Ingresa una dirección completa para el envío.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.deliveryDate.trim())) {
    throw new Error('Selecciona una fecha válida de entrega.');
  }
  if (!ALL_PAYMENT_METHODS.includes(params.paymentMethod)) {
    throw new Error('Selecciona un método de pago gratuito válido.');
  }

  const verifiedItems: OrderItem[] = [];
  for (const cartItem of params.cartItems) {
    let product = params.catalogProducts.find((p) => p.id === cartItem.productId && p.available);
    if (!product) {
      const snap = await getDoc(doc(db, 'products', cartItem.productId));
      if (snap.exists()) {
        const mapped = mapDocToProduct(snap.id, snap.data() as Record<string, unknown>);
        if (mapped.available) product = mapped;
      }
    }
    if (!product) {
      throw new Error(`El pastel "${cartItem.productName}" ya no está disponible.`);
    }
    const sizeObj = product.sizes.find((s) => s.label === cartItem.sizeLabel);
    if (!sizeObj) {
      throw new Error(`Tamaño no válido para "${product.name}".`);
    }
    const qty = Number(cartItem.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw new Error('Cantidad inválida en el pedido (mínimo 1, máximo 50).');
    }
    const unitPrice = Math.round(sizeObj.price);
    verifiedItems.push({
      productId: product.id,
      productName: product.name,
      sizeLabel: sizeObj.label,
      unitPrice,
      quantity: qty,
      subtotal: unitPrice * qty,
      dedication: (cartItem.dedication || '').trim().slice(0, 80),
    });
  }

  const { subtotal, shippingFee, total } = calculateOrderTotals(verifiedItems, params.deliveryType);
  const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
  const folio = `DUL-${Date.now().toString(36).toUpperCase()}`;
  const cleanNotes = params.notes.trim().slice(0, 240);
  const path = `orders/${orderId}`;

  const docPayload = {
    id: orderId,
    folio,
    userId: auth.currentUser.uid,
    customerName,
    customerEmail: params.user.email,
    customerPhone,
    deliveryType: params.deliveryType,
    deliveryAddress,
    deliveryDate: params.deliveryDate.trim(),
    paymentMethod: params.paymentMethod,
    notes: cleanNotes,
    items: verifiedItems,
    subtotal,
    shippingFee,
    total,
    status: 'Pendiente' as OrderStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    ...docPayload,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  nextStatus: OrderStatus
): Promise<Order> {
  if (!ALL_ORDER_STATUSES.includes(nextStatus)) {
    throw new Error('Estado de pedido inválido.');
  }
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(doc(db, 'orders', orderId));
    if (!updatedSnap.exists()) {
      throw new Error('Pedido no encontrado después de actualizar.');
    }
    return mapDocToOrder(updatedSnap.id, updatedSnap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// IN-PERSON SALES (/inPersonSales) & REPORTS
// ============================================================================

export async function fetchSalesFromFirestore(): Promise<InPersonSale[]> {
  const path = 'inPersonSales';
  try {
    const snap = await getDocs(collection(db, 'inPersonSales'));
    return snap.docs
      .map((d) => mapDocToInPersonSale(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createInPersonSaleInFirestore(params: {
  adminName: string;
  customerName: string;
  paymentMethod: 'Efectivo' | 'Transferencia';
  discount: number;
  notes: string;
  items: Array<{ productId: string; sizeLabel: string; quantity: number }>;
  catalogProducts: Product[];
}): Promise<InPersonSale> {
  if (!auth.currentUser) {
    throw new Error('Debes iniciar sesión como administrador.');
  }
  if (params.items.length === 0 || params.items.length > 10) {
    throw new Error('El ticket debe incluir entre 1 y 10 líneas.');
  }
  if (params.paymentMethod !== 'Efectivo' && params.paymentMethod !== 'Transferencia') {
    throw new Error('Selecciona Efectivo o Transferencia.');
  }

  const verifiedItems: OrderItem[] = [];
  for (const raw of params.items) {
    const product = params.catalogProducts.find((p) => p.id === raw.productId);
    if (!product) {
      throw new Error('Uno de los pasteles no se encontró en el catálogo.');
    }
    const sizeObj = product.sizes.find((s) => s.label === raw.sizeLabel);
    if (!sizeObj) {
      throw new Error(`Tamaño inválido para "${product.name}".`);
    }
    const qty = Number(raw.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      throw new Error('Cantidad inválida en ticket (1 a 100).');
    }
    const unitPrice = Math.round(sizeObj.price);
    verifiedItems.push({
      productId: product.id,
      productName: product.name,
      sizeLabel: sizeObj.label,
      unitPrice,
      quantity: qty,
      subtotal: unitPrice * qty,
      dedication: '',
    });
  }

  const subtotal = verifiedItems.reduce((sum, i) => sum + i.subtotal, 0);
  const safeDiscount = Math.max(0, Math.min(subtotal, Math.round(Number(params.discount) || 0)));
  const total = subtotal - safeDiscount;
  const saleId = `pos-${crypto.randomUUID().slice(0, 8)}`;
  const folio = `VTA-${Date.now().toString(36).toUpperCase()}`;
  const cleanCustomer = (params.customerName.trim() || 'Público general').slice(0, 120);
  const cleanNotes = params.notes.trim().slice(0, 200);
  const registeredBy = (params.adminName.trim() || 'Administración Dulcette').slice(0, 120);
  const path = `inPersonSales/${saleId}`;

  const docPayload = {
    id: saleId,
    folio,
    customerName: cleanCustomer,
    paymentMethod: params.paymentMethod,
    items: verifiedItems,
    subtotal,
    discount: safeDiscount,
    total,
    notes: cleanNotes,
    registeredByUid: auth.currentUser.uid,
    registeredBy,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'inPersonSales', saleId), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...docPayload,
    createdAt: new Date().toISOString(),
  };
}

export function computeReportsSummary(
  orders: Order[],
  sales: InPersonSale[],
  period: ReportsSummary['period']
): ReportsSummary {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const withinPeriod = (iso: string): boolean => {
    if (period === 'all') return true;
    const t = new Date(iso).getTime();
    if (period === 'today') return t >= startOfToday;
    const days = period === '7d' ? 7 : 30;
    return t >= now.getTime() - days * 24 * 60 * 60 * 1000;
  };

  const validOrders = orders.filter((o) => o.status !== 'Cancelado' && withinPeriod(o.createdAt));
  const periodOrdersAll = orders.filter((o) => withinPeriod(o.createdAt));
  const periodSales = sales.filter((s) => withinPeriod(s.createdAt));

  const onlineRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const posRevenue = periodSales.reduce((sum, s) => sum + s.total, 0);
  const totalRevenue = onlineRevenue + posRevenue;
  const totalTx = validOrders.length + periodSales.length;
  const averageTicket = totalTx > 0 ? Math.round(totalRevenue / totalTx) : 0;

  const productMap = new Map<
    string,
    { productId: string; productName: string; unitsSold: number; revenue: number }
  >();
  const accumulateItem = (item: OrderItem) => {
    const curr = productMap.get(item.productId) || {
      productId: item.productId,
      productName: item.productName,
      unitsSold: 0,
      revenue: 0,
    };
    curr.unitsSold += item.quantity;
    curr.revenue += item.subtotal;
    productMap.set(item.productId, curr);
  };

  validOrders.forEach((o) => o.items.forEach(accumulateItem));
  periodSales.forEach((s) => s.items.forEach(accumulateItem));

  const paymentMap = new Map<string, { method: string; count: number; amount: number }>();
  const addPayment = (method: string, amount: number) => {
    const curr = paymentMap.get(method) || { method, count: 0, amount: 0 };
    curr.count += 1;
    curr.amount += amount;
    paymentMap.set(method, curr);
  };
  validOrders.forEach((o) => addPayment(o.paymentMethod, o.total));
  periodSales.forEach((s) => addPayment(`${s.paymentMethod} (Mostrador)`, s.total));

  const statusCounts = new Map<OrderStatus, number>();
  ALL_ORDER_STATUSES.forEach((st) => statusCounts.set(st, 0));
  periodOrdersAll.forEach((o) => statusCounts.set(o.status, (statusCounts.get(o.status) || 0) + 1));

  return {
    period,
    totalRevenue,
    onlineRevenue,
    posRevenue,
    onlineOrdersCount: validOrders.length,
    posSalesCount: periodSales.length,
    averageTicket,
    topProducts: Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue),
    paymentBreakdown: Array.from(paymentMap.values()).sort((a, b) => b.amount - a.amount),
    statusBreakdown: Array.from(statusCounts.entries()).map(([status, count]) => ({ status, count })),
  };
}

// ============================================================================
// HISTORICAL MIGRATION PAYLOAD BUILDERS (not auto-executed)
// ============================================================================

export function buildHistoricalProductPayload(product: Product, adminUid: string) {
  const cleanId = (product.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    throw new Error(`El ID del producto ("${product.id}") no cumple el formato válido de Firestore.`);
  }
  const cleanAdminUid = (adminUid || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanAdminUid)) {
    throw new Error('El UID del administrador autenticado es obligatorio para la migración histórica.');
  }
  const parsedCreatedAt = new Date(product.createdAt);
  if (!product.createdAt || Number.isNaN(parsedCreatedAt.getTime())) {
    throw new Error(`La fecha createdAt ("${String(product.createdAt)}") de "${product.name}" no es válida.`);
  }
  if (parsedCreatedAt.getTime() >= Date.now()) {
    throw new Error(`La fecha createdAt de "${product.name}" debe ser anterior a la hora actual para migración histórica.`);
  }

  const fields = validateAndBuildProductFields({
    name: product.name,
    category: product.category,
    shortDescription: product.shortDescription,
    description: product.description,
    ingredients: Array.isArray(product.ingredients) ? product.ingredients : [],
    flavorNotes: product.flavorNotes,
    imageUrl: product.imageUrl,
    featured: product.featured,
    available: product.available,
    sizes: Array.isArray(product.sizes) ? product.sizes : [],
  });

  return {
    id: cleanId,
    ...fields,
    createdAt: isoToTimestamp(parsedCreatedAt.toISOString()),
    isHistorical: true as const,
    migratedByUid: cleanAdminUid,
  };
}

export type HistoricalProductPayload = ReturnType<typeof buildHistoricalProductPayload>;

async function requireVerifiedAdminForMigration(): Promise<{ uid: string; email: string }> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Debes iniciar sesión con tu cuenta administradora de Firebase antes de preparar o ejecutar la migración.');
  }
  await fbUser.getIdToken(true);
  const adminCheck = await verifyCurrentFirebaseAdmin();
  if (!adminCheck.isAdmin || adminCheck.role !== 'admin' || adminCheck.status !== 'active') {
    throw new Error(
      adminCheck.errorMessage ||
        `La cuenta ${fbUser.email || fbUser.uid} no está autorizada como administradora activa en /admins/${fbUser.uid}.`
    );
  }
  return {
    uid: fbUser.uid,
    email: adminCheck.adminUser?.email || fbUser.email || '',
  };
}

export async function prepareCatalogProductsMigration(
  sourceProducts: Product[],
  sourceFile = 'data/dulcette-db.json'
): Promise<CatalogMigrationSummary> {
  const { uid, email } = await requireVerifiedAdminForMigration();
  const items: ProductMigrationItemResult[] = [];
  let prepared = 0;
  let errors = 0;

  for (const product of sourceProducts) {
    try {
      const payload = buildHistoricalProductPayload(product, uid);
      prepared += 1;
      items.push({
        id: payload.id,
        name: payload.name,
        category: payload.category,
        status: 'prepared',
        sizePrices: payload.sizePrices,
        createdAtIso: payload.createdAt.toDate().toISOString(),
        isHistorical: payload.isHistorical,
        migratedByUid: payload.migratedByUid,
        message: 'Validado y listo para comprobar existencia en Firestore (sin escritura ejecutada).',
      });
    } catch (error) {
      errors += 1;
      items.push({
        id: String(product?.id || '(sin id)'),
        name: String(product?.name || '(sin nombre)'),
        category: VALID_CAKE_CATEGORIES.includes(product?.category) ? product.category : 'Clásicos',
        status: 'error',
        sizePrices: {},
        createdAtIso: String(product?.createdAt || ''),
        isHistorical: true,
        migratedByUid: uid,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    sourceFile,
    adminUid: uid,
    adminEmail: email,
    prepared,
    migrated: 0,
    skipped: 0,
    errors,
    executed: false,
    items,
  };
}

let productMigrationInFlight = false;

export async function executeCatalogProductsMigration(
  sourceProducts: Product[],
  sourceFile = 'data/dulcette-db.json'
): Promise<CatalogMigrationSummary> {
  if (productMigrationInFlight) {
    throw new Error('Ya hay una migración de catálogo en curso en esta sesión. Espera a que finalice.');
  }

  productMigrationInFlight = true;
  try {
    const { uid, email } = await requireVerifiedAdminForMigration();
    const validatedPayloads: HistoricalProductPayload[] = [];
    const precheckItems: ProductMigrationItemResult[] = [];
    let validationErrors = 0;

    // 1. Pre-validación completa de todos los productos antes de cualquier escritura en Firestore
    for (const product of sourceProducts) {
      try {
        const payload = buildHistoricalProductPayload(product, uid);
        validatedPayloads.push(payload);
        precheckItems.push({
          id: payload.id,
          name: payload.name,
          category: payload.category,
          status: 'prepared',
          sizePrices: payload.sizePrices,
          createdAtIso: payload.createdAt.toDate().toISOString(),
          isHistorical: payload.isHistorical,
          migratedByUid: payload.migratedByUid,
          message: 'Validado y listo para transacción en Firestore.',
        });
      } catch (error) {
        validationErrors += 1;
        precheckItems.push({
          id: String(product?.id || '(sin id)'),
          name: String(product?.name || '(sin nombre)'),
          category: VALID_CAKE_CATEGORIES.includes(product?.category) ? product.category : 'Clásicos',
          status: 'error',
          sizePrices: {},
          createdAtIso: String(product?.createdAt || ''),
          isHistorical: true,
          migratedByUid: uid,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (validationErrors > 0 || validatedPayloads.length !== 6) {
      return {
        sourceFile,
        adminUid: uid,
        adminEmail: email,
        prepared: validatedPayloads.length,
        migrated: 0,
        skipped: 0,
        errors:
          validationErrors > 0
            ? validationErrors
            : 1,
        executed: false,
        items:
          validatedPayloads.length !== 6 && validationErrors === 0
            ? [
                ...precheckItems,
                {
                  id: 'catalog-count',
                  name: 'Validación de lote',
                  category: 'Clásicos',
                  status: 'error',
                  sizePrices: {},
                  createdAtIso: '',
                  isHistorical: true,
                  migratedByUid: uid,
                  message: `Se esperaban exactamente 6 productos válidos antes de migrar (encontrados: ${validatedPayloads.length}).`,
                },
              ]
            : precheckItems,
      };
    }

    // 2. Transacción atómica por documento: garantiza que nunca se sobrescriba un producto existente,
    //    incluso ante ejecuciones simultáneas en múltiples pestañas o clientes.
    const items: ProductMigrationItemResult[] = [];
    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    for (const payload of validatedPayloads) {
      const docRef = doc(db, 'products', payload.id);
      const payloadFieldNames = Object.keys(payload);
      let currentPhase: 'transaction.get (lectura)' | 'transaction.set / commit (escritura)' =
        'transaction.get (lectura)';

      try {
        const outcome = await runTransaction(db, async (transaction) => {
          currentPhase = 'transaction.get (lectura)';
          const existingSnap = await transaction.get(docRef);
          if (existingSnap.exists()) {
            return 'skipped' as const;
          }
          currentPhase = 'transaction.set / commit (escritura)';
          transaction.set(docRef, payload);
          return 'migrated' as const;
        });

        if (outcome === 'skipped') {
          skipped += 1;
          items.push({
            id: payload.id,
            name: payload.name,
            category: payload.category,
            status: 'skipped',
            sizePrices: payload.sizePrices,
            createdAtIso: payload.createdAt.toDate().toISOString(),
            isHistorical: payload.isHistorical,
            migratedByUid: payload.migratedByUid,
            message: `Omitido: el documento /products/${payload.id} ya existe en Firestore (no se sobrescribió).`,
          });
        } else {
          migrated += 1;
          items.push({
            id: payload.id,
            name: payload.name,
            category: payload.category,
            status: 'migrated',
            sizePrices: payload.sizePrices,
            createdAtIso: payload.createdAt.toDate().toISOString(),
            isHistorical: payload.isHistorical,
            migratedByUid: payload.migratedByUid,
            message: `Migrado correctamente a /products/${payload.id} mediante transacción atómica (createdAt Timestamp, sizePrices e isHistorical: true).`,
          });
        }
      } catch (error) {
        errors += 1;
        const rawCode =
          error &&
          typeof error === 'object' &&
          'code' in error &&
          typeof (error as { code?: unknown }).code === 'string'
            ? (error as { code: string }).code
            : 'unknown';
        const rawMessage =
          error &&
          typeof error === 'object' &&
          'message' in error &&
          typeof (error as { message?: unknown }).message === 'string'
            ? (error as { message: string }).message
            : error instanceof Error
              ? error.message
              : String(error);

        console.error('[Dulcette Migration] Error en transacción de producto:', {
          productId: payload.id,
          productName: payload.name,
          phase: currentPhase,
          code: rawCode,
          message: rawMessage,
          payloadFields: payloadFieldNames,
        });

        items.push({
          id: payload.id,
          name: payload.name,
          category: payload.category,
          status: 'error',
          sizePrices: payload.sizePrices,
          createdAtIso: payload.createdAt.toDate().toISOString(),
          isHistorical: payload.isHistorical,
          migratedByUid: payload.migratedByUid,
          message: `Producto "${payload.name}" (${payload.id}) falló en fase [${currentPhase}] · code: ${rawCode} · mensaje: ${rawMessage} · campos payload: [${payloadFieldNames.join(', ')}]`,
        });
      }
    }

    return {
      sourceFile,
      adminUid: uid,
      adminEmail: email,
      prepared: validatedPayloads.length,
      migrated,
      skipped,
      errors,
      executed: true,
      executedAt: new Date().toISOString(),
      items,
    };
  } finally {
    productMigrationInFlight = false;
  }
}

export async function runCatalogPermissionsReadDiagnostic(): Promise<CatalogPermissionsDiagnostic> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error(
      'Debes iniciar sesión con tu cuenta administradora de Firebase antes de comprobar permisos en Firestore.'
    );
  }

  const readSingleFromServer = async (params: {
    order: number;
    collectionName: 'admins' | 'products';
    docId: string;
    label: string;
    role: FirestoreReadCheckItem['role'];
  }): Promise<FirestoreReadCheckItem> => {
    const path = `/${params.collectionName}/${params.docId}`;
    const docRef = doc(db, params.collectionName, params.docId);

    try {
      const snap = await getDocFromServer(docRef);
      const exists = snap.exists();
      let details: string | undefined;

      if (exists) {
        const data = snap.data() as Record<string, unknown>;
        if (params.role === 'admin-doc') {
          const uidMatch = data.uid === fbUser.uid;
          const roleVal = String(data.role ?? '(ausente)');
          const activeVal = data.active === true;
          details = `Existe en servidor (uid coincide: ${uidMatch ? 'sí' : 'no'}, role: "${roleVal}", active: ${String(activeVal)}).`;
        } else {
          details = `Existe en servidor (available: ${String(data.available)}, isHistorical: ${String(Boolean(data.isHistorical))}).`;
        }
      } else {
        details = 'Lectura permitida desde el servidor; el documento aún no existe.';
      }

      return {
        order: params.order,
        path,
        label: params.label,
        role: params.role,
        ok: true,
        exists,
        fromCache: snap.metadata.fromCache,
        errorCode: null,
        errorMessage: null,
        details,
      };
    } catch (error) {
      const errorCode =
        error &&
        typeof error === 'object' &&
        'code' in error &&
        typeof (error as { code?: unknown }).code === 'string'
          ? (error as { code: string }).code
          : 'unknown';
      const errorMessage =
        error &&
        typeof error === 'object' &&
        'message' in error &&
        typeof (error as { message?: unknown }).message === 'string'
          ? (error as { message: string }).message
          : error instanceof Error
            ? error.message
            : String(error);

      return {
        order: params.order,
        path,
        label: params.label,
        role: params.role,
        ok: false,
        exists: false,
        fromCache: false,
        errorCode,
        errorMessage,
        details: `Lectura rechazada por el servidor (${errorCode}).`,
      };
    }
  };

  const checks: FirestoreReadCheckItem[] = [
    await readSingleFromServer({
      order: 1,
      collectionName: 'admins',
      docId: fbUser.uid,
      label: 'Documento de administrador (/admins/{uid})',
      role: 'admin-doc',
    }),
    await readSingleFromServer({
      order: 2,
      collectionName: 'products',
      docId: 'cake-fresa-chantilly',
      label: 'Nube de Fresa & Chantilly (pendiente)',
      role: 'pending-product',
    }),
    await readSingleFromServer({
      order: 3,
      collectionName: 'products',
      docId: 'cake-frambuesa-rosa',
      label: 'Atelier Rosa & Frambuesa (pendiente)',
      role: 'pending-product',
    }),
    await readSingleFromServer({
      order: 4,
      collectionName: 'products',
      docId: 'cake-vainilla-perlas',
      label: 'Perlas de Vainilla & Almendra (pendiente)',
      role: 'pending-product',
    }),
    await readSingleFromServer({
      order: 5,
      collectionName: 'products',
      docId: 'cake-chocolate-avellana',
      label: 'Cacao Oscuro & Praliné (pendiente)',
      role: 'pending-product',
    }),
    await readSingleFromServer({
      order: 6,
      collectionName: 'products',
      docId: 'cake-limon-manzanilla',
      label: 'Limón Meyer & Manzanilla (pendiente)',
      role: 'pending-product',
    }),
    await readSingleFromServer({
      order: 7,
      collectionName: 'products',
      docId: 'cake-gran-ceremonia',
      label: 'Grand Coquette Tres Pisos (migrado)',
      role: 'migrated-product',
    }),
  ];

  const adminDocCheck = checks[0];
  const migratedProductCheck = checks[6];

  console.info('[Dulcette Diagnostic] Comprobación de permisos (solo lectura, getDocFromServer):', {
    uid: fbUser.uid,
    checks: checks.map((c) => ({
      order: c.order,
      path: c.path,
      ok: c.ok,
      exists: c.exists,
      errorCode: c.errorCode,
    })),
  });

  return {
    checkedAt: new Date().toISOString(),
    adminUid: fbUser.uid,
    adminEmail: fbUser.email || '',
    sessionAuthenticated: true,
    adminDocReadable: Boolean(adminDocCheck?.ok && adminDocCheck.exists),
    migratedProductExists: Boolean(migratedProductCheck?.ok && migratedProductCheck.exists),
    checks,
  };
}


export function buildHistoricalOrderPayload(order: Order, adminUid: string) {
  return {
    id: order.id,
    folio: order.folio,
    userId: order.userId,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    deliveryType: order.deliveryType,
    deliveryAddress: order.deliveryAddress,
    deliveryDate: order.deliveryDate,
    paymentMethod: order.paymentMethod,
    notes: (order.notes || '').slice(0, 240),
    items: order.items.map((item) => ({
      ...item,
      dedication: (item.dedication || '').slice(0, 80),
    })),
    subtotal: order.subtotal,
    shippingFee: order.shippingFee,
    total: order.total,
    status: order.status,
    createdAt: isoToTimestamp(order.createdAt),
    isHistorical: true as const,
    migratedByUid: adminUid,
  };
}

export function buildHistoricalSalePayload(sale: InPersonSale, adminUid: string) {
  return {
    id: sale.id,
    folio: sale.folio,
    customerName: sale.customerName,
    paymentMethod: sale.paymentMethod,
    items: sale.items.map((item) => ({
      ...item,
      dedication: (item.dedication || '').slice(0, 80),
    })),
    subtotal: sale.subtotal,
    discount: sale.discount,
    total: sale.total,
    notes: (sale.notes || '').slice(0, 200),
    registeredByUid: 'historical-migration' as const,
    registeredBy: sale.registeredBy,
    createdAt: isoToTimestamp(sale.createdAt),
    isHistorical: true as const,
    migratedByUid: adminUid,
  };
}
