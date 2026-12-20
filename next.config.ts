import type { NextConfig } from "next";

/**
 * Security headers.
 * EMBED_ALLOWED_ORIGINS: space-separated origins allowed to embed this site in an <iframe>
 *   (e.g. "https://www.mako-bouzu.com"). Unset = no site may embed it.
 *   The parent must also allow the mic on the tag: <iframe allow="microphone; screen-wake-lock">.
 */
// The artist's portfolio may always embed the work; EMBED_ALLOWED_ORIGINS adds more.
const origins = ["https://www.mako-bouzu.com", "https://mako-bouzu.com", ...(process.env.EMBED_ALLOWED_ORIGINS ?? "").split(/[\s,]+/).filter(Boolean)];
const frameAncestors = origins.length ? `'self' ${origins.join(" ")}` : "'self'";
const allowList = origins.length ? `(self ${origins.map((o) => `"${o}"`).join(" ")})` : "(self)";

// Code and the ONNX Runtime are self-hosted (/vendor). Only the model weights come from Hugging Face.
const HF = "https://huggingface.co https://*.huggingface.co https://*.hf.co";
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${HF}`,
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  `frame-ancestors ${frameAncestors}`,
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: `microphone=${allowList}, screen-wake-lock=${allowList}, camera=(), geolocation=(), payment=()` },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // cross-origin isolation lets the speech model run on several CPU threads
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
      {
        source: "/vendor/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
