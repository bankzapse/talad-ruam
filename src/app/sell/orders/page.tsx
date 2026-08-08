import Link from "next/link";
import { signInUrl } from "@/lib/url";
import { redirect } from "next/navigation";
import { getCurrentSeller } from "@/lib/auth";
import { getSellerOrders } from "@/lib/data";
import { formatPrice, timeAgo } from "@/lib/format";
import { ORDER_STATUS, DELIVERY_METHODS, needsShipping, needsPrepay } from "@/lib/types";
import type { Unit } from "@/lib/types";
import { CARRIERS, trackingUrl, carrierName } from "@/lib/carriers";
import {
  confirmOrderAction,
  shipOrderAction,
  completeOrderAction,
  cancelOrderAction,
} from "@/app/actions";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

export default async function SellerOrders({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; filter?: string }>;
}) {
  const seller = await getCurrentSeller();
  if (!seller) redirect(signInUrl({ next: "/sell/orders" }));
  const sp = await searchParams;

  const all = await getSellerOrders(seller!.id);
  const filter = sp.filter ?? "open";
  // "ที่ต้องจัดการ" = ยังไม่จบ (รอยืนยัน/ยืนยันแล้ว/ส่งแล้ว)
  const orders =
    filter === "all"
      ? all
      : all.filter((o) => !["completed", "cancelled"].includes(o.status));
  const pendingCount = all.filter((o) => o.status === "pending").length;

  // มีออร์เดอร์ที่ผู้ซื้อต้องโอนเงินให้ แต่ร้านยังไม่ได้กรอกบัญชี
  // = ผู้ซื้อกดยืนยันแล้วไม่รู้จะโอนไปไหน ออร์เดอร์ค้างจนกว่าจะทักถามกันเอง
  const needsBank =
    !seller!.bankAccountNo &&
    all.some((o) => needsPrepay(o.deliveryMethod) && !["completed", "cancelled"].includes(o.status));

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/sell" className="mb-4 inline-block text-sm text-slate-400 hover:text-slate-600">
        ← กลับร้านของฉัน
      </Link>

      {needsBank && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>
            ⚠️ มีคำสั่งซื้อแบบ<b>โอนก่อน</b> แต่ร้านยังไม่ได้กรอกบัญชีรับเงิน —
            ผู้ซื้อจะไม่เห็นเลขบัญชีและโอนให้ไม่ได้
          </span>
          <Link href="/sell/profile" className="btn-primary px-3 py-1.5 text-xs">
            กรอกบัญชี
          </Link>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">
          รายการสั่งซื้อ
          {pendingCount > 0 && (
            <span className="ml-2 chip border-amber-200 bg-amber-50 text-amber-600">
              รอยืนยัน {pendingCount}
            </span>
          )}
        </h1>
        <div className="flex gap-1 text-sm">
          <Link
            href="/sell/orders?filter=open"
            className={`rounded-lg px-3 py-1.5 ${
              filter !== "all" ? "bg-brand-light font-medium text-brand-dark" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            ที่ต้องจัดการ
          </Link>
          <Link
            href="/sell/orders?filter=all"
            className={`rounded-lg px-3 py-1.5 ${
              filter === "all" ? "bg-brand-light font-medium text-brand-dark" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            ทั้งหมด ({all.length})
          </Link>
        </div>
      </div>

      {sp.error === "tracking" && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
          กรุณากรอกเลขพัสดุก่อนกดจัดส่ง (วิธีรับของแบบส่งพัสดุต้องมีเลขติดตาม)
        </div>
      )}
      {sp.error === "soldout" && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          ยืนยันไม่ได้ — สินค้าหมดสต็อกแล้ว (มีผู้ซื้อรายอื่นตัดของไปก่อน) กรุณายกเลิกรายการนี้
        </div>
      )}
      {sp.error === "state" && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
          ทำรายการไม่ได้ในสถานะนี้ — ลองรีเฟรชหน้า (ต้องกด &ldquo;ยืนยันรายการ&rdquo; ก่อนจึงจะแจ้งจัดส่งได้)
        </div>
      )}

      {orders.length === 0 ? (
        <div className="card p-10 text-center text-slate-400">
          {filter === "all" ? "ยังไม่มีรายการสั่งซื้อ" : "✓ ไม่มีรายการค้างจัดการ"}
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const st = ORDER_STATUS[o.status];
            const dm = DELIVERY_METHODS.find((d) => d.value === o.deliveryMethod);
            const shipping = needsShipping(o.deliveryMethod);
            const confirm = confirmOrderAction.bind(null, o.id);
            const ship = shipOrderAction.bind(null, o.id);
            const complete = completeOrderAction.bind(null, o.id);
            const cancel = cancelOrderAction.bind(null, o.id);
            const done = o.status === "completed" || o.status === "cancelled";

            return (
              <div key={o.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{o.listingTitle}</div>
                    <div className="mt-0.5 text-sm text-slate-600">
                      {formatPrice(o.price, (o.unit ?? "ชิ้น") as Unit)} × {o.qty} ·{" "}
                      <span className="text-slate-400">{dm?.short}</span>
                    </div>
                  </div>
                  <span className={`chip shrink-0 ${st.cls}`}>{st.text}</span>
                </div>

                {/* ข้อมูลผู้ซื้อ */}
                <div className="mt-3 space-y-0.5 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                  <div>
                    👤 {o.buyerName} · 📞{" "}
                    <a href={`tel:${o.buyerPhone}`} className="text-brand-dark underline">
                      {o.buyerPhone}
                    </a>
                  </div>
                  {o.address ? (
                    <div>📍 {o.address}</div>
                  ) : (
                    <div className="text-slate-400">🤝 นัดรับเอง — ไม่มีที่อยู่จัดส่ง</div>
                  )}
                  {o.note && <div className="text-slate-500">💬 {o.note}</div>}
                  <div className="text-xs text-slate-400">สั่งเมื่อ {timeAgo(o.createdAt)}</div>
                </div>

                {o.trackingNo && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-2 text-sm text-blue-700">
                    <span>
                      📦 {o.carrier ? `${carrierName(o.carrier)} · ` : ""}
                      <b>{o.trackingNo}</b>
                    </span>
                    {trackingUrl(o.carrier, o.trackingNo) && (
                      <a
                        href={trackingUrl(o.carrier, o.trackingNo)!}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-auto rounded-md bg-blue-600 px-2 py-0.5 text-xs text-white hover:bg-blue-700"
                      >
                        ติดตามพัสดุ →
                      </a>
                    )}
                  </div>
                )}
                {o.status === "cancelled" && o.cancelReason && (
                  <div className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-600">
                    ยกเลิก: {o.cancelReason}
                  </div>
                )}

                {/* ปุ่มจัดการ */}
                {!done && (
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                    {o.status === "pending" && (
                      <div className="flex flex-wrap gap-2">
                        <form action={confirm}>
                          <SubmitButton
                            className="btn-primary px-4 py-1.5 text-sm"
                            pendingText="กำลังยืนยัน…"
                          >
                            ✓ ยืนยันรายการ
                          </SubmitButton>
                        </form>
                        <form action={cancel} className="flex flex-1 gap-1">
                          <input
                            name="reason"
                            placeholder="เหตุผลที่ยกเลิก (ถ้ามี)"
                            className="input flex-1 py-1 text-sm"
                          />
                          <SubmitButton className="btn-outline px-3 py-1.5 text-sm">
                            ยกเลิก
                          </SubmitButton>
                        </form>
                      </div>
                    )}

                    {/* จัดส่งได้หลัง "ยืนยัน" แล้วเท่านั้น (ยืนยัน = ตัดสต็อก) — ตอน pending
                        แสดงแค่ปุ่มยืนยัน/ยกเลิก ไม่โชว์ฟอร์มจัดส่งให้กดแล้วเด้งเงียบ */}
                    {o.status === "confirmed" && (
                      <form action={ship} className="flex flex-wrap items-end gap-2">
                        {shipping ? (
                          <>
                            <div className="w-36">
                              <label className="label">ขนส่ง</label>
                              <select name="carrier" className="input py-1 text-sm" defaultValue="">
                                <option value="">เลือกขนส่ง</option>
                                {CARRIERS.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="min-w-[9rem] flex-1">
                              <label className="label">เลขพัสดุ *</label>
                              <input
                                name="trackingNo"
                                required
                                className="input py-1 text-sm"
                                placeholder="TH123456789"
                              />
                            </div>
                            <SubmitButton
                              className="btn-primary px-4 py-1.5 text-sm"
                              pendingText="กำลังบันทึก…"
                            >
                              📦 แจ้งจัดส่ง
                            </SubmitButton>
                          </>
                        ) : (
                          <SubmitButton
                            className="btn-outline px-4 py-1.5 text-sm"
                            pendingText="กำลังแจ้ง…"
                          >
                            🤝 แจ้งว่าเตรียมของพร้อมให้มารับแล้ว
                          </SubmitButton>
                        )}
                      </form>
                    )}

                    {o.status === "shipped" && (
                      <div className="flex flex-wrap gap-2">
                        <form action={complete}>
                          <SubmitButton
                            className="btn-primary px-4 py-1.5 text-sm"
                            pendingText="กำลังปิดรายการ…"
                          >
                            ✓ ปิดรายการ (ลูกค้าได้รับแล้ว)
                          </SubmitButton>
                        </form>
                        <form action={cancel} className="flex flex-1 gap-1">
                          <input
                            name="reason"
                            placeholder="เหตุผลที่ยกเลิก"
                            className="input flex-1 py-1 text-sm"
                          />
                          <SubmitButton className="btn-outline px-3 py-1.5 text-sm">
                            ยกเลิก
                          </SubmitButton>
                        </form>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-4 text-xs text-slate-400">
        * ทุกครั้งที่ยืนยัน / แจ้งจัดส่ง / ยกเลิก ระบบจะแจ้งผู้ซื้อทาง LINE อัตโนมัติ
        <br />* ที่อยู่และเบอร์ผู้ซื้อเป็นข้อมูลส่วนบุคคล — ใช้เพื่อจัดส่งเท่านั้น ห้ามเผยแพร่ต่อ
      </p>
    </div>
  );
}
