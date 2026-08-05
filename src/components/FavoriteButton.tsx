"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// ปุ่มหัวใจ — บันทึก/เอาออกจากรายการโปรด (optimistic)
// ยังไม่ล็อกอิน → พาไปล็อกอินผู้ซื้อ · ใช้บนการ์ด (overlay) และหน้ารายละเอียด
export default function FavoriteButton({
  listingId,
  initial,
  loggedIn,
  variant = "overlay",
}: {
  listingId: string;
  initial: boolean;
  loggedIn: boolean;
  variant?: "overlay" | "inline";
}) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle(e: React.MouseEvent) {
    // การ์ดเป็นลิงก์ — กันไม่ให้กดหัวใจแล้วเปิดหน้าสินค้าไปด้วย
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    if (!loggedIn) {
      router.push(`/api/auth/line?buyer=1&next=/listing/${listingId}`);
      return;
    }
    const next = !on;
    setOn(next); // optimistic
    setBusy(true);
    try {
      const res = await fetch("/api/favorite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ listingId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) setOn(!next); // ล้มเหลว → คืนสถานะเดิม
      else setOn(data.favorited);
    } catch {
      setOn(!next);
    } finally {
      setBusy(false);
    }
  }

  const heart = (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
      <path d="M12 20.5l-1.4-1.3C5.4 14.6 2.5 12 2.5 8.6 2.5 6 4.5 4 7 4c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2 2.5 0 4.5 2 4.5 4.6 0 3.4-2.9 6-8.1 10.6L12 20.5z" />
    </svg>
  );

  if (variant === "inline") {
    return (
      <button
        onClick={toggle}
        aria-pressed={on}
        className={`btn-outline gap-1.5 ${on ? "border-red-200 bg-red-50 text-red-500" : "text-slate-500"}`}
      >
        {heart}
        {on ? "บันทึกแล้ว" : "บันทึก"}
      </button>
    );
  }

  return (
    <button
      onClick={toggle}
      aria-label={on ? "เอาออกจากรายการโปรด" : "บันทึกลงรายการโปรด"}
      aria-pressed={on}
      className={`absolute right-2 top-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow-soft backdrop-blur transition hover:scale-110 ${
        on ? "text-red-500" : "text-slate-400"
      }`}
    >
      {heart}
    </button>
  );
}
