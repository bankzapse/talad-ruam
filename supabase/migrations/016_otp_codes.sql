-- Migration 016 — เก็บรหัส OTP ยืนยันเบอร์ (SMS)
-- รันใน Supabase SQL Editor (idempotent)
--
-- เก็บเฉพาะ "แฮช" ของรหัส ไม่เก็บรหัสจริง · 1 เบอร์ = 1 แถว (ขอใหม่ทับของเดิม)
create table if not exists otp_codes (
  phone        text primary key,
  code_hash    text not null,
  expires_at   timestamptz not null,        -- รหัสหมดอายุเมื่อไหร่ (ปกติ 5 นาที)
  attempts     int not null default 0,       -- กรอกผิดกี่ครั้ง (กันเดารหัส)
  last_sent_at timestamptz not null default now(), -- กันกดส่งรัว (rate limit)
  send_count   int not null default 0,       -- ส่งไปกี่ครั้งในหน้าต่างนี้
  window_start timestamptz not null default now()
);

-- ลบรหัสที่หมดอายุทิ้งอัตโนมัติ (เรียกเป็นครั้งคราวจากแอปก็ได้ หรือปล่อยไว้)
create or replace function purge_expired_otp()
returns void language sql as $$
  delete from otp_codes where expires_at < now() - interval '1 day';
$$;
