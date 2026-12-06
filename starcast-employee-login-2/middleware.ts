import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"

// Routes that require authentication. Role checks (admin/crew) and full DB
// session validation happen server-side in the pages/layouts themselves.
const PROTECTED_ROUTES = ["/dashboard", "/admin", "/production", "/staff", "/portal", "/onboarding"]

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const sessionCookie = getSessionCookie(request)

  // Protect authenticated routes - redirect to login if no session cookie is present.
  // Note: We intentionally do NOT redirect /login or /signup away based on cookie presence
  // alone, because an expired or revoked cookie would otherwise create a redirect loop.
  const isProtected = PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  )
  if (isProtected && !sessionCookie) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.searchParams.set("redirect", pathname)
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}
