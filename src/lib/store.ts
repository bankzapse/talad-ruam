import type {
  Listing,
  Seller,
  MembershipPackage,
  Payment,
  Report,
  AdminLog,
  Order,
} from "./types";
import { CATEGORIES, AREAS, SELLERS, LISTINGS } from "./demo-data";
import { DEFAULT_PACKAGES } from "./packages";

// -----------------------------------------------------------------------------
// In-memory store สำหรับ MVP demo
// เมื่อเชื่อม Supabase จริง ให้แทนที่ฟังก์ชันในไฟล์นี้ด้วย query ผ่าน @/lib/supabase
// (โครง type เหมือนกัน จึงสลับได้โดยไม่แตะ UI)  ดู supabase/schema.sql
// หมายเหตุ: บน serverless การเขียนจะไม่คงอยู่ข้าม request — ใช้สำหรับ demo เท่านั้น
// -----------------------------------------------------------------------------

interface DB {
  categories: typeof CATEGORIES;
  areas: typeof AREAS;
  sellers: Seller[];
  listings: Listing[];
  packages: MembershipPackage[];
  payments: Payment[];
  reports: Report[];
  adminLogs: AdminLog[];
  orders: Order[];
  // รายการโปรด + คูปอง (migration 015 — demo path)
  favorites?: { buyerKey: string; listingId: string }[];
  coupons?: {
    code: string;
    percent: number;
    maxUses: number | null;
    usedCount: number;
    active: boolean;
    expiresAt: string | null;
  }[];
  // OTP rate-limit + trial-phone (migration 016/017 — demo path)
  otpSendLog?: { sellerId: string; at: number }[];
  trialPhones?: Set<string>;
  otp?: {
    phone: string;
    codeHash: string;
    expiresAt: string;
    attempts: number;
    lastSentAt: string;
    sendCount: number;
    windowStart: string;
  }[];
  // analytics + rate-limit
  contactEvents: { listingId: string; key: string; at: number }[];
  counters: { listingsCreated: number; contactClicked: number; trialStarted: number; paymentSuccess: number };
  settings: Record<string, Record<string, unknown>>;
}

declare global {
  // eslint-disable-next-line no-var
  var __TALAD_DB__: DB | undefined;
}

function seed(): DB {
  return {
    categories: structuredClone(CATEGORIES),
    areas: structuredClone(AREAS),
    sellers: structuredClone(SELLERS),
    listings: structuredClone(LISTINGS),
    packages: structuredClone(DEFAULT_PACKAGES),
    payments: [],
    reports: [],
    adminLogs: [],
    orders: [],
    contactEvents: [],
    counters: {
      listingsCreated: LISTINGS.length,
      contactClicked: 128,
      trialStarted: SELLERS.length,
      paymentSuccess: 2,
    },
    settings: {},
  };
}

const realDb: DB = globalThis.__TALAD_DB__ ?? (globalThis.__TALAD_DB__ = seed());

// -----------------------------------------------------------------------------
// กันข้อมูล demo หลุดขึ้น production เงียบ ๆ
//
// data.ts จะแตะ `db` ก็ต่อเมื่อ isSupabaseReady() เป็น false เท่านั้น
// บน production ถ้ามันเป็น false = env Supabase หาย/พิมพ์ผิด → เราต้องพังดัง ๆ
// ไม่ใช่เสิร์ฟร้านปลอมแล้วเขียนลง memory ที่หายทุก request
//
// Proxy ดักทุกการเข้าถึง property บน production แล้วโยน error ทันที
// (dev ปล่อยผ่าน เพื่อให้โหมด demo ยังใช้ทดสอบได้)
export const db: DB =
  process.env.NODE_ENV === "production"
    ? new Proxy(realDb, {
        get() {
          throw new Error(
            "Supabase ไม่ได้ตั้งค่าใน production — ปฏิเสธการใช้ข้อมูล demo " +
              "(ตรวจ NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY บน Vercel)"
          );
        },
        set() {
          throw new Error("Supabase ไม่ได้ตั้งค่าใน production — เขียนข้อมูล demo ไม่ได้");
        },
      })
    : realDb;
