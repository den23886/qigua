/* Cloudflare Pages Function: /api/chat  —— DeepSeek 流式 + 非流式兼容
 * 前端不持有 Key，Key 只放在环境变量 DS_KEY 里
 * stream=true: 玄机阁逐字渲染；stream 缺省/false: 起个卦一次性返回
 * 不传 max_tokens 时不向上游限制（兼容起个卦长解读）；传了则封顶 4000 */
const UPSTREAM = 'https://api.deepseek.com/v1/chat/completions';
const MODEL = 'deepseek-chat';
const BODY_MODEL = false;   // 为 true 时允许前端在 body.model 指定模型

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Content-Type': 'application/json'
};

function json(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: CORS });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestPost({ request, env }) {
  const key = env.DS_KEY;
  if (!key) return json({ error: { message: '服务端未配置 DS_KEY' } }, 500);

  let body = {};
  try { body = await request.json(); } catch (e) { /* ignore */ }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-40) : [];
  if (!messages.length) return json({ error: { message: 'messages 不能为空' } }, 400);

  const model = BODY_MODEL ? (body.model || MODEL) : MODEL;
  const temperature = typeof body.temperature === 'number' ? body.temperature : 0.7;

  const payload = { model, temperature, messages };
  if (typeof body.max_tokens === 'number' && isFinite(body.max_tokens)) {
    payload.max_tokens = Math.min(Math.max(1, body.max_tokens), 4000);
  }

  /* —— 流式：透传 ReadableStream —— */
  if (body.stream === true) {
    payload.stream = true;
    try {
      const resp = await fetch(UPSTREAM, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) {
        const t = await resp.text();
        return json({ error: { message: '上游错误 ' + resp.status, detail: t } }, resp.status);
      }
      const headers = new Headers(CORS);
      headers.set('Content-Type', 'text/event-stream; charset=utf-8');
      headers.set('Cache-Control', 'no-cache');
      return new Response(resp.body, { status: 200, headers });
    } catch (e) {
      return json({ error: { message: '请求上游失败: ' + (e.message || e) } }, 502);
    }
  }

  /* —— 非流式：起个卦使用 —— */
  try {
    const resp = await fetch(UPSTREAM, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify(payload)
    });
    const data = await resp.json();
    if (!resp.ok) return json(data, resp.status);
    return json(data);
  } catch (e) {
    return json({ error: { message: '请求上游失败: ' + (e.message || e) } }, 502);
  }
}
