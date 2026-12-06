"use client"

import React, { createContext, useContext, useState, useEffect, useRef } from "react"
import {
  actionCreateCart,
  actionAddToCart,
  actionUpdateCartLine,
  actionRemoveCartLines,
  actionGetCart,
} from "@/app/actions/shopify-cart"
import {
  buildShopifyPermalink,
  isTrustedShopifyCheckoutUrl,
  type ShopifyCart,
} from "@/lib/shopify"
import { toast } from "sonner"

export interface LocalCartItem {
  variantId: string
  lineId?: string
  productId: string
  productTitle: string
  productHandle: string
  variantTitle: string
  price: number
  currencyCode?: string
  image: string
  quantity: number
  selectedOptions?: { name: string; value: string }[]
}

interface CartContextValue {
  items: LocalCartItem[]
  totalQuantity: number
  subtotal: number
  currencyCode: string
  isOpen: boolean
  isSyncing: boolean
  isCheckingOut: boolean
  openCart: () => void
  closeCart: () => void
  toggleCart: () => void
  addItem: (item: Omit<LocalCartItem, "quantity">, quantity?: number) => Promise<void>
  updateQuantity: (variantId: string, quantity: number) => Promise<void>
  removeItem: (variantId: string) => Promise<void>
  clearCart: () => void
  proceedToCheckout: () => Promise<void>
}

const CartContext = createContext<CartContextValue | null>(null)

const STORAGE_KEY = "starcast_shopify_cart_v1"
const CART_ID_KEY = "starcast_shopify_cart_id"

function isRealShopifyCartId(id: string | null | undefined): id is string {
  return Boolean(id && id.startsWith("gid://shopify/Cart/"))
}

function attachLineIdsFromRemoteCart(
  localItems: LocalCartItem[],
  remoteCart: ShopifyCart | null
): LocalCartItem[] {
  if (!remoteCart || !Array.isArray(remoteCart.lines)) return localItems
  const lineIdByVariant = new Map<string, string>()
  for (const line of remoteCart.lines) {
    if (line?.merchandise?.id && line?.id) {
      lineIdByVariant.set(line.merchandise.id, line.id)
    }
  }
  return localItems.map((item) => ({
    ...item,
    lineId: lineIdByVariant.get(item.variantId) || item.lineId,
  }))
}

function doesRemoteCartMatchLocal(
  localItems: LocalCartItem[],
  remoteCart: ShopifyCart | null
): boolean {
  if (!remoteCart || !Array.isArray(remoteCart.lines)) return false
  if (remoteCart.lines.length !== localItems.length) return false
  const remoteQtyByVariant = new Map<string, number>()
  for (const line of remoteCart.lines) {
    const vid = line?.merchandise?.id
    if (!vid) return false
    remoteQtyByVariant.set(vid, (remoteQtyByVariant.get(vid) || 0) + (line.quantity || 0))
  }
  for (const item of localItems) {
    if (remoteQtyByVariant.get(item.variantId) !== item.quantity) {
      return false
    }
  }
  return true
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<LocalCartItem[]>([])
  const [cartId, setCartId] = useState<string | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [isCheckingOut, setIsCheckingOut] = useState(false)

  const itemsRef = useRef<LocalCartItem[]>([])
  const cartIdRef = useRef<string | null>(null)

  const saveItems = (newItems: LocalCartItem[]) => {
    itemsRef.current = newItems
    setItems(newItems)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newItems))
    } catch {}
  }

  const saveCartId = (id: string | null) => {
    const validId = isRealShopifyCartId(id) ? id : null
    cartIdRef.current = validId
    setCartId(validId)
    try {
      if (validId) {
        localStorage.setItem(CART_ID_KEY, validId)
      } else {
        localStorage.removeItem(CART_ID_KEY)
      }
    } catch {}
  }

  // Initialize from LocalStorage & stay in sync across browser tabs
  useEffect(() => {
    const loadFromStorage = () => {
      try {
        const savedItems = localStorage.getItem(STORAGE_KEY)
        if (savedItems) {
          const parsed = JSON.parse(savedItems)
          if (Array.isArray(parsed)) {
            const sanitized = parsed
              .filter((i) => i && typeof i.variantId === "string" && Number(i.quantity) > 0)
              .map((i) => ({
                ...i,
                quantity: Math.max(1, Math.min(99, Math.floor(Number(i.quantity) || 1))),
              }))
            itemsRef.current = sanitized
            setItems(sanitized)
          }
        }
        const savedCartId = localStorage.getItem(CART_ID_KEY)
        if (isRealShopifyCartId(savedCartId)) {
          cartIdRef.current = savedCartId
          setCartId(savedCartId)
        } else if (savedCartId) {
          localStorage.removeItem(CART_ID_KEY)
        }
      } catch {}
    }

    loadFromStorage()
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === CART_ID_KEY) {
        loadFromStorage()
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  const rebuildRemoteCart = async (targetItems: LocalCartItem[]) => {
    if (targetItems.length === 0) {
      saveCartId(null)
      return null
    }
    const lines = targetItems.map((i) => ({
      merchandiseId: i.variantId,
      quantity: i.quantity,
    }))
    const fresh = await actionCreateCart(lines)
    if (fresh && isRealShopifyCartId(fresh.id)) {
      saveCartId(fresh.id)
      saveItems(attachLineIdsFromRemoteCart(itemsRef.current, fresh))
      return fresh
    }
    saveCartId(null)
    return fresh
  }

  const totalQuantity = items.reduce((acc, item) => acc + item.quantity, 0)
  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0)
  const currencyCode = items[0]?.currencyCode || "USD"

  const openCart = () => setIsOpen(true)
  const closeCart = () => setIsOpen(false)
  const toggleCart = () => setIsOpen((prev) => !prev)

  // Add Item to Cart
  const addItem = async (
    itemData: Omit<LocalCartItem, "quantity">,
    quantity: number = 1
  ) => {
    const cleanQty = Math.max(1, Math.min(99, Math.floor(Number(quantity) || 1)))
    const current = itemsRef.current
    const existingIndex = current.findIndex((i) => i.variantId === itemData.variantId)
    let nextItems: LocalCartItem[]

    if (existingIndex > -1) {
      nextItems = current.map((it, idx) =>
        idx === existingIndex
          ? { ...it, quantity: Math.min(99, it.quantity + cleanQty) }
          : it
      )
    } else {
      nextItems = [...current, { ...itemData, quantity: cleanQty }]
    }

    saveItems(nextItems)
    openCart()
    toast.success(`Added ${itemData.productTitle} to your cart!`)

    // Background sync with Shopify Storefront Cart
    setIsSyncing(true)
    try {
      const currentCartId = cartIdRef.current
      if (!isRealShopifyCartId(currentCartId)) {
        await rebuildRemoteCart(nextItems)
      } else {
        const updated = await actionAddToCart(currentCartId, [
          { merchandiseId: itemData.variantId, quantity: cleanQty },
        ])
        if (updated && isRealShopifyCartId(updated.id)) {
          saveCartId(updated.id)
          saveItems(attachLineIdsFromRemoteCart(itemsRef.current, updated))
        } else {
          // Existing cart expired or completed — create a fresh cart matching local items
          await rebuildRemoteCart(itemsRef.current)
        }
      }
    } catch (err) {
      console.warn("Shopify cart sync error:", err)
    } finally {
      setIsSyncing(false)
    }
  }

  // Update item quantity
  const updateQuantity = async (variantId: string, quantity: number) => {
    const cleanQty = Math.floor(Number(quantity) || 0)
    if (cleanQty <= 0) {
      await removeItem(variantId)
      return
    }
    const clampedQty = Math.min(99, cleanQty)
    const current = itemsRef.current
    const targetItem = current.find((i) => i.variantId === variantId)
    const nextItems = current.map((item) =>
      item.variantId === variantId ? { ...item, quantity: clampedQty } : item
    )
    saveItems(nextItems)

    setIsSyncing(true)
    try {
      const currentCartId = cartIdRef.current
      if (isRealShopifyCartId(currentCartId) && targetItem?.lineId) {
        const updated = await actionUpdateCartLine(currentCartId, targetItem.lineId, clampedQty)
        if (updated && isRealShopifyCartId(updated.id)) {
          saveCartId(updated.id)
          saveItems(attachLineIdsFromRemoteCart(itemsRef.current, updated))
        } else {
          await rebuildRemoteCart(itemsRef.current)
        }
      } else {
        await rebuildRemoteCart(itemsRef.current)
      }
    } catch (err) {
      console.warn("Shopify cart line update error:", err)
    } finally {
      setIsSyncing(false)
    }
  }

  // Remove item
  const removeItem = async (variantId: string) => {
    const current = itemsRef.current
    const itemToRemove = current.find((i) => i.variantId === variantId)
    const nextItems = current.filter((i) => i.variantId !== variantId)
    saveItems(nextItems)

    if (nextItems.length === 0) {
      saveCartId(null)
      return
    }

    setIsSyncing(true)
    try {
      const currentCartId = cartIdRef.current
      if (isRealShopifyCartId(currentCartId) && itemToRemove?.lineId) {
        const updated = await actionRemoveCartLines(currentCartId, [itemToRemove.lineId])
        if (updated && isRealShopifyCartId(updated.id)) {
          saveCartId(updated.id)
          saveItems(attachLineIdsFromRemoteCart(itemsRef.current, updated))
        } else {
          await rebuildRemoteCart(itemsRef.current)
        }
      } else {
        await rebuildRemoteCart(itemsRef.current)
      }
    } catch (err) {
      console.warn("Shopify cart line removal error:", err)
    } finally {
      setIsSyncing(false)
    }
  }

  const clearCart = () => {
    saveItems([])
    saveCartId(null)
  }

  // Proceed to Shopify checkout — guarantees remote cart matches displayed items 100%
  const proceedToCheckout = async () => {
    const currentItems = itemsRef.current
    if (currentItems.length === 0) return

    setIsCheckingOut(true)
    try {
      const fallbackLines = currentItems.map((i) => ({
        merchandiseId: i.variantId,
        quantity: i.quantity,
      }))

      let checkoutUrl: string | null = null
      const currentCartId = cartIdRef.current

      if (isRealShopifyCartId(currentCartId)) {
        const remoteCart = await actionGetCart(currentCartId)
        if (
          remoteCart?.checkoutUrl &&
          doesRemoteCartMatchLocal(currentItems, remoteCart) &&
          isTrustedShopifyCheckoutUrl(remoteCart.checkoutUrl)
        ) {
          checkoutUrl = remoteCart.checkoutUrl
        }
      }

      if (!checkoutUrl) {
        const freshCart = await actionCreateCart(fallbackLines)
        if (freshCart && isRealShopifyCartId(freshCart.id)) {
          saveCartId(freshCart.id)
          saveItems(attachLineIdsFromRemoteCart(itemsRef.current, freshCart))
        }
        if (freshCart?.checkoutUrl && isTrustedShopifyCheckoutUrl(freshCart.checkoutUrl)) {
          checkoutUrl = freshCart.checkoutUrl
        }
      }

      if (!checkoutUrl) {
        const permalink = buildShopifyPermalink(fallbackLines)
        if (isTrustedShopifyCheckoutUrl(permalink)) {
          checkoutUrl = permalink
        }
      }

      if (!checkoutUrl) {
        toast.error("Unable to connect to Shopify checkout right now. Please try again.")
        return
      }

      window.location.href = checkoutUrl
    } catch (err) {
      console.error("Checkout redirection error:", err)
      const fallbackUrl = buildShopifyPermalink(
        currentItems.map((i) => ({ merchandiseId: i.variantId, quantity: i.quantity }))
      )
      if (isTrustedShopifyCheckoutUrl(fallbackUrl)) {
        window.location.href = fallbackUrl
      } else {
        toast.error("Checkout failed. Please try again.")
      }
    } finally {
      setIsCheckingOut(false)
    }
  }

  return (
    <CartContext.Provider
      value={{
        items,
        totalQuantity,
        subtotal,
        currencyCode,
        isOpen,
        isSyncing,
        isCheckingOut,
        openCart,
        closeCart,
        toggleCart,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        proceedToCheckout,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useShopifyCart() {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error("useShopifyCart must be used within a CartProvider")
  }
  return context
}
