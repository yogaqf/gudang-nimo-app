import { buildSrNumber, formatDateShort } from "@/lib/format";
import { MOCK_STAFF_REQUESTS } from "@/lib/mock-data";
import type { CatalogProduct } from "@/lib/products/types";
import type { DemoRequest, RequestLine } from "@/lib/types";

/** Identitas ringkas staff yang login, untuk tampilan & SR demo di browser. */
export interface StaffIdentity {
  name: string;
  department: string;
  departmentCode: string;
  propertyName: string;
}

export interface CartItem {
  productId: string;
  qty: number;
}

export interface StaffState {
  cart: CartItem[];
  requests: DemoRequest[];
}

const STORAGE_KEY = "gudang-nimo:staff-demo:v1";
const EMPTY_STATE: StaffState = { cart: [], requests: [] };

let state: StaffState = EMPTY_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function loadState(): StaffState {
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<StaffState>;
    const cart = Array.isArray(parsed.cart)
      ? parsed.cart.filter(
          (item): item is CartItem =>
            typeof item?.productId === "string" &&
            typeof item?.qty === "number" &&
            item.qty > 0,
        )
      : [];
    const requests = Array.isArray(parsed.requests)
      ? parsed.requests.filter(
          (request) =>
            typeof request?.id === "string" &&
            typeof request?.number === "string" &&
            Array.isArray(request?.items),
        )
      : [];
    return { cart, requests };
  } catch {
    return EMPTY_STATE;
  }
}

function ensureLoaded() {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    state = loadState();
  }
}

function persist(next: StaffState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage penuh / diblokir: state tetap jalan di memori.
  }
}

function commit(next: StaffState) {
  ensureLoaded();
  state = next;
  if (typeof window !== "undefined") {
    persist(next);
  }
  listeners.forEach((listener) => listener());
}

export function subscribeStaffStore(listener: () => void) {
  ensureLoaded();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStaffSnapshot(): StaffState {
  ensureLoaded();
  return state;
}

export function getStaffServerSnapshot(): StaffState {
  return EMPTY_STATE;
}

export function addToCart(product: CatalogProduct, amount = 1) {
  if (product.stock <= 0) return;
  ensureLoaded();
  const existing = state.cart.find((item) => item.productId === product.id);
  const nextQty = Math.min((existing?.qty ?? 0) + amount, product.stock);
  if (nextQty <= 0) return;
  const cart = existing
    ? state.cart.map((item) =>
        item.productId === product.id ? { ...item, qty: nextQty } : item,
      )
    : [...state.cart, { productId: product.id, qty: nextQty }];
  commit({ ...state, cart });
}

export function setCartQty(
  productId: string,
  qty: number,
  product: CatalogProduct | undefined,
) {
  ensureLoaded();
  if (!product) {
    removeFromCart(productId);
    return;
  }
  const clamped = Math.max(0, Math.min(qty, product.stock));
  if (clamped <= 0) {
    removeFromCart(productId);
    return;
  }
  commit({
    ...state,
    cart: state.cart.map((item) =>
      item.productId === productId ? { ...item, qty: clamped } : item,
    ),
  });
}

export function removeFromCart(productId: string) {
  ensureLoaded();
  commit({
    ...state,
    cart: state.cart.filter((item) => item.productId !== productId),
  });
}

export function clearCart() {
  ensureLoaded();
  commit({ ...state, cart: [] });
}

function toRequestLine(product: CatalogProduct, qty: number): RequestLine {
  return {
    productId: product.id,
    name: product.name,
    sku: product.sku,
    unit: product.unit,
    categoryId: product.categoryId,
    categoryName: product.categoryName,
    emoji: product.emoji,
    qty,
    price: product.price,
  };
}

export function submitStoreRequest(
  note: string,
  identity: StaffIdentity,
  products: CatalogProduct[],
): DemoRequest | null {
  ensureLoaded();
  const trimmedNote = note.trim();
  if (!trimmedNote) return null;

  const productById = new Map(products.map((product) => [product.id, product]));
  const items: RequestLine[] = state.cart.flatMap((item) => {
    const product = productById.get(item.productId);
    if (!product || item.qty <= 0 || product.stock <= 0) return [];
    return [toRequestLine(product, Math.min(item.qty, product.stock))];
  });
  if (items.length === 0) return null;

  const now = new Date();
  const code = identity.departmentCode;
  const datePrefix = buildSrNumber(now, code, 1).slice(0, -3);
  const usedNumbers = [
    ...MOCK_STAFF_REQUESTS.map((request) => request.number),
    ...state.requests.map((request) => request.number),
  ].filter((number) => number.startsWith(datePrefix));
  const maxSequence = usedNumbers.reduce((max, number) => {
    const sequence = Number(number.slice(datePrefix.length));
    return Number.isFinite(sequence) ? Math.max(max, sequence) : max;
  }, 0);
  const number = buildSrNumber(now, code, maxSequence + 1);

  const request: DemoRequest = {
    id: `sr-local-${now.getTime()}`,
    number,
    property: identity.propertyName,
    department: identity.department,
    requester: identity.name,
    date: formatDateShort(now),
    status: "Waiting Approval",
    note: trimmedNote,
    total: items.reduce((total, item) => total + item.price * item.qty, 0),
    items,
  };

  commit({ cart: [], requests: [request, ...state.requests] });
  return request;
}
