import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  buildSizePrices,
  createUserRecord,
  hasConfiguredAdmin,
  loadDatabase,
  sanitizeImageUrl,
  saveDatabase,
  toPublicUser,
  VALID_ORDER_STATUSES,
  verifyPassword,
} from './server/store.ts';
import type {
  CakeCategory,
  DeliveryType,
  InPersonSale,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductSize,
  ReportsSummary,
  User,
} from './src/types.ts';

dotenv.config();

const rawEnvPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT);
const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
const PORT =
  Number.isInteger(rawEnvPort) &&
  rawEnvPort > 0 &&
  rawEnvPort <= 65535 &&
  rawEnvPort !== nginxPort
    ? rawEnvPort
    : Number.isInteger(defaultAppPort) && defaultAppPort > 0 && defaultAppPort <= 65535
      ? defaultAppPort
      : 3000;
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface TokenPayload {
  userId: string;
  role: 'client' | 'admin';
  email: string;
  name: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: User;
}

function signToken(payload: TokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

const FIREBASE_PROJECT_ID = 'dulcette-pasteleria';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
const cachedAdminChecks = new Map<
  string,
  { isAdmin: boolean; name?: string; email?: string; errorMessage?: string; expiresAt: number }
>();

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && cachedFirebaseCerts && Date.now() < cachedFirebaseCerts.expiresAt) {
    return cachedFirebaseCerts.certs;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Error al obtener certificados de Firebase (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedFirebaseCerts = {
    certs,
    expiresAt: Date.now() + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

interface FirebaseJwtPayload {
  aud: string;
  iss: string;
  sub: string;
  exp: number;
  iat: number;
  auth_time?: number;
  email?: string;
  name?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseJwtPayload | null> {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as FirebaseJwtPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      typeof payload.sub !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub) ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300)
    ) {
      return null;
    }

    let certs = await getFirebasePublicCerts(false);
    let certPem = certs[header.kid];
    if (!certPem) {
      certs = await getFirebasePublicCerts(true);
      certPem = certs[header.kid];
    }
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const validSig = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
    return validSig ? payload : null;
  } catch {
    return null;
  }
}

async function checkFirestoreActiveAdmin(
  uid: string,
  userEmail: string | undefined,
  idToken: string
): Promise<{ isAdmin: boolean; name?: string; email?: string; errorMessage?: string }> {
  const cached = cachedAdminChecks.get(uid);
  if (cached && Date.now() < cached.expiresAt) {
    return {
      isAdmin: cached.isAdmin,
      name: cached.name,
      email: cached.email,
      errorMessage: cached.errorMessage,
    };
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/admins/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.status === 404) {
      const errorMessage = `No se encontró el documento /admins/${uid} en Firestore.`;
      cachedAdminChecks.set(uid, { isAdmin: false, errorMessage, expiresAt: Date.now() + 5_000 });
      return { isAdmin: false, errorMessage };
    }
    if (!res.ok) {
      return {
        isAdmin: false,
        errorMessage: `Firestore no permitió validar /admins/${uid} (HTTP ${res.status}).`,
      };
    }

    const docJson = (await res.json()) as {
      fields?: Record<string, { booleanValue?: boolean; stringValue?: string }>;
    };
    const fields = docJson.fields || {};
    const authEmail = (userEmail || '').trim().toLowerCase();
    const docUid = (fields.uid?.stringValue || '').trim();
    const docIdField = (fields.id?.stringValue || '').trim();
    const docEmail = (fields.email?.stringValue || '').trim().toLowerCase();
    const docRole = (fields.role?.stringValue || '').trim();
    const docName = (fields.name?.stringValue || '').trim() || 'Administrador Dulcette';

    const reasons: string[] = [];
    if (docUid !== uid) {
      reasons.push(`uid ("${docUid || 'ausente'}") no coincide con "${uid}"`);
    }
    if (docIdField && docIdField !== uid) {
      reasons.push(`id ("${docIdField}") no coincide con "${uid}"`);
    }
    if (!docEmail || !authEmail || docEmail !== authEmail) {
      reasons.push(`email ("${docEmail || 'ausente'}") no coincide con "${authEmail || 'sin correo'}"`);
    }
    if (docRole !== 'admin') {
      reasons.push(`role es "${docRole || 'ausente'}" en lugar de "admin"`);
    }
    if (fields.active?.booleanValue !== true) {
      reasons.push(`active es ${String(fields.active?.booleanValue)} en lugar de true`);
    }

    const isAdmin = reasons.length === 0;
    const errorMessage = isAdmin
      ? undefined
      : `El documento /admins/${uid} no autoriza acceso de administrador: ${reasons.join('; ')}.`;

    const result = {
      isAdmin,
      name: docName,
      email: docEmail || undefined,
      errorMessage,
    };
    cachedAdminChecks.set(uid, { ...result, expiresAt: Date.now() + 15_000 });
    return result;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      isAdmin: false,
      errorMessage: `Error al consultar /admins/${uid} desde el servidor: ${detail}`,
    };
  }
}

async function resolveBearerAuth(
  req: Request
): Promise<{ user: User | null; adminErrorMessage?: string }> {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return { user: null };
  const token = auth.slice('Bearer '.length).trim();

  // 1. Local HMAC token (local auth alternative)
  const payload = verifyToken(token);
  if (payload) {
    const db = loadDatabase();
    const stored = db.users.find((u) => u.id === payload.userId);
    if (stored) {
      return { user: toPublicUser(stored) };
    }
    if (payload.userId === 'env-admin' && payload.role === 'admin') {
      return {
        user: {
          id: 'env-admin',
          name: payload.name,
          email: payload.email,
          phone: '',
          address: 'Sucursal Dulcette Atelier',
          role: 'admin',
          createdAt: new Date().toISOString(),
        },
      };
    }
    return { user: null };
  }

  // 2. Firebase Authentication ID Token + /admins/{uid} (role: 'admin', active: true) check
  const fbPayload = await verifyFirebaseIdToken(token);
  if (!fbPayload) return { user: null };

  const adminCheck = await checkFirestoreActiveAdmin(fbPayload.sub, fbPayload.email, token);
  if (adminCheck.isAdmin) {
    return {
      user: {
        id: fbPayload.sub,
        name: adminCheck.name || fbPayload.name || 'Administrador Dulcette',
        email: adminCheck.email || fbPayload.email || '',
        phone: '',
        address: 'Sucursal Dulcette Atelier',
        role: 'admin',
        createdAt: new Date().toISOString(),
      },
    };
  }

  return {
    user: {
      id: fbPayload.sub,
      name: fbPayload.name || fbPayload.email?.split('@')[0] || 'Cliente Dulcette',
      email: fbPayload.email || '',
      phone: '',
      address: '',
      role: 'client',
      createdAt: new Date().toISOString(),
    },
    adminErrorMessage: adminCheck.errorMessage,
  };
}

async function extractBearerUser(req: Request): Promise<User | null> {
  const { user } = await resolveBearerAuth(req);
  return user;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const user = await extractBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { user, adminErrorMessage } = await resolveBearerAuth(req);
    if (!user) {
      res.status(401).json({ error: 'Debes iniciar sesión como administrador.' });
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({
        error:
          adminErrorMessage ||
          'No tienes permisos activos de administrador (/admins/{uid} con active: true).',
      });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

const VALID_CATEGORIES: CakeCategory[] = ['Clásicos', 'Frutales', 'Chocolate', 'Eventos'];

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'dulcette' });
  });

  // Auth status
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDatabase();
    res.json({
      adminConfigured: hasConfiguredAdmin(db),
      envAdminActive: Boolean(process.env.ADMIN_PASSCODE?.trim()),
    });
  });

  // One-time initial Admin claim when ADMIN_PASSCODE is unset and no admin exists yet
  app.post('/api/auth/claim-admin', (req, res) => {
    const db = loadDatabase();
    if (hasConfiguredAdmin(db)) {
      res.status(409).json({ error: 'Ya existe una cuenta de administrador configurada.' });
      return;
    }
    const { name, email, password } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Ingresa un nombre válido para el administrador.' });
      return;
    }
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'Este correo ya está registrado.' });
      return;
    }

    const admin = createUserRecord(db, {
      name,
      email: normalizedEmail,
      phone: '',
      address: 'Sucursal Dulcette Atelier',
      password,
      role: 'admin',
    });

    const token = signToken({
      userId: admin.id,
      role: 'admin',
      email: admin.email,
      name: admin.name,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({ token, user: toPublicUser(admin) });
  });

  // Client registration
  app.post('/api/auth/register', (req, res) => {
    const { name, email, phone, address, password } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Ingresa tu nombre completo.' });
      return;
    }
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    const db = loadDatabase();
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'Ya existe una cuenta registrada con este correo.' });
      return;
    }

    const client = createUserRecord(db, {
      name,
      email: normalizedEmail,
      phone: typeof phone === 'string' ? phone : '',
      address: typeof address === 'string' ? address : '',
      password,
      role: 'client',
    });

    const token = signToken({
      userId: client.id,
      role: 'client',
      email: client.email,
      name: client.name,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({ token, user: toPublicUser(client) });
  });

  // Login (client or admin)
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Ingresa correo y contraseña.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode && normalizedEmail === 'admin@dulcette.com') {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envPasscode, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const envAdmin: User = {
          id: 'env-admin',
          name: 'Administración Dulcette',
          email: 'admin@dulcette.com',
          phone: '',
          address: 'Sucursal Dulcette Atelier',
          role: 'admin',
          createdAt: new Date().toISOString(),
        };
        const token = signToken({
          userId: envAdmin.id,
          role: 'admin',
          email: envAdmin.email,
          name: envAdmin.name,
          exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
        });
        res.json({ token, user: envAdmin });
        return;
      }
    }

    const db = loadDatabase();
    const found = db.users.find((u) => u.email === normalizedEmail);
    if (!found || !verifyPassword(password, found.passwordHash, found.passwordSalt)) {
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    const token = signToken({
      userId: found.id,
      role: found.role,
      email: found.email,
      name: found.name,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });
    res.json({ token, user: toPublicUser(found) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Public products catalog
  app.get('/api/products', async (req, res, next) => {
    try {
      const db = loadDatabase();
      const user = await extractBearerUser(req);
      const includeUnavailable = user?.role === 'admin' && req.query.all === 'true';
      const items = (includeUnavailable ? db.products : db.products.filter((p) => p.available)).map(
        (p) => ({
          ...p,
          sizePrices: p.sizePrices ?? buildSizePrices(p.sizes),
        }),
      );
      res.json({ products: items });
    } catch (err) {
      next(err);
    }
  });

  // Admin: Create product
  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const {
      name,
      category,
      shortDescription,
      description,
      ingredients,
      flavorNotes,
      imageUrl,
      featured,
      available,
      sizes,
    } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'El nombre del pastel es obligatorio.' });
      return;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Selecciona una categoría válida.' });
      return;
    }
    const safeImage = sanitizeImageUrl(typeof imageUrl === 'string' ? imageUrl : '');
    if (!safeImage) {
      res.status(400).json({
        error: 'Proporciona una imagen válida (galería, URL https:// o archivo PNG/JPG/WEBP menor a ~500 KB).',
      });
      return;
    }
    if (!Array.isArray(sizes) || sizes.length === 0 || sizes.length > 6) {
      res.status(400).json({ error: 'Agrega entre 1 y 6 tamaños con su precio.' });
      return;
    }

    const parsedSizes: ProductSize[] = [];
    const seenLabels = new Set<string>();
    for (const s of sizes) {
      const label = typeof s?.label === 'string' ? s.label.trim().slice(0, 50) : '';
      if (
        !s ||
        !label ||
        seenLabels.has(label) ||
        typeof s.price !== 'number' ||
        !Number.isFinite(s.price) ||
        s.price <= 0 ||
        s.price > 100_000
      ) {
        res.status(400).json({
          error: 'Todos los tamaños deben tener etiqueta única y precio válido entre 1 y 100,000.',
        });
        return;
      }
      seenLabels.add(label);
      parsedSizes.push({
        label,
        servings:
          typeof s.servings === 'string' && s.servings.trim()
            ? s.servings.trim().slice(0, 60)
            : 'Porciones estándar',
        price: Math.round(s.price),
      });
    }

    const parsedIngredients = Array.isArray(ingredients)
      ? ingredients
          .filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
          .map((i) => i.trim().slice(0, 60))
          .slice(0, 15)
      : [];

    const db = loadDatabase();
    const nowIso = new Date().toISOString();
    const newProduct: Product = {
      id: `cake-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim().slice(0, 120),
      category,
      shortDescription: typeof shortDescription === 'string' ? shortDescription.trim().slice(0, 240) : '',
      description: typeof description === 'string' ? description.trim().slice(0, 1500) : '',
      ingredients: parsedIngredients,
      flavorNotes: typeof flavorNotes === 'string' ? flavorNotes.trim().slice(0, 240) : '',
      imageUrl: safeImage,
      featured: Boolean(featured),
      available: available !== false,
      sizes: parsedSizes,
      sizePrices: buildSizePrices(parsedSizes),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.products.unshift(newProduct);
    saveDatabase(db);
    res.status(201).json({ product: newProduct });
  });

  // Admin: Update product
  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pastel no encontrado.' });
      return;
    }
    const existing = db.products[idx];
    const body = req.body ?? {};

    let nextImage = existing.imageUrl;
    if (typeof body.imageUrl === 'string' && body.imageUrl.trim()) {
      const sanitized = sanitizeImageUrl(body.imageUrl);
      if (!sanitized) {
        res.status(400).json({ error: 'La URL o archivo de imagen no es válido.' });
        return;
      }
      nextImage = sanitized;
    }

    let nextSizes = existing.sizes;
    if (Array.isArray(body.sizes) && body.sizes.length > 0 && body.sizes.length <= 6) {
      const parsed: ProductSize[] = [];
      const seenLabels = new Set<string>();
      for (const s of body.sizes) {
        const label = typeof s?.label === 'string' ? s.label.trim().slice(0, 50) : '';
        if (
          !s ||
          !label ||
          seenLabels.has(label) ||
          typeof s.price !== 'number' ||
          !Number.isFinite(s.price) ||
          s.price <= 0 ||
          s.price > 100_000
        ) {
          res.status(400).json({ error: 'Verifica que todos los tamaños tengan etiqueta única y precio válido.' });
          return;
        }
        seenLabels.add(label);
        parsed.push({
          label,
          servings: typeof s.servings === 'string' && s.servings.trim() ? s.servings.trim().slice(0, 60) : 'Estándar',
          price: Math.round(s.price),
        });
      }
      nextSizes = parsed;
    }

    const updated: Product = {
      ...existing,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 120) : existing.name,
      category: VALID_CATEGORIES.includes(body.category) ? body.category : existing.category,
      shortDescription:
        typeof body.shortDescription === 'string' ? body.shortDescription.trim().slice(0, 240) : existing.shortDescription,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 1500) : existing.description,
      flavorNotes: typeof body.flavorNotes === 'string' ? body.flavorNotes.trim().slice(0, 240) : existing.flavorNotes,
      ingredients: Array.isArray(body.ingredients)
        ? body.ingredients
            .filter((i: unknown): i is string => typeof i === 'string' && i.trim().length > 0)
            .map((i: string) => i.trim().slice(0, 60))
            .slice(0, 15)
        : existing.ingredients,
      imageUrl: nextImage,
      featured: typeof body.featured === 'boolean' ? body.featured : existing.featured,
      available: typeof body.available === 'boolean' ? body.available : existing.available,
      sizes: nextSizes,
      sizePrices: buildSizePrices(nextSizes),
      updatedAt: new Date().toISOString(),
    };

    db.products[idx] = updated;
    saveDatabase(db);
    res.json({ product: updated });
  });

  // Admin: Delete product
  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const before = db.products.length;
    db.products = db.products.filter((p) => p.id !== req.params.id);
    if (db.products.length === before) {
      res.status(404).json({ error: 'Pastel no encontrado.' });
      return;
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Admin: Read-only catalog source from data/dulcette-db.json for controlled Stage 2 migration
  app.get('/api/admin/migration/products-source', requireAdmin, (_req, res) => {
    const dbFilePath = path.resolve(process.cwd(), 'data', 'dulcette-db.json');
    if (!fs.existsSync(dbFilePath)) {
      res.status(404).json({ error: 'No se encontró el archivo data/dulcette-db.json.' });
      return;
    }
    try {
      const raw = fs.readFileSync(dbFilePath, 'utf8');
      const parsed = JSON.parse(raw) as { products?: unknown };
      if (!Array.isArray(parsed.products)) {
        res.status(400).json({ error: 'El archivo data/dulcette-db.json no contiene un arreglo válido de productos.' });
        return;
      }
      res.json({
        sourceFile: 'data/dulcette-db.json',
        count: parsed.products.length,
        products: parsed.products,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: `No se pudo leer data/dulcette-db.json: ${msg}` });
    }
  });

  // Create online order (authenticated customer or admin)
  app.post('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const {
      customerName,
      customerPhone,
      deliveryType,
      deliveryAddress,
      deliveryDate,
      paymentMethod,
      notes,
      items,
    } = req.body ?? {};

    if (!Array.isArray(items) || items.length === 0 || items.length > 8) {
      res.status(400).json({ error: 'Tu pedido debe incluir entre 1 y 8 líneas de pasteles.' });
      return;
    }
    const validDelivery: DeliveryType[] = ['Envío a domicilio', 'Recoger en sucursal'];
    if (!validDelivery.includes(deliveryType)) {
      res.status(400).json({ error: 'Selecciona un tipo de entrega válido.' });
      return;
    }
    if (deliveryType === 'Envío a domicilio' && (typeof deliveryAddress !== 'string' || deliveryAddress.trim().length < 5)) {
      res.status(400).json({ error: 'Ingresa una dirección completa para el envío.' });
      return;
    }
    if (typeof deliveryDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate.trim())) {
      res.status(400).json({ error: 'Selecciona la fecha de entrega o recolección.' });
      return;
    }
    const validPayments: PaymentMethod[] = [
      'Efectivo al recoger',
      'Efectivo contra entrega',
      'Transferencia bancaria',
      'Efectivo en tienda',
    ];
    if (!validPayments.includes(paymentMethod)) {
      res.status(400).json({ error: 'Selecciona un método de pago gratuito válido.' });
      return;
    }

    const db = loadDatabase();
    const verifiedItems: OrderItem[] = [];

    for (const rawItem of items) {
      const product = db.products.find((p) => p.id === rawItem?.productId && p.available);
      if (!product) {
        res.status(400).json({ error: 'Uno de los pasteles ya no está disponible.' });
        return;
      }
      const sizeObj = product.sizes.find((s) => s.label === rawItem?.sizeLabel);
      if (!sizeObj) {
        res.status(400).json({ error: `Tamaño no válido para ${product.name}.` });
        return;
      }
      const qty = Number(rawItem?.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
        res.status(400).json({ error: 'Cantidad inválida en el pedido.' });
        return;
      }
      verifiedItems.push({
        productId: product.id,
        productName: product.name,
        sizeLabel: sizeObj.label,
        unitPrice: sizeObj.price,
        quantity: qty,
        subtotal: sizeObj.price * qty,
        dedication: typeof rawItem?.dedication === 'string' ? rawItem.dedication.trim().slice(0, 80) : '',
      });
    }

    const subtotal = verifiedItems.reduce((acc, i) => acc + i.subtotal, 0);
    const shippingFee = deliveryType === 'Envío a domicilio' && subtotal < 900 ? 75 : 0;
    const total = subtotal + shippingFee;
    const folio = `DUL-${db.nextOrderSeq}`;
    db.nextOrderSeq += 1;

    const newOrder: Order = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      folio,
      userId: user.id,
      customerName: typeof customerName === 'string' && customerName.trim() ? customerName.trim() : user.name,
      customerEmail: user.email,
      customerPhone: typeof customerPhone === 'string' && customerPhone.trim() ? customerPhone.trim() : user.phone,
      deliveryType,
      deliveryAddress:
        deliveryType === 'Recoger en sucursal'
          ? 'Sucursal Dulcette Atelier'
          : String(deliveryAddress).trim(),
      deliveryDate: deliveryDate.trim(),
      paymentMethod,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 240) : '',
      items: verifiedItems,
      subtotal,
      shippingFee,
      total,
      status: 'Pendiente',
      createdAt: new Date().toISOString(),
    };

    db.orders.unshift(newOrder);
    saveDatabase(db);
    res.status(201).json({ order: newOrder });
  });

  // Customer order history
  app.get('/api/orders/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const orders = db.orders.filter((o) => o.userId === req.authUser!.id);
    res.json({ orders });
  });

  // Admin: All online orders
  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    res.json({ orders: db.orders });
  });

  // Admin: Update order status
  app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
    const { status } = req.body ?? {};
    if (!VALID_ORDER_STATUSES.includes(status as OrderStatus)) {
      res.status(400).json({ error: 'Estado de pedido inválido.' });
      return;
    }
    const db = loadDatabase();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }
    order.status = status as OrderStatus;
    order.updatedAt = new Date().toISOString();
    saveDatabase(db);
    res.json({ order });
  });

  // Admin: List in-person sales
  app.get('/api/admin/sales', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    res.json({ sales: db.inPersonSales });
  });

  // Admin: Register in-person POS sale
  app.post('/api/admin/sales', requireAdmin, (req: AuthenticatedRequest, res) => {
    const { customerName, paymentMethod, discount, notes, items } = req.body ?? {};
    if (!Array.isArray(items) || items.length === 0 || items.length > 10) {
      res.status(400).json({ error: 'Agrega entre 1 y 10 líneas de pasteles al ticket.' });
      return;
    }
    if (paymentMethod !== 'Efectivo' && paymentMethod !== 'Transferencia') {
      res.status(400).json({ error: 'Selecciona Efectivo o Transferencia.' });
      return;
    }

    const db = loadDatabase();
    const verifiedItems: OrderItem[] = [];
    for (const rawItem of items) {
      const product = db.products.find((p) => p.id === rawItem?.productId);
      if (!product) {
        res.status(400).json({ error: 'Pastel no encontrado en el catálogo.' });
        return;
      }
      const sizeObj = product.sizes.find((s) => s.label === rawItem?.sizeLabel);
      if (!sizeObj) {
        res.status(400).json({ error: `Tamaño inválido para ${product.name}.` });
        return;
      }
      const qty = Number(rawItem?.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
        res.status(400).json({ error: 'Cantidad inválida.' });
        return;
      }
      verifiedItems.push({
        productId: product.id,
        productName: product.name,
        sizeLabel: sizeObj.label,
        unitPrice: sizeObj.price,
        quantity: qty,
        subtotal: sizeObj.price * qty,
        dedication: typeof rawItem?.dedication === 'string' ? rawItem.dedication.trim().slice(0, 80) : '',
      });
    }

    const subtotal = verifiedItems.reduce((acc, i) => acc + i.subtotal, 0);
    const safeDiscount = Math.max(0, Math.min(subtotal, Math.round(Number(discount) || 0)));
    const total = subtotal - safeDiscount;
    const folio = `VTA-${db.nextSaleSeq}`;
    db.nextSaleSeq += 1;

    const newSale: InPersonSale = {
      id: `pos-${crypto.randomUUID().slice(0, 8)}`,
      folio,
      customerName:
        typeof customerName === 'string' && customerName.trim()
          ? customerName.trim().slice(0, 120)
          : 'Público general',
      paymentMethod,
      items: verifiedItems,
      subtotal,
      discount: safeDiscount,
      total,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 200) : '',
      registeredByUid: req.authUser!.id,
      registeredBy: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };

    db.inPersonSales.unshift(newSale);
    saveDatabase(db);
    res.status(201).json({ sale: newSale });
  });

  // Admin: Reports summary
  app.get('/api/admin/reports', requireAdmin, (req, res) => {
    const rawPeriod = String(req.query.period || '30d');
    const period: ReportsSummary['period'] =
      rawPeriod === 'today' || rawPeriod === '7d' || rawPeriod === '30d' || rawPeriod === 'all'
        ? rawPeriod
        : '30d';

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const withinPeriod = (iso: string): boolean => {
      if (period === 'all') return true;
      const t = new Date(iso).getTime();
      if (period === 'today') return t >= startOfToday;
      const days = period === '7d' ? 7 : 30;
      return t >= now.getTime() - days * 24 * 60 * 60 * 1000;
    };

    const db = loadDatabase();
    const validOrders = db.orders.filter((o) => o.status !== 'Cancelado' && withinPeriod(o.createdAt));
    const periodOrdersAll = db.orders.filter((o) => withinPeriod(o.createdAt));
    const periodSales = db.inPersonSales.filter((s) => withinPeriod(s.createdAt));

    const onlineRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
    const posRevenue = periodSales.reduce((sum, s) => sum + s.total, 0);
    const totalRevenue = onlineRevenue + posRevenue;
    const totalTx = validOrders.length + periodSales.length;
    const averageTicket = totalTx > 0 ? Math.round(totalRevenue / totalTx) : 0;

    const productMap = new Map<string, { productId: string; productName: string; unitsSold: number; revenue: number }>();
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

    const topProducts = Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue);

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
    VALID_ORDER_STATUSES.forEach((st) => statusCounts.set(st, 0));
    periodOrdersAll.forEach((o) => statusCounts.set(o.status, (statusCounts.get(o.status) || 0) + 1));

    const summary: ReportsSummary = {
      period,
      totalRevenue,
      onlineRevenue,
      posRevenue,
      onlineOrdersCount: validOrders.length,
      posSalesCount: periodSales.length,
      averageTicket,
      topProducts,
      paymentBreakdown: Array.from(paymentMap.values()).sort((a, b) => b.amount - a.amount),
      statusBreakdown: Array.from(statusCounts.entries()).map(([status, count]) => ({ status, count })),
    };

    res.json({ report: summary });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Ruta API no encontrada.' });
    });
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res
          .status(503)
          .send('Aplicación no compilada. Ejecuta npm run build antes de iniciar en producción.');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dulcette server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
