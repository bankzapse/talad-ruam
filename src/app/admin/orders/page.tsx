import AdminNav from "@/components/AdminNav";
import { getAllOrders, getSellers } from "@/lib/data";
import { adminCancelOrderAction } from "@/app/actions";
import { ORDER_STATUS, DELIVERY_METHODS } from "@/lib/types";
import type { Unit } from "@/lib/types";
import { formatPrice, timeAgo } from "@/lib/format";
import { carrierName, trackingUrl } from "@/lib/carriers";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

export default async function AdminOrders({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const sp = await searchParams;
  const [all, sellers] = await Promise.all([getAllOrders(300), getSellers()]);
  const shopName = new Map(sellers.map((s) => [s.id, s.shopName ?? s.displayName]));

  const filter = sp.filter ?? "open";
  const orders =
    filter === "all" ? all : all.filter((o) => !["completed", "cancelled"].includes(o.status));

  const openCount = all.filter((o) => !["completed", "cancelled"].includes(o.status)).length;

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">คำสั่งซื้อทั้งหมด</h1>
      <AdminNav active="orders" />

      <div className="mb-3 flex gap-1 text-sm">
        <a
          href="/admin/orders?filter=open"
          className={`rounded-lg px-3 py-1.5 ${filter !== "all" ? "bg-brand-light font-medium text-brand-dark" : "text-slate-500 hover:bg-slate-100"}`}
        >
          กำลังดำเนินการ ({openCount})
        </a>
        <a
          href="/admin/orders?filter=all"
          className={`rounded-lg px-3 py-1.5 ${filter === "all" ? "bg-brand-light font-medium text-brand-dark" : "text-slate-500 hover:bg-slate-100"}`}
        >
          ทั้งหมด ({all.length})
        </a>
      </div>

      {orders.length === 0 ? (
        <div className="card p-10 text-center text-slate-400">ไม่มีคำสั่งซื้อ</div>
      ) : (
        <div className="space-y-2">
          {orders.map((o) => {
            const st = ORDER_STATUS[o.status];
            const dm = DELIVERY_METHODS.find((d) => d.value === o.deliveryMethod);
            const done = o.status === "completed" || o.status === "cancelled";
            const cancel = adminCancelOrderAction.bind(null, o.id);
            const track = trackingUrl(o.carrier, o.trackingNo);
            return (
              <div key={o.id} className="card p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-ink">{o.listingTitle}</div>
                    <div className="text-xs text-slate-500">
                      🏪 {shopName.get(o.sellerId) ?? "—"} · {formatPrice(o.price, (o.unit ?? "ชิ้น") as Unit)} × {o.qty} · {dm?.short}
                    </div>
                    <div className="text-xs text-slate-400">
                      👤 {o.buyerName} · 📞 {o.buyerPhone} · {timeAgo(o.createdAt)}
                    </div>
                    {o.trackingNo && (
                      <div className="text-xs text-blue-600">
                        📦 {carrierName(o.carrier)} {o.trackingNo}
                        {track && (
                          <a href={track} target="_blank" rel="noreferrer" className="ml-1 underline">
                            ติดตาม
                          </a>
                        )}
                      </div>
                    )}
                    {o.cancelReason && <div className="text-xs text-red-500">ยกเลิก: {o.cancelReason}</div>}
                  </div>
                  <span className={`chip shrink-0 ${st.cls}`}>{st.text}</span>
                </div>

                {/* ปลดออร์เดอร์ค้าง — ยกเลิกได้ทุกสถานะ (เช่น shipped ที่ค้าง / ร้านถูกระงับ) */}
                {!done && (
                  <form action={cancel} className="mt-2 flex gap-1 border-t border-slate-100 pt-2">
                    <input name="reason" placeholder="เหตุผลที่ยกเลิก (แจ้งทั้ง 2 ฝ่าย)" className="input flex-1 py-1 text-xs" />
                    <SubmitButton className="btn-outline px-3 py-1 text-xs" pendingText="…">
                      ยกเลิกออร์เดอร์
                    </SubmitButton>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
