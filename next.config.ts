import type { NextConfig } from "next"

/** Security headers applied to every response, hardening this local tool against framing and MIME sniffing. */
const SECURITY_HEADERS = [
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
