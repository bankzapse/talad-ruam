import { NextResponse } from "next/server";
import { getBuyerKey } from "@/lib/auth";
import { toggleFavorite } from "@/lib/data";

// สลับรายการโปรด — ต้องล็อกอินผู้ซื้อ (ผูกกับ session ผู้ซื้อ ไม่เชื่อ key จาก client)
export async function POST(req: Request) {
  const buyerKey = await getBuyerKey();
  if (!buyerKey) return NextResponse.json({ ok: false, reason: "auth" }, { status: 401 });

  let body: { listingId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, reason: "bad_body" }, { status: 400 });
  }
  const listingId = String(body.listingId ?? "");
  if (!listingId) return NextResponse.json({ ok: false, reason: "no_id" }, { status: 400 });

  const favorited = await toggleFavorite(buyerKey, listingId);
  return NextResponse.json({ ok: true, favorited });
}
