export function escapeHtml(input: unknown): string {
  const str = String(input ?? "")
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/**
 * Sanitizes untrusted inbound email HTML before storing or rendering in Staff/Admin inboxes.
 * Strips executable elements (<script>, <iframe>, <object>, <embed>, <svg>, <form>, <meta>, <base>),
 * inline event handlers (onload, onerror, onclick, etc.), and dangerous URI schemes (javascript:, vbscript:, data:text/html).
 */
export function sanitizeInboundEmailHtml(rawHtml: string | null | undefined): string {
  if (!rawHtml) return ""
  return rawHtml
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|iframe|object|embed|applet|form|input|button|textarea|select|meta|base|link|svg|math)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|iframe|object|embed|applet|form|input|button|textarea|select|meta|base|link|svg|math)\b[^>]*\/?>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(href|src|xlink:href|formaction|action|background|poster)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data:(?!image\/(?:png|jpeg|jpg|gif|webp);base64,))[^"']*\2/gi, ' $1="#"')
    .replace(/\s+(href|src|xlink:href|formaction|action|background|poster)\s*=\s*(?:javascript:|vbscript:|data:)[^\s>]*/gi, ' $1="#"')
    .replace(/expression\s*\(/gi, "blocked(")
    .replace(/url\s*\(\s*["']?\s*javascript:/gi, "url(#")
}
