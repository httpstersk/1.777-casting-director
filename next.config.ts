import type { NextConfig } from "next"

const isDev = process.env.NODE_ENV !== "production"

/** Next injects inline bootstrap scripts, and dev tooling needs `eval`, so script-src cannot be strict. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.fal.media https://*.fal.ai",
  "media-src 'self' data: blob: https://*.fal.media https://*.fal.ai",
  `connect-src 'self' blob:${isDev ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

/** Security headers applied to every response, hardening this local tool against framing and MIME sniffing. */
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  {
    key: "Permissions-Policy",
    value: "camera=(), geolocation=(), microphone=()",
  },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
] as const

const nextConfig: NextConfig = {
  async headers() {
    return [{ headers: [...SECURITY_HEADERS], source: "/:path*" }]
  },
  reactCompiler: true,
  serverExternalPackages: ["ffmpeg-static"],
}

export default nextConfig
