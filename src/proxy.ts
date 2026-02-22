import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * SnapShare — Security Middleware (A05:2021 — Security Misconfiguration)
 *
 * Sets strict HTTP security headers on every response:
 *   - Content-Security-Policy (CSP)
 *   - Strict-Transport-Security (HSTS)
 *   - X-Content-Type-Options
 *   - X-Frame-Options
 *   - Referrer-Policy
 *   - Permissions-Policy
 */

/**
 * Build a strict CSP that:
 *  - Allows scripts only from 'self' (Next.js bundles) + inline for Next.js hydration
 *  - Allows styles from 'self' + 'unsafe-inline' (Tailwind injects inline styles)
 *  - Allows connections to self + PeerJS cloud signaling (WSS) + Google STUN
 *  - Blocks all other origins / object / frame embedding
 */
function buildCSP(): string {
  const directives = [
    // Fallback: block everything by default
    "default-src 'self'",

    // Scripts: self + Next.js requires inline (nonce-based would be ideal
    // but Next.js App Router doesn't natively support nonces without custom server)
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",

    // Styles: self + inline for Tailwind/Framer
    "style-src 'self' 'unsafe-inline'",

    // Images: self + data URIs (QR code) + blob
    "img-src 'self' data: blob:",

    // Fonts: self + Google Fonts CDN
    "font-src 'self' https://fonts.gstatic.com",

    // Connect: self + PeerJS signaling + STUN/TURN
    // PeerJS default cloud uses 0.peerjs.com
    "connect-src 'self' wss://0.peerjs.com https://0.peerjs.com wss://*.peerjs.com https://*.peerjs.com",

    // Workers: self (if ever needed for crypto offloading)
    "worker-src 'self' blob:",

    // Block everything else
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",

    // Prevent loading mixed content
    "upgrade-insecure-requests",
  ];

  return directives.join("; ");
}

export default function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const headers = response.headers;

  // ── Content Security Policy ──
  headers.set("Content-Security-Policy", buildCSP());

  // ── HSTS: Force HTTPS for 1 year, include subdomains ──
  headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains; preload"
  );

  // ── Prevent MIME-type sniffing ──
  headers.set("X-Content-Type-Options", "nosniff");

  // ── Prevent clickjacking ──
  headers.set("X-Frame-Options", "DENY");

  // ── Referrer: don't leak full URL to third parties ──
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  // ── Permissions Policy: disable unnecessary APIs ──
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=()"
  );

  // ── Prevent cross-origin information leaks ──
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "credentialless");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");

  // ── X-DNS-Prefetch-Control ──
  headers.set("X-DNS-Prefetch-Control", "off");

  // ── Suppress X-Powered-By ──
  headers.delete("X-Powered-By");

  return response;
}

/**
 * Apply middleware to all routes except static assets and Next.js internals.
 */
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (browser request)
     * - public folder assets
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
