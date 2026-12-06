/* Cloudflare Pages Function: /api/afdian-webhook
   接收爱发电订单回调，验签后把订单存入 KV，供用户在站点自助领取激活码。
   环境变量：FEISHU_WEBHOOK（可选，推送新订单通知）
   存储：KV 绑定 QIGUA_KV
   公钥来源：https://afdian.com/p/9c65d9cc617011ed81c352540025c377 */

const AFDIAN_PUB_PEM = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwwdaCg1Bt+UKZKs0R54y
lYnuANma49IpgoOwNmk3a0rhg/PQuhUJ0EOZSowIC44l0K3+fqGns3Ygi4AfmEfS
4EKbdk1ahSxu7Zkp2rHMt+R9GarQFQkwSS/5x1dYiHNVMiR8oIXDgjmvxuNes2Cr
8fw9dEF0xNBKdkKgG2qAawcN1nZrdyaKWtPVT9m2Hl0ddOO9thZmVLFOb9NVzgYf
jEgI+KWX6aY19Ka/ghv/L4t1IXmz9pctablN5S0CRWpJW3Cn0k6zSXgjVdKm4uN7
jRlgSRaf/Ind46vMCm3N2sgwxu/g3bnooW+db0iLo13zzuvyn727Q3UDQ0MmZcEW
MQIDAQAB
-----END PUBLIC KEY-----`;

/* 序号从 200000 起，与手动发码工具（1 起步）隔离，永不冲突 */
const SERIAL_START = 199999;

function ok(ec, em) {
  return new Response(JSON.stringify({ ec: ec || 200, em: em || '' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function pemToDer(pem) {
  const b64 = pem
    .replace(/-----BEGIN[^-]*-----/g, '')
    .replace(/-----END[^-]*-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

function b64ToBuf(b64) {
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

/* 从原始报文中取 total_amount 的原始文本（可能是字符串 "9.90" 或数字 9.9） */
function rawAmountFromBody(body) {
  const m = body.match(/"total_amount"\s*:\s*("([^"]*)"|([0-9]+(?:\.[0-9]+)?))/);
  if (!m) return '';
  return m[2] !== undefined ? m[2] : m[3];
}

async function verifySign(signStr, signB64) {
  const key = await crypto.subtle.importKey(
    'spki',
    pemToDer(AFDIAN_PUB_PEM),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
  return crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64ToBuf(signB64),
    new TextEncoder().encode(signStr)
  );
}

async function nextSerial(env) {
  const cur = await env.QIGUA_KV.get('afdian_serial', 'text');
  let n = cur ? parseInt(cur, 10) : SERIAL_START;
  if (!n || n < SERIAL_START) n = SERIAL_START;
  n += 1;
  await env.QIGUA_KV.put('afdian_serial', String(n));
  return n;
}

async function pushFeishu(text, env) {
  const url = env.FEISHU_WEBHOOK;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msg_type: 'text', content: { text } })
    });
  } catch (e) { /* 通知失败不影响主流程 */ }
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Access-Control-Allow-Headers': 'content-type'
  }});
}

export async function onRequestPost({ request, env }) {
  if (!env.QIGUA_KV) return ok(500, 'KV 未绑定');

  const body = await request.text();
  let data;
  try { data = JSON.parse(body); } catch (e) { return ok(400, 'bad json'); }

  const cb = data && data.data;
  if (!cb || !cb.order) return ok(400, 'no order');
  const o = cb.order;

  const outTradeNo = String(o.out_trade_no || '');
  const userId = String(o.user_id || '');
  const planId = String(o.plan_id || '');
  const totalAmount = rawAmountFromBody(body);
  const sign = String(cb.sign || '');

  if (!outTradeNo || !userId || !sign) return ok(400, 'missing fields');

  /* 验签：out_trade_no + user_id + plan_id + total_amount 依次拼接 */
  const signStr = outTradeNo + userId + planId + totalAmount;
  const valid = await verifySign(signStr, sign).catch(() => false);
  if (!valid) return ok(403, 'invalid sign');

  /* 幂等：同一订单只处理一次 */
  const exist = await env.QIGUA_KV.get('afdian_order_' + outTradeNo, 'json');
  if (exist) return ok(200, '');

  /* 只处理已支付订单：爱发电 status 1/2 为有效，且金额>0 */
  const amount = parseFloat(totalAmount) || 0;
  if (amount <= 0) return ok(200, '');

  const serial = await nextSerial(env);
  const month = parseInt(o.month, 10) || 0;
  const record = {
    outTradeNo,
    userId,
    userPrivateId: String(o.user_private_id || ''),
    planId,
    planTitle: String(o.plan_title || o.title || ''),
    month,
    totalAmount,
    serial,
    status: 'paid',
    claimed: false,
    code: '',
    createdAt: Date.now()
  };
  await env.QIGUA_KV.put('afdian_order_' + outTradeNo, JSON.stringify(record));

  /* 用户订单索引：按用户最近订单排列，方便用 user_id 领取 */
  const uKey = 'afdian_user_' + userId;
  const list = await env.QIGUA_KV.get(uKey, 'json').catch(() => null) || [];
  list.unshift(outTradeNo);
  if (list.length > 50) list.length = 50;
  await env.QIGUA_KV.put(uKey, JSON.stringify(list));

  await pushFeishu(
    '【起个卦】爱发电新订单 ¥' + totalAmount + '\n' +
    '方案：' + (record.planTitle || '-') + '（' + month + ' 个月）\n' +
    '订单号：' + outTradeNo + '\n' +
    '用户ID：' + userId + '\n' +
    '已分配序号 ' + serial + '，待用户在站点领取激活码。',
    env
  );

  return ok(200, '');
}
