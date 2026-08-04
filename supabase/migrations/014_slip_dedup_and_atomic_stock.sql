-- Migration 014 — กันสลิปใช้ซ้ำ + ตัดสต็อกแบบ atomic
-- รันใน Supabase SQL Editor (idempotent รันซ้ำได้)

-- 1) เก็บเลขอ้างอิงสลิป (transRef) เพื่อกันอัปสลิปเดิมยืนยันหลายบิล
alter table payments add column if not exists slip_ref text;
create unique index if not exists payments_slip_ref_key
  on payments (slip_ref) where slip_ref is not null;

-- 2) ตัดสต็อกแบบ atomic — กัน race ที่ผู้ซื้อ 2 คนตัดชิ้นสุดท้ายพร้อมกัน
--    คืน true = ตัดสำเร็จ, false = ของไม่พอ (ผู้เรียกต้องไม่ยืนยันออร์เดอร์)
--    stock is null = ไม่จำกัด → คืน true เสมอ
create or replace function consume_stock(p_listing uuid, p_qty int)
returns boolean
language plpgsql
as $$
begin
  -- stock null (ไม่จำกัด) → อัปเดตผ่านเสมอ; ไม่งั้นต้อง stock >= qty
  -- case null <= 0 = null (ไม่เข้า) → status ไม่เปลี่ยนตอน stock null ถูกต้องแล้ว
  update listings
     set stock = stock - p_qty,
         status = case when stock - p_qty <= 0 then 'sold' else status end
   where id = p_listing
     and (stock is null or stock >= p_qty);

  -- found = true เมื่อมีแถวถูกอัปเดต (พอตัด/ไม่จำกัด) · false = ของไม่พอ หรือไม่มีประกาศ
  return found;
end;
$$;
