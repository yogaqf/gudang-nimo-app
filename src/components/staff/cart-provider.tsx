"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { CartSheet } from "@/components/staff/cart-sheet";
import { formatDateShort } from "@/lib/format";
import type {
  CatalogCategory,
  CatalogProduct,
} from "@/lib/products/types";
import {
  addToCart,
  clearCart,
  getStaffServerSnapshot,
  getStaffSnapshot,
  removeFromCart,
  setCartQty,
  subscribeStaffStore,
  type StaffIdentity,
} from "@/lib/staff-store";
import { createStoreRequestAction } from "@/lib/store-requests/actions";
import type { DemoRequest } from "@/lib/types";
import { toast } from "sonner";

export interface CartLine {
  product: CatalogProduct;
  qty: number;
}

export interface CartContextValue {
  staff: StaffIdentity;
  products: CatalogProduct[];
  categories: CatalogCategory[];
  lines: CartLine[];
  totalItems: number;
  subtotal: number;
  requests: DemoRequest[];
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  openCart: () => void;
  closeCart: () => void;
  addItem: (product: CatalogProduct, amount?: number) => void;
  setQty: (productId: string, qty: number) => void;
  removeItem: (productId: string) => void;
  clear: () => void;
  submitRequest: (note: string) => Promise<DemoRequest | null>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({
  staff,
  products,
  categories,
  children,
}: {
  staff: StaffIdentity;
  products: CatalogProduct[];
  categories: CatalogCategory[];
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const state = useSyncExternalStore(
    subscribeStaffStore,
    getStaffSnapshot,
    getStaffServerSnapshot,
  );

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );

  const lines = useMemo<CartLine[]>(
    () =>
      state.cart.flatMap((item) => {
        const product = productById.get(item.productId);
        if (!product || item.qty <= 0 || product.stock <= 0) return [];
        const qty = Math.min(item.qty, product.stock);
        return [{ product, qty }];
      }),
    [state.cart, productById],
  );

  const totalItems = useMemo(
    () => lines.reduce((total, line) => total + line.qty, 0),
    [lines],
  );
  const subtotal = useMemo(
    () => lines.reduce((total, line) => total + line.product.price * line.qty, 0),
    [lines],
  );

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const setQty = useCallback(
    (productId: string, qty: number) => {
      setCartQty(productId, qty, productById.get(productId));
    },
    [productById],
  );

  const submitRequest = useCallback(
    async (note: string): Promise<DemoRequest | null> => {
      if (lines.length === 0) {
        toast.error("Keranjang masih kosong.");
        return null;
      }

      const result = await createStoreRequestAction({
        note,
        items: lines.map((line) => ({
          productId: line.product.id,
          qty: line.qty,
        })),
      });

      if (!result.ok || !result.data) {
        toast.error(
          result.ok
            ? "Gagal mengajukan Store Request"
            : result.error ?? "Gagal mengajukan Store Request",
        );
        return null;
      }

      clearCart();

      const created = result.data;
      const request: DemoRequest = {
        id: `sr-db-${created.id}`,
        number: created.requestNumber,
        property: staff.propertyName,
        department: staff.department,
        requester: staff.name,
        date: formatDateShort(new Date(created.createdAt)),
        status: created.status,
        note: note.trim(),
        total: created.total,
        items: lines.map((line) => ({
          productId: line.product.id,
          name: line.product.name,
          sku: line.product.sku,
          unit: line.product.unit,
          categoryId: line.product.categoryId,
          categoryName: line.product.categoryName,
          emoji: line.product.emoji,
          qty: line.qty,
          price: line.product.price,
        })),
      };

      return request;
    },
    [staff, lines],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      staff,
      products,
      categories,
      lines,
      totalItems,
      subtotal,
      requests: state.requests,
      isOpen,
      setOpen: setIsOpen,
      openCart,
      closeCart,
      addItem: addToCart,
      setQty,
      removeItem: removeFromCart,
      clear: clearCart,
      submitRequest,
    }),
    [
      staff,
      products,
      categories,
      lines,
      totalItems,
      subtotal,
      state.requests,
      isOpen,
      openCart,
      closeCart,
      setQty,
      submitRequest,
    ],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <CartSheet />
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart harus dipakai di dalam CartProvider");
  }
  return context;
}

export function useCartOptional(): CartContextValue | null {
  return useContext(CartContext);
}