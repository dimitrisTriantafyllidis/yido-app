import { NextRequest, NextResponse } from "next/server";

/**
 * Content Security Policy with a fresh nonce per request (backlog §2.9).
 *
 * Scripts: no 'unsafe-inline'. Only scripts carrying the nonce run, and with 'strict-dynamic'
 * the scripts they load (Turnstile, Plausible after consent) are trusted too.
 *
 * Styles: 'unsafe-inline' stays on purpose. The templates use React inline style attributes,
 * which a nonce cannot cover; injected CSS is far less dangerous than injected script.
 */

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const isDev = process.env.NODE_ENV === "development";
const apiOrigin = origin(process.env.NEXT_PUBLIC_API_URL) ?? "http://localhost:5000";
const plausibleOrigin = origin(process.env.NEXT_PUBLIC_PLAUSIBLE_SRC) ?? "https://plausible.io";
// Media can be served from a CDN host; list extra origins comma-separated.
const mediaOrigins = (process.env.NEXT_PUBLIC_MEDIA_ORIGINS ?? "")
  .split(",")
  .map((o) => origin(o.trim()))
  .filter((o): o is string => !!o);

export function buildCsp(nonce: string): string {
  const media = [apiOrigin, "https://*.blob.core.windows.net", ...mediaOrigins].join(" ");
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://images.unsplash.com ${media}`,
    "font-src 'self' data:",
    `media-src 'self' blob: ${media}`,
    `connect-src 'self' ${apiOrigin} ${plausibleOrigin} https://challenges.cloudflare.com${isDev ? " ws: wss:" : ""}`,
    "frame-src https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://maps.google.com https://www.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);

  // Next.js reads the nonce from the request's CSP header and adds it to its own scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: skip static files, images and prefetches (they do not need a CSP).
      source: "/((?!api|_next/static|_next/image|favicon.ico|landing/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
