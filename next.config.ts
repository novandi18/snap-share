import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * Security-hardened configuration.
   * CSP and other security headers are set in src/middleware.ts.
   */
  poweredByHeader: false, // Remove X-Powered-By (info disclosure)
  reactStrictMode: true,
  
  headers: async () => [
    {
      // Apply to all routes
      source: "/(.*)",
      headers: [
        // Prevent MIME-type sniffing
        { key: "X-Content-Type-Options", value: "nosniff" },
        // Prevent clickjacking
        { key: "X-Frame-Options", value: "DENY" },
        // Control referrer information
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
