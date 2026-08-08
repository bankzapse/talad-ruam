-- Migration 017 — แก้จุดจาก audit รอบสอง
-- รันใน Supabase SQL Editor (idempotent)

-- ── #1 คูปอง: เก็บรหัสบน payment เพื่อ "นับใช้" ตอน admin ยืนยันมือด้วย ──
alter table payments add column if not exists coupon_code text;

-- นับใช้คูปองแบบ atomic — คืน true ถ้านับสำเร็จ (ยังไม่เต็มโควตา + active + ไม่หมดอายุ)
-- กัน race: 2 คนใช้คูปอง 1-ครั้งพร้อมกัน จะสำเร็จแค่คนเดียว
create or replace function redeem_coupon(p_code text)
returns boolean language plpgsql as $$
declare ok boolean;
begin
  update coupons
     set used_count = used_count + 1
   where code = p_code
     and active
     and (expires_at is null or expires_at > now())
     and (max_uses is null or used_count < max_uses)
  returning true into ok;
  return coalesce(ok, false);
end;
$$;

-- ── #2 SMS bombing: จำกัดจำนวนส่ง OTP ต่อร้านต่อวัน ──
create table if not exists otp_send_log (
  id         uuid primary key default gen_random_uuid(),
  seller_id  uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists otp_send_log_seller_idx on otp_send_log (seller_id, created_at);

-- ── #5 กันฟาร์มทดลองฟรีข้ามการลบบัญชี (PDPA) ──
-- เก็บ "แฮช" ของเบอร์ที่เคยใช้ทดลอง (ไม่เก็บเบอร์จริง = ยัง PDPA-friendly)
-- ลบบัญชีแล้วเบอร์ว่าง แต่แฮชยังอยู่ → ขอทดลองด้วยเบอร์เดิมไม่ได้อีก
create table if not exists trial_used_phones (
  phone_hash text primary key,
  created_at timestamptz not null default now()
);

-- ── #6 OTP attempts แบบ atomic (กัน race เดารหัส) ──
create or replace function bump_otp_attempt(p_phone text)
returns void language sql as $$
  update otp_codes set attempts = attempts + 1 where phone = p_phone;
$$;

-- ── เปิด RLS ให้ตารางใหม่ชัดเจน (portability — เผื่อ project อื่นไม่ได้เปิด default) ──
alter table otp_send_log     enable row level security;
alter table trial_used_phones enable row level security;
-- ไม่สร้าง policy = เข้าถึงได้เฉพาะ service_role (แอปใช้ service key อยู่แล้ว)
