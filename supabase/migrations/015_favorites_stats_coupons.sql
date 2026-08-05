-- Migration 015 — รายการโปรด + สถิติร้าน + คูปอง/ราคาลด
-- รันใน Supabase SQL Editor (idempotent)

-- 1) รายการโปรด (ผู้ซื้อบันทึกสินค้าไว้ดูทีหลัง) — key = session ผู้ซื้อ (LINE userId)
create table if not exists favorites (
  buyer_key  text not null,
  listing_id uuid not null references listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (buyer_key, listing_id)
);
create index if not exists favorites_buyer_idx on favorites (buyer_key);

-- 2) สถิติ — ยอดวิวต่อประกาศ (ยอดขายนับจากตาราง orders อยู่แล้ว ไม่ต้องเก็บซ้ำ)
alter table listings add column if not exists view_count int not null default 0;

-- เพิ่มวิวแบบ atomic (กันบวกชนกันตอนคนดูพร้อมกัน)
create or replace function bump_view(p_listing uuid)
returns void language sql as $$
  update listings set view_count = view_count + 1 where id = p_listing;
$$;

-- 3a) ราคาลดสินค้า (ร้านตั้งเอง) — null = ไม่ลด · ต้องต่ำกว่า price
alter table listings add column if not exists sale_price numeric;

-- 3b) คูปองส่วนลดค่าสมาชิก (admin สร้าง) — ใช้ตอนจ่ายค่าสมาชิก
create table if not exists coupons (
  code        text primary key,       -- รหัสที่ผู้ใช้พิมพ์ (uppercase)
  percent     int  not null check (percent between 1 and 100),
  max_uses    int,                     -- null = ไม่จำกัดจำนวนครั้ง
  used_count  int  not null default 0,
  active      boolean not null default true,
  expires_at  timestamptz,             -- null = ไม่หมดอายุ
  created_at  timestamptz not null default now()
);
