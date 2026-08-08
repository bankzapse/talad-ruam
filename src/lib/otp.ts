import { createHmac, timingSafeEqual, randomInt } from "node:crypto";
import { getOtpRow, saveOtpRow, bumpOtpAttempt, clearOtp, purgeExpiredOtp, type OtpRow } from "./data";

// -----------------------------------------------------------------------------
// OTP ยืนยันเบอร์ผ่าน SMS
//
// การตั้งค่า (env):
//   OTP_API_KEY   token ของ provider (มีค่านี้ครบ = โหมด "จริง")
//   OTP_SENDER    ชื่อผู้ส่ง เช่น MindFull
//   OTP_ENDPOINT  URL API ส่ง SMS ของ provider (SMSOK ฯลฯ)
//   OTP_AUTH      "bearer" (ค่าเริ่มต้น) | "apikey"  วิธีแนบ token
//   OTP_FIELD_TO / OTP_FIELD_MSG / OTP_FIELD_FROM  ชื่อ field ใน body (ปรับตาม provider)
//
// ความปลอดภัย:
//   • เก็บเฉพาะ "แฮช" ของรหัส (HMAC) ไม่เก็บรหัสจริง
//   • รหัสหมดอายุ 5 นาที · กรอกผิดเกิน 5 ครั้ง = ล็อก ต้องขอใหม่
//   • ขอรหัสถี่กว่า 60 วิ = ปฏิเสธ · เกิน 5 ครั้ง/ชม. = ปฏิเสธ
//   • ไม่ได้ตั้งค่า + เป็น production = fail-closed (ไม่ปล่อยผ่าน) กันป้ายยืนยันปลอม
// -----------------------------------------------------------------------------

const CODE_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

export function isOtpConfigured(): boolean {
  // endpoint มีค่าเริ่มต้นต่อ provider แล้ว → ต้องการแค่ key + sender
  return Boolean(process.env.OTP_API_KEY && process.env.OTP_SENDER);
}

export function normalizePhone(raw: string): string {
  return raw.replace(/[^0-9]/g, "");
}

export function isValidThaiMobile(phone: string): boolean {
  const n = normalizePhone(phone);
  return /^0[689]\d{8}$/.test(n); // 08x/09x/06x, 10 หลัก
}

function secret(): string {
  return process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "otp-dev";
}
function hashCode(phone: string, code: string): string {
  return createHmac("sha256", secret()).update(`${phone}.${code}`).digest("hex");
}

// แฮชเบอร์ (ไม่เก็บเบอร์จริง) — ใช้กันฟาร์มทดลองข้ามการลบบัญชี (PDPA-friendly)
export function hashPhone(phone: string): string {
  return createHmac("sha256", secret()).update(`trial.${normalizePhone(phone)}`).digest("hex");
}

// เบอร์ 0xx → 66xx (บาง provider ต้องการรูปสากล) — SMSOK ใช้ 0 นำหน้า
function providerPhone(phone: string): string {
  const n = normalizePhone(phone);
  if (process.env.OTP_PHONE_LOCAL === "1") return n;
  return n.startsWith("0") ? `66${n.slice(1)}` : n;
}

// ---- SMSOK (api.smsok.co) ----
// POST /s · Authorization: Basic base64(key + ":") · destinations เป็น array · เบอร์ 0 นำหน้า
async function sendSmsok(phone: string, message: string): Promise<boolean> {
  const endpoint = process.env.OTP_ENDPOINT || "https://api.smsok.co/s";
  const key = process.env.OTP_API_KEY!;
  const sender = process.env.OTP_SENDER!;
  const basic = Buffer.from(`${key}:`).toString("base64");

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        authorization: `Basic ${basic}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        text: message,
        destinations: [{ destination: normalizePhone(phone) }], // SMSOK ใช้ 0 นำหน้า
      }),
    });
    if (!res.ok) {
      console.warn(`[otp] smsok ส่งไม่สำเร็จ HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[otp] smsok error:", e instanceof Error ? e.message : e);
    return false;
  }
}

// ---- generic (เผื่อ provider อื่น) — ปรับ field/auth ผ่าน env ----
async function sendGeneric(phone: string, message: string): Promise<boolean> {
  const endpoint = process.env.OTP_ENDPOINT;
  if (!endpoint) return false;
  const key = process.env.OTP_API_KEY!;
  const sender = process.env.OTP_SENDER!;
  const auth = (process.env.OTP_AUTH || "bearer").toLowerCase();
  const fTo = process.env.OTP_FIELD_TO || "to";
  const fMsg = process.env.OTP_FIELD_MSG || "message";
  const fFrom = process.env.OTP_FIELD_FROM || "sender";

  const headers: Record<string, string> = { "content-type": "application/json" };
  const body: Record<string, string> = { [fTo]: providerPhone(phone), [fMsg]: message, [fFrom]: sender };
  if (auth === "apikey") body.api_key = key;
  else if (auth === "basic") headers.authorization = `Basic ${Buffer.from(`${key}:`).toString("base64")}`;
  else headers.authorization = `Bearer ${key}`;

  try {
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body) });
    if (!res.ok) {
      console.warn(`[otp] ส่งไม่สำเร็จ HTTP ${res.status}`);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[otp] error:", e instanceof Error ? e.message : e);
    return false;
  }
}

// เลือก provider — ค่าเริ่มต้น smsok (ตั้ง OTP_PROVIDER=generic เพื่อใช้เจ้าอื่น)
async function sendSms(phone: string, message: string): Promise<boolean> {
  const provider = (process.env.OTP_PROVIDER || "smsok").toLowerCase();
  return provider === "generic" ? sendGeneric(phone, message) : sendSmsok(phone, message);
}

export type SendResult =
  | { ok: true; devMode: boolean; devCode?: string }
  | { ok: false; reason: "too_soon" | "rate_limited" | "send_failed" | "not_configured" };

// ขอรหัส OTP — สร้าง+เก็บแฮช แล้วส่ง SMS
export async function sendOtp(phone: string): Promise<SendResult> {
  const now = Date.now();
  void purgeExpiredOtp(); // เก็บกวาด OTP หมดอายุเป็นครั้งคราว (ไม่บล็อกการส่ง)
  const existing = await getOtpRow(phone);

  // กันกดส่งรัว
  if (existing && now - new Date(existing.lastSentAt).getTime() < RESEND_COOLDOWN_MS) {
    return { ok: false, reason: "too_soon" };
  }
  // จำกัดจำนวนครั้งต่อชั่วโมง
  let sendCount = 1;
  let windowStart = new Date(now).toISOString();
  if (existing && now - new Date(existing.windowStart).getTime() < 60 * 60 * 1000) {
    if (existing.sendCount >= MAX_SENDS_PER_HOUR) return { ok: false, reason: "rate_limited" };
    sendCount = existing.sendCount + 1;
    windowStart = existing.windowStart;
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const row: OtpRow = {
    phone,
    codeHash: hashCode(phone, code),
    expiresAt: new Date(now + CODE_TTL_MS).toISOString(),
    attempts: 0,
    lastSentAt: new Date(now).toISOString(),
    sendCount,
    windowStart,
  };
  await saveOtpRow(row);

  // โหมด dev (ยังไม่ตั้งค่า provider) — ไม่ส่งจริง คืนรหัสให้โชว์บนจอเพื่อทดสอบ
  if (!isOtpConfigured()) {
    if (process.env.NODE_ENV === "production") return { ok: false, reason: "not_configured" };
    return { ok: true, devMode: true, devCode: code };
  }

  const sent = await sendSms(phone, `รหัสยืนยันตลาดออนไลน์: ${code} (ใช้ได้ 5 นาที)`);
  if (!sent) return { ok: false, reason: "send_failed" };
  return { ok: true, devMode: false };
}

// ตรวจรหัส — คืน true เมื่อถูกต้องและยังไม่หมดอายุ
export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  // ไม่ได้ตั้งค่า provider: dev ปล่อยผ่าน (ทดสอบ local), production = fail-closed
  if (!isOtpConfigured()) return process.env.NODE_ENV !== "production";

  const row = await getOtpRow(phone);
  if (!row) return false;
  if (Date.now() > new Date(row.expiresAt).getTime()) return false;
  if (row.attempts >= MAX_ATTEMPTS) return false;

  const expected = hashCode(phone, normalizePhone(code));
  const got = row.codeHash;
  const match =
    got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));

  if (!match) {
    await bumpOtpAttempt(phone);
    return false;
  }
  await clearOtp(phone); // ใช้แล้วทิ้ง กันใช้ซ้ำ
  return true;
}
