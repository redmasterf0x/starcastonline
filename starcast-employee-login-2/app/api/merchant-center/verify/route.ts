import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const code = (request.nextUrl.searchParams.get("code") || "").trim()
  const expectedCode = (process.env.GOOGLE_SITE_VERIFICATION_FILE_CODE || "").trim()

  // Security: Only confirm verification for an explicitly configured verification token
  // to prevent third-party Google Search Console / Merchant Center domain hijacking or XSS.
  if (!expectedCode || !/^[a-zA-Z0-9_-]{8,128}$/.test(code) || code !== expectedCode) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    })
  }

  return new NextResponse(`google-site-verification: google${code}.html\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600",
    },
  })
}

