import type { NextConfig } from "next";

// Content-Security-Policy — กัน XSS/inject โดยไม่ทำให้ฟีเจอร์ที่ใช้จริงพัง:
// - script/style ต้องมี 'unsafe-inline' เพราะ Next inject inline hydration + Tailwind inline style
//   (ยังไม่ใช้ nonce เพราะจะพังกับ static generation — ถ้าจะรัดกุมกว่านี้ต้องทำ nonce ผ่าน middleware)
// - img data:/blob: → PromptPay QR (data URL) + preview รูปที่อัปโหลด · https: → Supabase Storage/รูปสินค้า
// - connect https: → เรียก Supabase Storage จาก client (อัปสลิป/รูป)
// - frame-ancestors 'self' → คู่กับ X-Frame-Options (กัน clickjacking)
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline'",
  "connect-src 'self' https:",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false, // ซ่อน x-powered-by: Next.js
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
