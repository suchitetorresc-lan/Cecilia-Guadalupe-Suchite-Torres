import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  InPersonSale,
  Order,
  OrderStatus,
  Product,
  ProductSize,
  User,
  UserRole,
} from '../src/types.ts';

export interface StoredUser extends User {
  passwordHash: string;
  passwordSalt: string;
}

export interface DulcetteDatabase {
  users: StoredUser[];
  products: Product[];
  orders: Order[];
  inPersonSales: InPersonSale[];
  nextOrderSeq: number;
  nextSaleSeq: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'dulcette-db.json');

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeImageUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed || trimmed.length < 5 || trimmed.length > 700_000) return null;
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

export function buildSizePrices(sizes: ProductSize[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const s of sizes) {
    const label = s.label.trim();
    if (label) {
      map[label] = Math.round(s.price);
    }
  }
  return map;
}

function daysAgoIso(days: number, hoursOffset = 10): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hoursOffset, 25, 0, 0);
  return d.toISOString();
}

function createInitialDatabase(): DulcetteDatabase {
  const products: Product[] = [
    {
      id: 'cake-fresa-chantilly',
      name: 'Nube de Fresa & Chantilly',
      category: 'Frutales',
      shortDescription: 'Bizcocho chiffon de vainilla relleno de fresas frescas y crema chantilly batida a mano.',
      description:
        'Nuestro pastel más querido de la casa. Capas ligeras de bizcocho esponjoso humedecido con almíbar ligero de vainilla de Papantla, relleno de compota artesanal de fresa y terminado con olanes suaves de chantilly natural y perlas de azúcar.',
      ingredients: ['Harina orgánica', 'Fresas frescas de temporada', 'Crema para batir 35%', 'Vainilla natural', 'Perlas comestibles'],
      flavorNotes: 'Ligero, fresco y delicadamente dulce.',
      imageUrl: '/src/assets/images/cake_fresa_chantilly_1795486837445.jpg',
      featured: true,
      available: true,
      sizes: [
        { label: 'Chico', servings: '8 – 10 porciones', price: 540 },
        { label: 'Mediano', servings: '14 – 18 porciones', price: 780 },
        { label: 'Grande', servings: '24 – 28 porciones', price: 1150 },
      ],
      createdAt: daysAgoIso(30),
    },
    {
      id: 'cake-frambuesa-rosa',
      name: 'Atelier Rosa & Frambuesa',
      category: 'Frutales',
      shortDescription: 'Terciopelo suave de frambuesa con betún de mantequilla suizo en tono rosa empolvado.',
      description:
        'Inspirado en la repostería romántica francesa. Dos capas de bizcocho terciopelo de frutos rojos con mermelada casera de frambuesa y un acabado Lambeth hecho a mano en betún de mantequilla suizo sabor pétalos y vainilla.',
      ingredients: ['Frambuesas frescas', 'Mantequilla europea', 'Claras pasteurizadas', 'Extracto natural de rosas', 'Azúcar glas'],
      flavorNotes: 'Aromático, balanceado entre acidez frutal y crema sedosa.',
      imageUrl: '/src/assets/images/cake_frambuesa_rosa_1795486838700.jpg',
      featured: true,
      available: true,
      sizes: [
        { label: 'Chico', servings: '8 – 10 porciones', price: 590 },
        { label: 'Mediano', servings: '14 – 18 porciones', price: 850 },
        { label: 'Grande', servings: '24 – 28 porciones', price: 1240 },
      ],
      createdAt: daysAgoIso(28),
    },
    {
      id: 'cake-vainilla-perlas',
      name: 'Perlas de Vainilla & Almendra',
      category: 'Clásicos',
      shortDescription: 'Bizcocho de almendra tostada con betún marfil, perlas nacaradas y moños de satín.',
      description:
        'Elegancia atemporal para celebraciones íntimas. Bizcocho húmedo de almendra molida y vaina de vainilla con relleno de crema diplomática y decoración coquette con perlas comestibles y lazos de listón blush.',
      ingredients: ['Harina de almendra', 'Vaina de vainilla', 'Mantequilla sin sal', 'Leche entera', 'Perlas nacaradas'],
      flavorNotes: 'Cremoso, tostado suave y notas cálidas de vainilla.',
      imageUrl: '/src/assets/images/cake_vainilla_perlas_1795486839910.jpg',
      featured: true,
      available: true,
      sizes: [
        { label: 'Chico', servings: '8 – 10 porciones', price: 560 },
        { label: 'Mediano', servings: '14 – 18 porciones', price: 810 },
        { label: 'Grande', servings: '24 – 28 porciones', price: 1190 },
      ],
      createdAt: daysAgoIso(25),
    },
    {
      id: 'cake-chocolate-avellana',
      name: 'Cacao Oscuro & Praliné',
      category: 'Chocolate',
      shortDescription: 'Pastel de cacao 70% con crema de avellana tostada y ganache sedoso.',
      description:
        'Para los amantes del chocolate profundo. Tres capas de bizcocho húmedo de cacao belga, relleno de praliné crujiente de avellana caramelizada y rosetones de crema moka suave.',
      ingredients: ['Cacao belga 70%', 'Avellanas tostadas', 'Café espresso suave', 'Crema fresca', 'Mantequilla'],
      flavorNotes: 'Intenso, aterciopelado y con textura crocante de avellana.',
      imageUrl: '/src/assets/images/cake_chocolate_avellana_1795486838601.jpg',
      featured: false,
      available: true,
      sizes: [
        { label: 'Chico', servings: '8 – 10 porciones', price: 620 },
        { label: 'Mediano', servings: '14 – 18 porciones', price: 890 },
        { label: 'Grande', servings: '24 – 28 porciones', price: 1290 },
      ],
      createdAt: daysAgoIso(20),
    },
    {
      id: 'cake-limon-manzanilla',
      name: 'Limón Meyer & Manzanilla',
      category: 'Clásicos',
      shortDescription: 'Bizcocho cítrico infusionado con flores de manzanilla, miel y betún ligero.',
      description:
        'Delicado y luminoso. Bizcocho esponjoso de limón amarillo con crema ligera infusionada con manzanilla silvestre, láminas de limón confitado y pequeñas flores comestibles.',
      ingredients: ['Limón amarillo', 'Flores de manzanilla', 'Miel de azahar', 'Queso mascarpone', 'Flores comestibles'],
      flavorNotes: 'Fresco, floral y equilibrado.',
      imageUrl: '/src/assets/images/cake_limon_lavanda_1795486840077.jpg',
      featured: false,
      available: true,
      sizes: [
        { label: 'Chico', servings: '8 – 10 porciones', price: 550 },
        { label: 'Mediano', servings: '14 – 18 porciones', price: 790 },
        { label: 'Grande', servings: '24 – 28 porciones', price: 1160 },
      ],
      createdAt: daysAgoIso(18),
    },
    {
      id: 'cake-gran-ceremonia',
      name: 'Grand Coquette Tres Pisos',
      category: 'Eventos',
      shortDescription: 'Pastel ceremonial de tres pisos con olanes Lambeth, rosas miniatura y perlas.',
      description:
        'Diseñado a la medida para bodas íntimas, quince años o aniversarios memorables. Tres pisos con sabores personalizables entre vainilla-frambuesa o almendra-limón, terminado con bordado vintage en betún y rosas deshidratadas.',
      ingredients: ['Bizcocho de mantequilla', 'Compota artesanal', 'Betún suizo de vainilla', 'Rosas miniatura orgánicas', 'Listón de satín'],
      flavorNotes: 'Sofisticado, equilibrado y pensado para lucir en mesa principal.',
      imageUrl: '/src/assets/images/hero_dulcette_cake_1795486837260.jpg',
      featured: false,
      available: true,
      sizes: [
        { label: 'Dos Pisos', servings: '35 – 40 porciones', price: 2450 },
        { label: 'Tres Pisos', servings: '60 – 70 porciones', price: 3850 },
      ],
      createdAt: daysAgoIso(15),
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-seed-1',
      folio: 'DUL-1001',
      userId: 'seed-client-1',
      customerName: 'Valeria Mendoza',
      customerEmail: 'valeria.mendoza@ejemplo.com',
      customerPhone: '55 2345 6789',
      deliveryType: 'Envío a domicilio',
      deliveryAddress: 'Calle Colima 142, Col. Roma Norte',
      deliveryDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Transferencia bancaria',
      notes: 'Tocar el timbre dos veces, por favor.',
      items: [
        {
          productId: 'cake-frambuesa-rosa',
          productName: 'Atelier Rosa & Frambuesa',
          sizeLabel: 'Mediano',
          unitPrice: 850,
          quantity: 1,
          subtotal: 850,
          dedication: 'Feliz cumpleaños Sofía',
        },
      ],
      subtotal: 850,
      shippingFee: 0,
      total: 850,
      status: 'En preparación',
      createdAt: daysAgoIso(1, 14),
    },
    {
      id: 'ord-seed-2',
      folio: 'DUL-1002',
      userId: 'seed-client-2',
      customerName: 'Camila Navarro',
      customerEmail: 'camila.navarro@ejemplo.com',
      customerPhone: '55 8765 4321',
      deliveryType: 'Recoger en sucursal',
      deliveryAddress: 'Sucursal Dulcette Atelier',
      deliveryDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Efectivo contra entrega',
      notes: '',
      items: [
        {
          productId: 'cake-fresa-chantilly',
          productName: 'Nube de Fresa & Chantilly',
          sizeLabel: 'Chico',
          unitPrice: 540,
          quantity: 1,
          subtotal: 540,
          dedication: 'Para mamá con amor',
        },
      ],
      subtotal: 540,
      shippingFee: 0,
      total: 540,
      status: 'Listo para entrega',
      createdAt: daysAgoIso(0, 11),
    },
    {
      id: 'ord-seed-3',
      folio: 'DUL-1003',
      userId: 'seed-client-1',
      customerName: 'Valeria Mendoza',
      customerEmail: 'valeria.mendoza@ejemplo.com',
      customerPhone: '55 2345 6789',
      deliveryType: 'Envío a domicilio',
      deliveryAddress: 'Calle Colima 142, Col. Roma Norte',
      deliveryDate: daysAgoIso(4).slice(0, 10),
      paymentMethod: 'Transferencia bancaria',
      notes: '',
      items: [
        {
          productId: 'cake-chocolate-avellana',
          productName: 'Cacao Oscuro & Praliné',
          sizeLabel: 'Mediano',
          unitPrice: 890,
          quantity: 1,
          subtotal: 890,
          dedication: '',
        },
      ],
      subtotal: 890,
      shippingFee: 0,
      total: 890,
      status: 'Entregado',
      createdAt: daysAgoIso(5, 16),
    },
  ];

  const inPersonSales: InPersonSale[] = [
    {
      id: 'pos-seed-1',
      folio: 'VTA-2001',
      customerName: 'Sofía Domínguez',
      paymentMethod: 'Efectivo',
      items: [
        {
          productId: 'cake-vainilla-perlas',
          productName: 'Perlas de Vainilla & Almendra',
          sizeLabel: 'Chico',
          unitPrice: 560,
          quantity: 1,
          subtotal: 560,
          dedication: 'Aniversario',
        },
      ],
      subtotal: 560,
      discount: 0,
      total: 560,
      notes: 'Venta directa en mostrador',
      registeredBy: 'Mostrador Dulcette',
      createdAt: daysAgoIso(0, 12),
    },
    {
      id: 'pos-seed-2',
      folio: 'VTA-2002',
      customerName: 'Público general',
      paymentMethod: 'Transferencia',
      items: [
        {
          productId: 'cake-limon-manzanilla',
          productName: 'Limón Meyer & Manzanilla',
          sizeLabel: 'Mediano',
          unitPrice: 790,
          quantity: 1,
          subtotal: 790,
          dedication: '',
        },
      ],
      subtotal: 790,
      discount: 40,
      total: 750,
      notes: 'Descuento cliente frecuente',
      registeredBy: 'Mostrador Dulcette',
      createdAt: daysAgoIso(2, 17),
    },
  ];

  return {
    users: [],
    products,
    orders,
    inPersonSales,
    nextOrderSeq: 1004,
    nextSaleSeq: 2003,
  };
}

export function loadDatabase(): DulcetteDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    saveDatabase(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as DulcetteDatabase;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      inPersonSales: Array.isArray(parsed.inPersonSales) ? parsed.inPersonSales : [],
      nextOrderSeq: typeof parsed.nextOrderSeq === 'number' ? parsed.nextOrderSeq : 1004,
      nextSaleSeq: typeof parsed.nextSaleSeq === 'number' ? parsed.nextSaleSeq : 2003,
    };
  } catch {
    const initial = createInitialDatabase();
    saveDatabase(initial);
    return initial;
  }
}

export function saveDatabase(db: DulcetteDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function toPublicUser(u: StoredUser): User {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    address: u.address,
    role: u.role,
    createdAt: u.createdAt,
  };
}

export function hasConfiguredAdmin(db: DulcetteDatabase): boolean {
  return db.users.some((u) => u.role === 'admin') || Boolean(process.env.ADMIN_PASSCODE?.trim());
}

export function createUserRecord(
  db: DulcetteDatabase,
  params: {
    name: string;
    email: string;
    phone: string;
    address: string;
    password: string;
    role: UserRole;
  }
): StoredUser {
  const { hash, salt } = hashPassword(params.password);
  const newUser: StoredUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    name: params.name.trim(),
    email: params.email.trim().toLowerCase(),
    phone: params.phone.trim(),
    address: params.address.trim(),
    role: params.role,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  saveDatabase(db);
  return newUser;
}

export const VALID_ORDER_STATUSES: OrderStatus[] = [
  'Pendiente',
  'Confirmado',
  'En preparación',
  'Listo para recoger',
  'Listo para entrega',
  'Entregado',
  'Cancelado',
];
