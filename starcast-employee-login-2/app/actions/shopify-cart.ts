"use server"

import {
  createShopifyCart,
  addLinesToShopifyCart,
  updateShopifyCartLine,
  removeShopifyCartLines,
  getShopifyCart,
  buildShopifyPermalink,
  isTrustedShopifyCheckoutUrl,
  type ShopifyCart,
} from "@/lib/shopify"

function sanitizeLines(
  lines: { merchandiseId: string; quantity: number }[]
): { merchandiseId: string; quantity: number }[] {
  if (!Array.isArray(lines)) return []
  return lines
    .slice(0, 50)
    .filter(
      (l) =>
        l &&
        typeof l.merchandiseId === "string" &&
        l.merchandiseId.trim().length > 0 &&
        l.merchandiseId.length <= 160 &&
        !l.merchandiseId.startsWith("v-") &&
        !l.merchandiseId.startsWith("demo-")
    )
    .map((l) => ({
      merchandiseId: l.merchandiseId.trim(),
      quantity: Math.max(1, Math.min(99, Math.floor(Number(l.quantity) || 1))),
    }))
}

function isValidShopifyCartId(cartId: unknown): cartId is string {
  return (
    typeof cartId === "string" &&
    cartId.startsWith("gid://shopify/Cart/") &&
    cartId.length <= 300
  )
}

export async function actionCreateCart(
  lines: { merchandiseId: string; quantity: number }[] = []
): Promise<ShopifyCart | null> {
  try {
    const cleanLines = sanitizeLines(lines)
    return await createShopifyCart(cleanLines)
  } catch (err) {
    console.error("actionCreateCart error:", err)
    return null
  }
}

export async function actionAddToCart(
  cartId: string,
  lines: { merchandiseId: string; quantity: number }[]
): Promise<ShopifyCart | null> {
  try {
    if (!isValidShopifyCartId(cartId)) return null
    const cleanLines = sanitizeLines(lines)
    if (cleanLines.length === 0) return null
    return await addLinesToShopifyCart(cartId, cleanLines)
  } catch (err) {
    console.error("actionAddToCart error:", err)
    return null
  }
}

export async function actionUpdateCartLine(
  cartId: string,
  lineId: string,
  quantity: number
): Promise<ShopifyCart | null> {
  try {
    if (!isValidShopifyCartId(cartId) || typeof lineId !== "string" || !lineId.trim()) {
      return null
    }
    const cleanQty = Math.max(0, Math.min(99, Math.floor(Number(quantity) || 0)))
    return await updateShopifyCartLine(cartId, lineId.trim(), cleanQty)
  } catch (err) {
    console.error("actionUpdateCartLine error:", err)
    return null
  }
}

export async function actionRemoveCartLines(
  cartId: string,
  lineIds: string[]
): Promise<ShopifyCart | null> {
  try {
    if (!isValidShopifyCartId(cartId) || !Array.isArray(lineIds)) return null
    const cleanIds = lineIds
      .slice(0, 50)
      .filter((id) => typeof id === "string" && id.trim().length > 0)
    if (cleanIds.length === 0) return null
    return await removeShopifyCartLines(cartId, cleanIds)
  } catch (err) {
    console.error("actionRemoveCartLines error:", err)
    return null
  }
}

export async function actionGetCart(cartId: string): Promise<ShopifyCart | null> {
  try {
    if (!isValidShopifyCartId(cartId)) return null
    return await getShopifyCart(cartId)
  } catch (err) {
    console.error("actionGetCart error:", err)
    return null
  }
}

export async function actionGetCheckoutUrl(
  cartId: string | null,
  fallbackItems: { merchandiseId: string; quantity: number }[] = []
): Promise<string> {
  if (cartId && isValidShopifyCartId(cartId)) {
    const cart = await getShopifyCart(cartId)
    if (cart?.checkoutUrl && isTrustedShopifyCheckoutUrl(cart.checkoutUrl)) {
      return cart.checkoutUrl
    }
  }

  const cleanFallback = sanitizeLines(fallbackItems)
  if (cleanFallback.length > 0) {
    return buildShopifyPermalink(cleanFallback)
  }

  return "/merch"
}
