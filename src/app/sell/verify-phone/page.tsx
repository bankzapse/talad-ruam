import { signInUrl } from "@/lib/url";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentSeller } from "@/lib/auth";
import { verifyPhoneAction, sendOtpAction } from "@/app/actions";
import { isOtpConfigured } from "@/lib/otp";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

const ERR: Record<string, string> = {
  invalid: "เบอร์ไม่ถูกต้อง (ต้องเป็นมือถือ 10 หลัก)",
  taken: "เบอร์นี้ถูกใช้ยืนยันกับอีกบัญชีแล้ว (1 เบอร์ = 1 บัญชี)",
  code: "รหัส OTP ไม่ถูกต้อง หรือหมดอายุ — ขอรหัสใหม่",
  db: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง",
  too_soon: "เพิ่งส่งรหัสไป — รอสักครู่แล้วลองใหม่",
  rate_limited: "ขอรหัสบ่อยเกินไป ลองใหม่ในอีก 1 ชั่วโมง",
  send_failed: "ส่ง SMS ไม่สำเร็จ ลองใหม่อีกครั้ง หรือติดต่อทีมงาน",
  not_configured: "ระบบ OTP ยังไม่พร้อม ติดต่อทีมงาน",
  seller_limit: "ขอรหัสครบโควตาวันนี้แล้ว (กันการส่งถี่เกินไป) ลองใหม่พรุ่งนี้",
};

export default async function VerifyPhone({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; need?: string; sent?: string; phone?: string; dev?: string }>;
}) {
  const seller = await getCurrentSeller();
  if (!seller) redirect(signInUrl({ next: "/sell/verify-phone" }));
  const sp = await searchParams;
  const otpOn = isOtpConfigured();
  const sent = sp.sent === "1"; // ส่งรหัสแล้ว → แสดงช่องกรอกรหัส
  const phone = sp.phone ?? seller.phone ?? "";

  return (
    <div className="mx-auto max-w-md">
      <Link href="/sell" className="text-sm text-slate-400 hover:text-slate-600">← กลับร้านของฉัน</Link>
      <div className="mt-4 card p-6">
        <div className="text-center">
          <div className="text-4xl">📱</div>
          <h1 className="mt-2 text-lg font-bold">ยืนยันเบอร์โทร</h1>
          <p className="mt-1 text-sm text-slate-500">
            รับป้าย &ldquo;✓ ยืนยันเบอร์แล้ว&rdquo; เพิ่มความน่าเชื่อถือให้ร้านคุณ · 1 เบอร์ = 1 บัญชี
          </p>
        </div>

        {sp.need === "trial" && !sp.error && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
            ยืนยันเบอร์ก่อนเริ่มทดลองฟรี — กันเปิดหลายบัญชีรับสิทธิ์ทดลองซ้ำ (1 เบอร์ = 1 สิทธิ์)
          </div>
        )}
        {sp.error && (
          <div className="mt-4 rounded-lg bg-red-50 p-2 text-center text-xs text-red-600">
            {ERR[sp.error] ?? "เกิดข้อผิดพลาด"}
          </div>
        )}

        {sp.dev && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-center text-sm text-amber-700">
            🔧 โหมดทดสอบ (ยังไม่เชื่อม SMS) — รหัสของคุณคือ <b className="font-mono text-base">{sp.dev}</b>
          </div>
        )}

        {sent && !sp.dev && (
          <div className="mt-4 rounded-lg border border-brand/30 bg-brand-light p-3 text-center text-sm text-brand-dark">
            ✓ ส่งรหัสไปที่ <b>{phone}</b> แล้ว — กรอกรหัส 6 หลักด้านล่าง
          </div>
        )}

        {/* ขั้นที่ 1: ขอรหัส (ถ้ายังไม่ส่ง) — ขั้นที่ 2: กรอกรหัส (ถ้าส่งแล้ว) */}
        {!sent ? (
          <form action={sendOtpAction} className="mt-5 space-y-3">
            <div>
              <label className="label">เบอร์มือถือ</label>
              <input
                name="phone"
                type="tel"
                required
                defaultValue={phone}
                className="input"
                placeholder="08xxxxxxxx"
              />
            </div>
            <SubmitButton className="btn-primary w-full py-2.5" pendingText="กำลังส่งรหัส…">
              {otpOn ? "ส่งรหัส OTP" : "ขอรหัส (โหมดทดสอบ)"}
            </SubmitButton>
          </form>
        ) : (
          <form action={verifyPhoneAction} className="mt-5 space-y-3">
            <input type="hidden" name="phone" value={phone} />
            <div>
              <label className="label">รหัส OTP</label>
              <input
                name="code"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                required
                className="input text-center text-lg tracking-[0.4em]"
                placeholder="______"
              />
            </div>
            <SubmitButton className="btn-primary w-full py-2.5" pendingText="กำลังยืนยัน…">
              ยืนยันเบอร์
            </SubmitButton>
            <div className="flex justify-between text-xs">
              <a href={`/sell/verify-phone?phone=${phone}`} className="text-slate-400 hover:text-slate-600">
                ← เปลี่ยนเบอร์
              </a>
              {/* ปุ่มเดียวกันในฟอร์มนี้ แต่ยิงไป sendOtpAction แทน (ใช้ phone ที่ซ่อนไว้) */}
              <button formAction={sendOtpAction} className="text-brand-dark underline">
                ส่งรหัสใหม่
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
