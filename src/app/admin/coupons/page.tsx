import AdminNav from "@/components/AdminNav";
import { listCoupons } from "@/lib/data";
import { createCouponAction, toggleCouponAction, deleteCouponAction } from "@/app/actions";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

const ERR: Record<string, string> = {
  code: "รหัสต้องเป็น A-Z / 0-9 ยาว 3–20 ตัว",
  percent: "เปอร์เซ็นต์ต้องอยู่ระหว่าง 1–100",
  dup: "มีคูปองรหัสนี้อยู่แล้ว",
  db: "บันทึกไม่สำเร็จ — รัน migration 015 หรือยัง?",
};

export default async function AdminCoupons({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const coupons = await listCoupons();

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">คูปองส่วนลดค่าสมาชิก</h1>
      <AdminNav active="coupons" />

      {sp.saved === "1" && (
        <div className="mb-3 rounded-lg border border-brand/30 bg-brand-light p-3 text-sm text-brand-dark">
          ✓ สร้างคูปองแล้ว
        </div>
      )}
      {sp.error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
          {ERR[sp.error] ?? "เกิดข้อผิดพลาด"}
        </div>
      )}

      {/* ---- สร้างคูปอง ---- */}
      <form action={createCouponAction} className="card max-w-lg space-y-3 p-5">
        <p className="text-xs text-slate-400">
          คูปองนี้ใช้ลดค่าสมาชิกที่ร้านจ่ายให้บริษัท (กรอกรหัสตอนต่ออายุ) — ไม่เกี่ยวกับราคาสินค้า
        </p>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="label">รหัสคูปอง</label>
            <input name="code" required className="input uppercase" placeholder="เช่น NEWYEAR" />
          </div>
          <div className="w-28">
            <label className="label">ลด (%)</label>
            <input name="percent" type="number" min="1" max="100" required className="input" placeholder="50" />
          </div>
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="label">ใช้ได้กี่ครั้ง (เว้นว่าง = ไม่จำกัด)</label>
            <input name="maxUses" type="number" min="1" className="input" placeholder="ไม่จำกัด" />
          </div>
          <div className="flex-1">
            <label className="label">หมดอายุ (เว้นว่าง = ไม่หมด)</label>
            <input name="expiresAt" type="date" className="input" />
          </div>
        </div>
        <SubmitButton className="btn-primary" pendingText="กำลังสร้าง…">
          สร้างคูปอง
        </SubmitButton>
      </form>

      {/* ---- รายการคูปอง ---- */}
      <h2 className="mt-6 mb-2 text-sm font-medium text-slate-500">คูปองทั้งหมด ({coupons.length})</h2>
      <div className="card divide-y divide-slate-100">
        {coupons.length === 0 && (
          <div className="p-4 text-center text-sm text-slate-400">ยังไม่มีคูปอง</div>
        )}
        {coupons.map((c) => {
          const toggle = toggleCouponAction.bind(null, c.code, !c.active);
          const del = deleteCouponAction.bind(null, c.code);
          const expired = c.expiresAt && new Date(c.expiresAt).getTime() < Date.now();
          const full = c.maxUses !== null && c.usedCount >= c.maxUses;
          return (
            <div key={c.code} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <div className="min-w-0">
                <span className="font-mono font-bold text-ink">{c.code}</span>
                <span className="ml-2 text-brand-dark">ลด {c.percent}%</span>
                <div className="text-xs text-slate-400">
                  ใช้ไป {c.usedCount}
                  {c.maxUses !== null ? `/${c.maxUses}` : ""} ครั้ง
                  {c.expiresAt && ` · หมดอายุ ${c.expiresAt.slice(0, 10)}`}
                  {(expired || full) && <span className="ml-1 text-red-500">· ใช้ไม่ได้แล้ว</span>}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`chip ${
                    c.active && !expired && !full
                      ? "border-brand/30 bg-brand-light text-brand-dark"
                      : "border-slate-200 bg-slate-50 text-slate-400"
                  }`}
                >
                  {c.active ? "เปิดใช้" : "ปิด"}
                </span>
                <form action={toggle}>
                  <SubmitButton className="btn-outline px-2.5 py-1 text-xs">
                    {c.active ? "ปิด" : "เปิด"}
                  </SubmitButton>
                </form>
                {c.usedCount === 0 && (
                  <form action={del}>
                    <SubmitButton className="px-2 py-1 text-xs text-red-500 hover:text-red-700">
                      ลบ
                    </SubmitButton>
                  </form>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
