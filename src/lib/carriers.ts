// ขนส่งไทยที่ใช้กันจริง + ลิงก์หน้าติดตามพัสดุ
// {n} = เลขพัสดุ (แทนที่ตอนสร้างลิงก์) — ไม่ต้องใช้ API ของขนส่ง แค่พาไปหน้า track ของเขา
export interface Carrier {
  id: string;
  name: string;
  track: string; // URL template, {n} = tracking number
}

export const CARRIERS: Carrier[] = [
  { id: "flash", name: "Flash Express", track: "https://www.flashexpress.com/fle/tracking?se={n}" },
  { id: "jt", name: "J&T Express", track: "https://www.jtexpress.co.th/index/query/gzquery.html?bill_code={n}" },
  { id: "kerry", name: "Kerry Express", track: "https://th.kerryexpress.com/th/track/?track={n}" },
  { id: "thaipost", name: "ไปรษณีย์ไทย", track: "https://track.thailandpost.co.th/?trackNumber={n}" },
  { id: "scg", name: "SCG Express", track: "https://www.scgexpress.co.th/tracking?tracking={n}" },
  { id: "ninja", name: "Ninja Van", track: "https://www.ninjavan.co/th-th/tracking?id={n}" },
  { id: "dhl", name: "DHL", track: "https://www.dhl.com/th-th/home/tracking.html?tracking-id={n}" },
];

// คืนลิงก์ติดตาม — carrier อาจเป็น id ("flash") หรือชื่อที่พิมพ์เอง (ของเก่า)
export function trackingUrl(carrier: string | null | undefined, no: string | null | undefined): string | null {
  if (!no) return null;
  if (!carrier) return null;
  const c = CARRIERS.find((x) => x.id === carrier || x.name === carrier);
  return c ? c.track.replace("{n}", encodeURIComponent(no.trim())) : null;
}

// ชื่อขนส่งที่อ่านออก (id → ชื่อ; ถ้าเป็นชื่อพิมพ์เองก็คืนตามเดิม)
export function carrierName(carrier: string | null | undefined): string {
  if (!carrier) return "";
  return CARRIERS.find((x) => x.id === carrier)?.name ?? carrier;
}
