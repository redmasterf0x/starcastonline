import "server-only"
import crypto from "crypto"
import { cookies } from "next/headers"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { session as sessionTable } from "@/lib/db/schema"

/**
 * Creates a Better Auth DB session row AND sets the HMAC-SHA256 signed session cookie
 * using Better Auth's exact runtime cookie name, domain, attributes, and secret.
 */
export async function createAndSetBetterAuthSession(userId: string) {
  const token = crypto.randomBytes(32).toString("hex")
  const maxAgeSeconds = 7 * 24 * 60 * 60
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000)

  await db.insert(sessionTable).values({
    id: crypto.randomUUID().replace(/-/g, ""),
    userId,
    token,
    expiresAt,
  })

  const authCtx = await auth.$context
  const secret = authCtx.secret
  const cookieConfig = authCtx.authCookies.sessionToken
  const signature = crypto.createHmac("sha256", secret).update(token).digest("base64")
  const signedValue = `${token}.${signature}`

  const cookieStore = await cookies()
  const attrs = cookieConfig.attributes || {}
  const isProd = process.env.NODE_ENV === "production"

  cookieStore.set(cookieConfig.name, signedValue, {
    httpOnly: attrs.httpOnly !== false,
    secure: isProd ? Boolean(attrs.secure ?? true) : false,
    sameSite: (attrs.sameSite as "lax" | "strict" | "none" | undefined) || "lax",
    path: attrs.path || "/",
    ...(isProd && attrs.domain ? { domain: attrs.domain } : {}),
    maxAge: maxAgeSeconds,
    expires: expiresAt,
  })

  return { token, expiresAt }
}
