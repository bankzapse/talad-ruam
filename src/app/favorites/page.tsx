import Link from "next/link";
import { redirect } from "next/navigation";
import { getBuyerKey } from "@/lib/auth";
import { getFavoriteListings, getCategories, getSellers, isSellerActive } from "@/lib/data";
import { signInUrl } from "@/lib/url";
import ListingCard from "@/components/ListingCard";

export const dynamic = "force-dynamic";

export default async function FavoritesPage() {
  const buyerKey = await getBuyerKey();
  if (!buyerKey) redirect(signInUrl({ buyer: true, next: "/favorites" }));

  const [all, cats, sellers] = await Promise.all([
    getFavoriteListings(buyerKey!),
    getCategories(),
    getSellers(),
  ]);
  const catMap = new Map(cats.map((c) => [c.id, c]));
  const sellerMap = new Map(sellers.map((s) => [s.id, s]));

  // แสดงเฉพาะที่ยังเปิดขาย + ร้านยังใช้งานได้ (ที่ปิด/ลบไปแล้วไม่ต้องโชว์)
  const items = all.filter((l) => {
    const s = sellerMap.get(l.sellerId);
    return l.status === "active" && s && isSellerActive(s);
  });

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold">รายการโปรด</h1>
      <p className="mb-4 text-sm text-slate-500">สินค้าที่คุณกดหัวใจไว้</p>

      {items.length === 0 ? (
        <div className="card grid place-items-center gap-2 p-14 text-center">
          <div className="text-4xl">🤍</div>
          <p className="font-medium text-slate-600">ยังไม่มีรายการโปรด</p>
          <p className="text-sm text-slate-400">
            กดรูปหัวใจบนสินค้าที่ถูกใจ เก็บไว้ดูทีหลังได้
          </p>
          <Link href="/" className="btn-primary mt-2 px-4 py-2 text-sm">
            เลือกซื้อสินค้า
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {items.map((l) => (
            <ListingCard
              key={l.id}
              listing={l}
              emoji={catMap.get(l.categoryId)?.emoji ?? "🛍️"}
              categoryName={catMap.get(l.categoryId)?.name}
              sellerVerified={Boolean(sellerMap.get(l.sellerId)?.phoneVerified)}
              companyVerified={Boolean(sellerMap.get(l.sellerId)?.companyVerified)}
              favorited
              buyerLoggedIn
            />
          ))}
        </div>
      )}
    </div>
  );
}
