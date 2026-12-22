"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { CatalogProductDTO, CatalogVariantDTO } from "@/lib/catalog/seed-data";
import { FREE_SHIPPING_THRESHOLD_CENTS } from "@/lib/checkout/pricing";

export interface CartEntry {
  productId: string;
  productSlug: string;
  productName: string;
  categoryName: string;
  primaryHex: string;
  packagingStyle: CatalogProductDTO["packagingStyle"];
  variantId: string;
  variantLabel: string;
  sku: string;
  unitPriceInCents: number;
  quantity: number;
}

interface CartContextValue {
  items: CartEntry[];
  isHydrated: boolean;
  isDrawerOpen: boolean;
  totalItemsCount: number;
  subtotalInCents: number;
  freeShippingProgressPct: number;
  remainingForFreeShippingInCents: number;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (
    product: CatalogProductDTO,
    variant: CatalogVariantDTO,
    quantity?: number,
    openCartDrawer?: boolean
  ) => void;
  updateQuantity: (variantId: string, nextQuantity: number) => void;
  removeItem: (variantId: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "cultivida_cart_v1";

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartEntry[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CartEntry[];
        if (Array.isArray(parsed)) {
          setItems(
            parsed.filter(
              (entry) =>
                entry &&
                typeof entry.variantId === "string" &&
                typeof entry.quantity === "number" &&
                entry.quantity > 0
            )
          );
        }
      }
    } catch {
      // Ignora estado corrompido no localStorage
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Storage indisponível
    }
  }, [items, isHydrated]);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const addItem = useCallback(
    (
      product: CatalogProductDTO,
      variant: CatalogVariantDTO,
      quantity = 1,
      openCartDrawer = false
    ) => {
      setItems((prev) => {
        const idx = prev.findIndex((i) => i.variantId === variant.id);
        if (idx >= 0) {
          const next = [...prev];
          const current = next[idx]!;
          next[idx] = {
            ...current,
            unitPriceInCents: variant.priceInCents,
            quantity: Math.min(20, current.quantity + quantity),
          };
          return next;
        }
        return [
          ...prev,
          {
            productId: product.id,
            productSlug: product.slug,
            productName: product.name,
            categoryName: product.categoryName,
            primaryHex: product.primaryHex,
            packagingStyle: product.packagingStyle,
            variantId: variant.id,
            variantLabel: variant.label,
            sku: variant.sku,
            unitPriceInCents: variant.priceInCents,
            quantity: Math.min(20, Math.max(1, quantity)),
          },
        ];
      });

      if (openCartDrawer) {
        setIsDrawerOpen(true);
      }
    },
    []
  );

  const updateQuantity = useCallback((variantId: string, nextQuantity: number) => {
    if (nextQuantity <= 0) {
      setItems((prev) => prev.filter((i) => i.variantId !== variantId));
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.variantId === variantId
          ? { ...item, quantity: Math.min(20, nextQuantity) }
          : item
      )
    );
  }, []);

  const removeItem = useCallback((variantId: string) => {
    setItems((prev) => prev.filter((i) => i.variantId !== variantId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const metrics = useMemo(() => {
    const totalItemsCount = items.reduce((acc, item) => acc + item.quantity, 0);
    const subtotalInCents = items.reduce(
      (acc, item) => acc + item.unitPriceInCents * item.quantity,
      0
    );
    const freeShippingProgressPct = Math.min(
      100,
      Math.round((subtotalInCents / FREE_SHIPPING_THRESHOLD_CENTS) * 100)
    );
    const remainingForFreeShippingInCents = Math.max(
      0,
      FREE_SHIPPING_THRESHOLD_CENTS - subtotalInCents
    );

    return {
      totalItemsCount,
      subtotalInCents,
      freeShippingProgressPct,
      remainingForFreeShippingInCents,
    };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        isHydrated,
        isDrawerOpen,
        ...metrics,
        openDrawer,
        closeDrawer,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart deve ser utilizado dentro de CartProvider.");
  }
  return ctx;
}
