import type {
  AppNotification,
  DemoBorrowing,
  DemoProduct,
  DemoRequest,
  ProductCategory,
  Property,
  RequestLine,
  Role,
  StockMovement,
} from "@/lib/types";
import { buildSrNumber, formatDateShort, formatIDR } from "@/lib/format";

export const PROPERTIES: Property[] = [
  { id: "ubud", name: "Nimo Resort Ubud", code: "UBD", city: "Gianyar, Bali" },
  { id: "sanur", name: "Nimo Beach Sanur", code: "SNR", city: "Denpasar, Bali" },
  { id: "jimbaran", name: "Nimo Cliff Jimbaran", code: "JBR", city: "Badung, Bali" },
];

export const CATEGORIES: ProductCategory[] = [
  {
    id: "cleaning",
    name: "Cleaning Supplies",
    emoji: "🧹",
    gradient:
      "from-sky-100 via-sky-50 to-white dark:from-sky-950/70 dark:via-sky-950/30 dark:to-card",
  },
  {
    id: "guest",
    name: "Guest Supplies",
    emoji: "🛏️",
    gradient:
      "from-amber-100 via-amber-50 to-white dark:from-amber-950/60 dark:via-amber-950/25 dark:to-card",
  },
  {
    id: "stationery",
    name: "Stationery",
    emoji: "📒",
    gradient:
      "from-violet-100 via-violet-50 to-white dark:from-violet-950/60 dark:via-violet-950/25 dark:to-card",
  },
  {
    id: "engineering",
    name: "Engineering",
    emoji: "🔧",
    gradient:
      "from-slate-200 via-slate-100 to-white dark:from-slate-800 dark:via-slate-800/40 dark:to-card",
  },
  {
    id: "fnb",
    name: "Food & Beverage",
    emoji: "🍽️",
    gradient:
      "from-emerald-100 via-emerald-50 to-white dark:from-emerald-950/60 dark:via-emerald-950/25 dark:to-card",
  },
];

export const PRODUCTS: DemoProduct[] = [
  {
    id: "cln-001",
    propertyId: "ubud",
    name: "Hand Soap Refill",
    sku: "CLN-001",
    categoryId: "cleaning",
    unit: "Jerigen",
    price: 45000,
    costPrice: 32000,
    stock: 24,
    minStock: 10,
    emoji: "🧼",
    description: "Sabun cair isi ulang untuk dispenser kamar mandi tamu dan area publik.",
  },
  {
    id: "cln-002",
    propertyId: "ubud",
    name: "Floor Cleaner",
    sku: "CLN-002",
    categoryId: "cleaning",
    unit: "Jerigen",
    price: 185000,
    costPrice: 140000,
    stock: 6,
    minStock: 8,
    emoji: "🧴",
    description: "Pembersih lantai konsentrat untuk lobby, restoran, dan koridor.",
  },
  {
    id: "cln-003",
    propertyId: "ubud",
    name: "Laundry Detergent",
    sku: "CLN-003",
    categoryId: "cleaning",
    unit: "Pack",
    price: 52000,
    costPrice: 38000,
    stock: 40,
    minStock: 15,
    emoji: "🧺",
    description: "Detergen bubuk untuk linen hotel dan seragam staf.",
  },
  {
    id: "cln-004",
    propertyId: "ubud",
    name: "Trash Bag 60L",
    sku: "CLN-004",
    categoryId: "cleaning",
    unit: "Pack",
    price: 28000,
    costPrice: 19000,
    stock: 0,
    minStock: 10,
    emoji: "🗑️",
    description: "Kantong sampah hitam 60 liter, isi 25 lembar per pack.",
  },
  {
    id: "gst-001",
    propertyId: "ubud",
    name: "Bath Towel",
    sku: "GST-001",
    categoryId: "guest",
    unit: "Pcs",
    price: 75000,
    costPrice: 55000,
    stock: 32,
    minStock: 12,
    emoji: "🛁",
    description: "Handuk mandi katun putih 70x140 cm untuk kamar tamu.",
  },
  {
    id: "gst-002",
    propertyId: "ubud",
    name: "Amenities Kit",
    sku: "GST-002",
    categoryId: "guest",
    unit: "Pack",
    price: 35000,
    costPrice: 24000,
    stock: 18,
    minStock: 20,
    emoji: "🧳",
    description: "Paket amenities kamar: sikat gigi, pasta gigi, sisir, dan shower cap.",
  },
  {
    id: "gst-003",
    propertyId: "ubud",
    name: "Hotel Slippers",
    sku: "GST-003",
    categoryId: "guest",
    unit: "Pack",
    price: 85000,
    costPrice: 62000,
    stock: 50,
    minStock: 20,
    emoji: "🥿",
    description: "Sandal hotel bahan terry, isi 10 pasang per pack.",
  },
  {
    id: "gst-004",
    propertyId: "ubud",
    name: "Mineral Water 600ml",
    sku: "GST-004",
    categoryId: "guest",
    unit: "Bottle",
    price: 4500,
    costPrice: 2800,
    stock: 120,
    minStock: 48,
    emoji: "💧",
    description: "Air mineral botol 600ml untuk minibar kamar.",
  },
  {
    id: "stn-001",
    propertyId: "ubud",
    name: "A4 Paper 80gsm",
    sku: "STN-001",
    categoryId: "stationery",
    unit: "Rim",
    price: 52000,
    costPrice: 41000,
    stock: 15,
    minStock: 8,
    emoji: "📄",
    description: "Kertas HVS A4 80gsm, 500 lembar per rim.",
  },
  {
    id: "stn-002",
    propertyId: "ubud",
    name: "Ballpoint Pen",
    sku: "STN-002",
    categoryId: "stationery",
    unit: "Pack",
    price: 18000,
    costPrice: 12000,
    stock: 4,
    minStock: 6,
    emoji: "🖊️",
    description: "Pulpen hitam 0.7mm, isi 12 pcs per pack.",
  },
  {
    id: "eng-001",
    propertyId: "ubud",
    name: "LED Bulb 12W",
    sku: "ENG-001",
    categoryId: "engineering",
    unit: "Pcs",
    price: 38000,
    costPrice: 27000,
    stock: 26,
    minStock: 10,
    emoji: "💡",
    description: "Lampu LED cool daylight 12 watt untuk kamar dan koridor.",
  },
  {
    id: "eng-002",
    propertyId: "ubud",
    name: "Extension Cable 5m",
    sku: "ENG-002",
    categoryId: "engineering",
    unit: "Pcs",
    price: 125000,
    costPrice: 92000,
    stock: 5,
    minStock: 4,
    emoji: "🔌",
    description: "Kabel roll 5 meter dengan 4 stop kontak dan tombol on/off.",
  },
  {
    id: "eng-003",
    propertyId: "ubud",
    name: "Faucet Washer",
    sku: "ENG-003",
    categoryId: "engineering",
    unit: "Pack",
    price: 15000,
    costPrice: 8500,
    stock: 3,
    minStock: 6,
    emoji: "🔧",
    description: "Ring karet keran air, isi 10 pcs per pack.",
  },
  {
    id: "fnb-001",
    propertyId: "ubud",
    name: "Coffee Beans 1kg",
    sku: "FNB-001",
    categoryId: "fnb",
    unit: "Pack",
    price: 165000,
    costPrice: 128000,
    stock: 14,
    minStock: 6,
    emoji: "☕",
    description: "Biji kopi arabika Bali roast medium, kemasan 1 kg.",
  },
  {
    id: "fnb-002",
    propertyId: "ubud",
    name: "UHT Milk 1L",
    sku: "FNB-002",
    categoryId: "fnb",
    unit: "Liter",
    price: 22000,
    costPrice: 16500,
    stock: 36,
    minStock: 12,
    emoji: "🥛",
    description: "Susu UHT full cream 1 liter untuk bar dan breakfast.",
  },
  {
    id: "fnb-003",
    propertyId: "ubud",
    name: "Sugar Sachet",
    sku: "FNB-003",
    categoryId: "fnb",
    unit: "Box",
    price: 28000,
    costPrice: 19500,
    stock: 9,
    minStock: 10,
    emoji: "🍬",
    description: "Gula sachet 8 gram, isi 100 sachet per box.",
  },
];

export function getCategory(categoryId: string): ProductCategory | undefined {
  return CATEGORIES.find((category) => category.id === categoryId);
}

export function getProduct(productId: string): DemoProduct | undefined {
  return PRODUCTS.find((product) => product.id === productId);
}

export function toRequestLine(product: DemoProduct, qty: number): RequestLine {
  const category = getCategory(product.categoryId);
  return {
    productId: product.id,
    name: product.name,
    sku: product.sku,
    unit: product.unit,
    categoryId: product.categoryId,
    categoryName: category?.name ?? "Lainnya",
    emoji: product.emoji,
    qty,
    price: product.price,
  };
}

function lines(entries: Array<[string, number]>): RequestLine[] {
  return entries.map(([productId, qty]) => {
    const product = getProduct(productId);
    if (!product) {
      throw new Error(`Unknown demo product: ${productId}`);
    }
    return toRequestLine(product, qty);
  });
}

export function sumLines(items: RequestLine[]): number {
  return items.reduce((total, item) => total + item.price * item.qty, 0);
}

function makeRequest(
  request: Omit<DemoRequest, "total">,
): DemoRequest {
  return { ...request, total: sumLines(request.items) };
}

export const STAFF_PROFILE = {
  name: "Dewi Lestari",
  roleLabel: "Staff Departemen",
  department: "Housekeeping",
  departmentCode: "HK",
  propertyId: "ubud",
  propertyName: "Nimo Resort Ubud",
  email: "dewi.lestari@nimonimo.id",
  initials: "DL",
};

export const MOCK_STAFF_REQUESTS: DemoRequest[] = [
  makeRequest({
    id: "sr-staff-001",
    number: "SR-HK-20261221-001",
    property: "Nimo Resort Ubud",
    department: "Housekeeping",
    requester: "Dewi Lestari",
    date: "21 Des 2026",
    status: "Waiting Approval",
    note: "Kebutuhan operasional housekeeping minggu ini.",
    items: lines([
      ["cln-001", 6],
      ["gst-001", 4],
      ["cln-004", 2],
    ]),
  }),
  makeRequest({
    id: "sr-staff-002",
    number: "SR-HK-20261220-002",
    property: "Nimo Resort Ubud",
    department: "Housekeeping",
    requester: "Dewi Lestari",
    date: "20 Des 2026",
    status: "Approved",
    note: "Restock amenities kamar lantai 2.",
    items: lines([
      ["gst-002", 10],
      ["gst-003", 4],
    ]),
  }),
  makeRequest({
    id: "sr-staff-003",
    number: "SR-HK-20261219-004",
    property: "Nimo Resort Ubud",
    department: "Housekeeping",
    requester: "Dewi Lestari",
    date: "19 Des 2026",
    status: "Processing",
    note: "Persiapan renovasi area spa.",
    items: lines([
      ["eng-001", 6],
      ["eng-002", 1],
    ]),
  }),
  makeRequest({
    id: "sr-staff-004",
    number: "SR-HK-20261216-003",
    property: "Nimo Resort Ubud",
    department: "Housekeeping",
    requester: "Dewi Lestari",
    date: "16 Des 2026",
    status: "Completed",
    note: "Kebutuhan bulanan housekeeping.",
    items: lines([
      ["cln-003", 8],
      ["cln-002", 2],
    ]),
  }),
  makeRequest({
    id: "sr-staff-005",
    number: "SR-HK-20261214-002",
    property: "Nimo Resort Ubud",
    department: "Housekeeping",
    requester: "Dewi Lestari",
    date: "14 Des 2026",
    status: "Rejected",
    note: "Penggantian handuk lama.",
    rejectionReason:
      "Stok handuk baru diterima; pengajuan dapat diajukan kembali bulan depan.",
    items: lines([["gst-001", 12]]),
  }),
];

export const FINANCE_QUEUE: DemoRequest[] = [
  makeRequest({
    id: "sr-fin-001",
    number: "SR-HK-20261221-001",
    property: "Nimo Resort Ubud",
    department: "Housekeeping",
    requester: "Dewi Lestari",
    date: "21 Des 2026",
    status: "Waiting Approval",
    note: "Kebutuhan operasional housekeeping minggu ini.",
    items: lines([
      ["cln-001", 6],
      ["gst-001", 4],
      ["cln-004", 2],
    ]),
  }),
  makeRequest({
    id: "sr-fin-002",
    number: "SR-FB-20261221-002",
    property: "Nimo Beach Sanur",
    department: "Food & Beverage",
    requester: "Made Wijaya",
    date: "21 Des 2026",
    status: "Waiting Approval",
    note: "Restock minibar dan breakfast buffet akhir pekan.",
    items: lines([
      ["fnb-001", 4],
      ["fnb-002", 24],
    ]),
  }),
  makeRequest({
    id: "sr-fin-003",
    number: "SR-ENG-20261221-003",
    property: "Nimo Cliff Jimbaran",
    department: "Engineering",
    requester: "Agus Pratama",
    date: "21 Des 2026",
    status: "Waiting Approval",
    note: "Perbaikan penerangan koridor dan keran yang bocor.",
    items: lines([
      ["eng-001", 12],
      ["eng-003", 4],
    ]),
  }),
  makeRequest({
    id: "sr-fin-004",
    number: "SR-HK-20261220-005",
    property: "Nimo Cliff Jimbaran",
    department: "Housekeeping",
    requester: "Putu Ayu",
    date: "20 Des 2026",
    status: "Waiting Approval",
    note: "Stok bahan kebersihan menipis.",
    items: lines([
      ["cln-001", 8],
      ["cln-003", 6],
    ]),
  }),
  makeRequest({
    id: "sr-fin-005",
    number: "SR-FB-20261220-006",
    property: "Nimo Resort Ubud",
    department: "Food & Beverage",
    requester: "Kadek Surya",
    date: "20 Des 2026",
    status: "Waiting Approval",
    note: "Kebutuhan operasional bar.",
    items: lines([
      ["fnb-002", 12],
      ["fnb-003", 4],
    ]),
  }),
];

export const MOCK_BORROWINGS: DemoBorrowing[] = [
  {
    id: "brw-001",
    number: "BRW-20261221-001",
    fromProperty: "Nimo Resort Ubud",
    toProperty: "Nimo Beach Sanur",
    productName: "Hand Soap Refill",
    sku: "CLN-001",
    unit: "Jerigen",
    qty: 4,
    returnedQty: 0,
    price: 45000,
    total: 180000,
    date: "21 Des 2026",
    status: "Waiting Approval",
    createdBy: "Rina Kartika",
  },
  {
    id: "brw-002",
    number: "BRW-20261219-002",
    fromProperty: "Nimo Beach Sanur",
    toProperty: "Nimo Cliff Jimbaran",
    productName: "Bath Towel",
    sku: "GST-001",
    unit: "Pcs",
    qty: 12,
    returnedQty: 4,
    price: 75000,
    total: 900000,
    date: "19 Des 2026",
    status: "Partially Returned",
    createdBy: "Rina Kartika",
  },
  {
    id: "brw-003",
    number: "BRW-20261217-003",
    fromProperty: "Nimo Resort Ubud",
    toProperty: "Nimo Cliff Jimbaran",
    productName: "Extension Cable 5m",
    sku: "ENG-002",
    unit: "Pcs",
    qty: 2,
    returnedQty: 2,
    price: 125000,
    total: 250000,
    date: "17 Des 2026",
    status: "Pending Return Verification",
    createdBy: "Rina Kartika",
  },
  {
    id: "brw-004",
    number: "BRW-20261210-004",
    fromProperty: "Nimo Cliff Jimbaran",
    toProperty: "Nimo Beach Sanur",
    productName: "LED Bulb 12W",
    sku: "ENG-001",
    unit: "Pcs",
    qty: 10,
    returnedQty: 10,
    price: 38000,
    total: 380000,
    date: "10 Des 2026",
    status: "Settled",
    createdBy: "Rina Kartika",
  },
];

export const RECENT_MOVEMENTS: StockMovement[] = [
  {
    id: "mv-001",
    date: "21 Des 2026, 09:42",
    productName: "Hand Soap Refill",
    sku: "CLN-001",
    type: "Stock In",
    qty: 24,
    property: "Nimo Resort Ubud",
    user: "Rina Kartika",
    note: "Pembelian rutin dari supplier PT Bali Clean",
  },
  {
    id: "mv-002",
    date: "21 Des 2026, 08:15",
    productName: "Bath Towel",
    sku: "GST-001",
    type: "SR Approval",
    qty: -4,
    property: "Nimo Resort Ubud",
    user: "Budi Santoso",
    note: "SR-HK-20261221-001 disetujui Finance",
  },
  {
    id: "mv-003",
    date: "20 Des 2026, 16:30",
    productName: "UHT Milk 1L",
    sku: "FNB-002",
    type: "Stock Out",
    qty: -6,
    property: "Nimo Beach Sanur",
    user: "Rina Kartika",
    note: "Pemakaian bar harian",
  },
  {
    id: "mv-004",
    date: "20 Des 2026, 14:05",
    productName: "Faucet Washer",
    sku: "ENG-003",
    type: "Adjustment",
    qty: -2,
    property: "Nimo Resort Ubud",
    user: "Rina Kartika",
    note: "Selisih stock opname; barang rusak",
  },
  {
    id: "mv-005",
    date: "20 Des 2026, 11:20",
    productName: "LED Bulb 12W",
    sku: "ENG-001",
    type: "Transfer",
    qty: -10,
    property: "Nimo Cliff Jimbaran",
    user: "Rina Kartika",
    note: "BRW-20261210-004 dikirim ke Nimo Beach Sanur",
  },
  {
    id: "mv-006",
    date: "19 Des 2026, 15:48",
    productName: "Coffee Beans 1kg",
    sku: "FNB-001",
    type: "Stock In",
    qty: 12,
    property: "Nimo Beach Sanur",
    user: "Rina Kartika",
    note: "Pembelian dari Roastery Bali",
  },
];

export const ADMIN_PROPERTY_SUMMARY = [
  {
    property: "Nimo Resort Ubud",
    code: "UBD",
    lowStock: 5,
    outOfStock: 1,
    pendingSr: 2,
    inventoryValue: 94_600_000,
  },
  {
    property: "Nimo Beach Sanur",
    code: "SNR",
    lowStock: 2,
    outOfStock: 0,
    pendingSr: 1,
    inventoryValue: 86_200_000,
  },
  {
    property: "Nimo Cliff Jimbaran",
    code: "JBR",
    lowStock: 3,
    outOfStock: 2,
    pendingSr: 3,
    inventoryValue: 67_700_000,
  },
];

export const FINANCE_PROPERTY_SUMMARY = [
  {
    property: "Nimo Resort Ubud",
    code: "UBD",
    waitingSr: 2,
    waitingValue: 1_002_000,
    inventoryValue: 94_600_000,
    outstandingDebt: 0,
  },
  {
    property: "Nimo Beach Sanur",
    code: "SNR",
    waitingSr: 1,
    waitingValue: 1_188_000,
    inventoryValue: 86_200_000,
    outstandingDebt: 720_000,
  },
  {
    property: "Nimo Cliff Jimbaran",
    code: "JBR",
    waitingSr: 2,
    waitingValue: 1_188_000,
    inventoryValue: 67_700_000,
    outstandingDebt: 2_700_000,
  },
];

export const NOTIFICATIONS: Record<Role, AppNotification[]> = {
  finance: [
    {
      id: "ntf-fin-001",
      kind: "sr",
      title: "5 SR menunggu persetujuan",
      description: "Pengajuan baru dari Ubud, Sanur, dan Jimbaran.",
      time: "5 menit lalu",
    },
    {
      id: "ntf-fin-002",
      kind: "borrow",
      title: "Peminjaman menunggu persetujuan",
      description: "BRW-20261221-001: Hand Soap Refill dari Ubud ke Sanur.",
      time: "32 menit lalu",
    },
    {
      id: "ntf-fin-003",
      kind: "return",
      title: "Pengembalian menunggu verifikasi",
      description: "BRW-20261217-003: Extension Cable 5m telah dikembalikan.",
      time: "1 jam lalu",
    },
  ],
  admin: [
    {
      id: "ntf-adm-001",
      kind: "stock",
      title: "3 produk mencapai batas minimum",
      description: "Floor Cleaner, Amenities Kit, dan Sugar Sachet perlu restock.",
      time: "10 menit lalu",
    },
    {
      id: "ntf-adm-002",
      kind: "stock",
      title: "Trash Bag 60L habis",
      description: "Stok Nimo Resort Ubud saat ini 0 pack.",
      time: "25 menit lalu",
    },
    {
      id: "ntf-adm-003",
      kind: "sr",
      title: "2 SR disetujui Finance",
      description: "Siap disiapkan untuk diambil departemen.",
      time: "40 menit lalu",
    },
  ],
  staff: [
    {
      id: "ntf-stf-001",
      kind: "sr",
      title: "SR-HK-20261220-002 disetujui",
      description: "Pesanan amenities kamar lantai 2 disetujui Finance.",
      time: "1 jam lalu",
    },
    {
      id: "ntf-stf-002",
      kind: "pickup",
      title: "Barang siap diambil",
      description: "SR-HK-20261219-004 sudah disiapkan di gudang Ubud.",
      time: "3 jam lalu",
    },
    {
      id: "ntf-stf-003",
      kind: "sr",
      title: "SR-HK-20261214-002 ditolak",
      description: "Lihat alasan penolakan pada riwayat Store Request.",
      time: "Kemarin",
    },
  ],
};

export interface DemoAccount {
  role: Role;
  username: string;
  password: string;
  label: string;
  name: string;
  description: string;
  home: string;
  initials: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    role: "admin",
    username: "admin",
    password: "admin123",
    label: "Admin / Storekeeper",
    name: "Rina Kartika",
    description: "Kelola gudang, produk, user, dan operasional.",
    home: "/admin",
    initials: "RK",
  },
  {
    role: "finance",
    username: "finance",
    password: "finance123",
    label: "Finance",
    name: "Budi Santoso",
    description: "Setujui SR, peminjaman, laporan, dan audit.",
    home: "/finance",
    initials: "BS",
  },
  {
    role: "staff",
    username: "staff",
    password: "staff123",
    label: "Staff Departemen",
    name: "Dewi Lestari",
    description: "Housekeeping — Nimo Resort Ubud.",
    home: "/staff",
    initials: "DL",
  },
];

export function formatRequestTotal(request: DemoRequest): string {
  return formatIDR(request.total);
}

export function todayIndonesia(): string {
  return formatDateShort(new Date());
}

export function previewSrNumber(departmentCode: string): string {
  return buildSrNumber(new Date(), departmentCode, 1);
}
