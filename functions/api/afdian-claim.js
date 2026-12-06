/* Cloudflare Pages Function: /api/afdian-claim
   用户在站点输入爱发电订单号，自助领取激活码。
   POST body: { order: "<out_trade_no>", curExpiry: "YYYYMMDD" }
     curExpiry 可选：用户当前到期日，续费时从该日顺延，不吃掉剩余天数。
   存储：KV 绑定 QIGUA_KV
   激活码签名与前端/发码工具保持一致。*/

const CODE_SECRET = 'x8Fq2LmZ7VtR';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

function json(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: CORS });
}

/* 与前端 codeSig 完全一致 */
function codeSig(type, serial, expiry) {
  const s = type + '|' + serial + '|' + (expiry || '') + '|' + CODE_SECRET;
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = (Math.imul(h2, 33) + c) >>> 0;
  }
  const raw = (h1.toString(36) + h2.toString(36)).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (raw + 'ABCDEFGH').slice(0, 8);
}

/* 中国时区今天 YYYYMMDD */
function todayYmd() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
}

/* YYYYMMDD + N 个月 → YYYYMMDD（与发码工具 addMonthsYmd 一致） */
function addMonthsYmd(ymd, months) {
  const y = parseInt(ymd.slice(0, 4), 10);
  const m = parseInt(ymd.slice(4, 6), 10);
  const d = parseInt(ymd.slice(6, 8), 10);
  let newYear = y, newMonth = m + months;
  while (newMonth > 12) { newMonth -= 12; newYear++; }
  while (newMonth < 1) { newMonth += 12; newYear--; }
  const lastDay = new Date(newYear, newMonth, 0).getDate();
  const newDay = Math.min(d, lastDay);
  const p = n => (n < 10 ? '0' + n : '' + n);
  return `${newYear}${p(newMonth)}${p(newDay)}`;
}

/* 月份兜底：如果订单 month 异常，按金额推 */
function monthsFromAmount(record) {
  if (record.month && record.month > 0) return record.month;
  const a = parseFloat(record.totalAmount) || 0;
  if (a >= 80) return 12;
  if (a >= 20) return 3;
  return 1;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestPost({ request, env }) {
  if (!env.QIGUA_KV) return json({ ok: false, msg: '服务端未绑定 KV' }, 500);

  let body = {};
  try { body = await request.json(); } catch (e) { return json({ ok: false, msg: '参数错误' }, 400); }

  const orderNo = String(body.order || '').trim();
  if (!orderNo) return json({ ok: false, msg: '请输入爱发电订单号' }, 400);

  const record = await env.QIGUA_KV.get('afdian_order_' + orderNo, 'json');
  if (!record) return json({ ok: false, msg: '没有查到这笔订单，请确认订单号是否正确（在爱发电「我的订单」里复制）' }, 404);

  /* 已领取：返回同一个码（幂等） */
  if (record.claimed && record.code) {
    return json({ ok: true, code: record.code, expiry: record.expiry || '', repeated: true });
  }

  const months = monthsFromAmount(record);
  /* 续费顺延：基准日 = max(今天, 用户当前到期日) */
  let base = todayYmd();
  const cur = String(body.curExpiry || '').trim();
  if (/^\d{8}$/.test(cur) && cur > base) base = cur;

  const expiry = addMonthsYmd(base, months);
  const serial = String(record.serial).padStart(6, '0');
  const code = 'QG-S-' + serial + '-' + expiry + '-' + codeSig('S', serial, expiry);

  record.claimed = true;
  record.code = code;
  record.expiry = expiry;
  record.claimedAt = Date.now();
  await env.QIGUA_KV.put('afdian_order_' + orderNo, JSON.stringify(record));

  return json({ ok: true, code, expiry, months });
}
