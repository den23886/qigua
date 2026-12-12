/* Cloudflare Pages Function: /api/vision
   面相视觉代理（OpenAI 兼容接口，默认硅基流动 SiliconFlow）。
   提示词固定在服务端，客户端只能传图片。 */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST,OPTIONS'
};

const SYSTEM_PROMPT = [
  '你是一名严谨的面部特征观察员。你只描述照片中清晰可见的面部形态，不做身份识别，',
  '不推测年龄、种族、健康、疾病、犯罪倾向或吸引力评分。',
  '输出必须是一个 JSON 对象，不要输出任何解释文字、不要使用 Markdown 代码块。',
  'JSON 字段如下（值均为简短中文短语）：',
  '{"faceDetected":true|false,"faceShape":"","forehead":"","eyebrows":"","eyes":"","nose":"","mouth":"","ears":"","jaw":"","cheekbones":"","complexion":"","threeZones":"","confidence":0到1的小数}',
  '其中 threeZones 描述上停/中停/下停的相对比例（如「上停偏长」「三停均衡」）。',
  '若照片中没有清晰正脸，返回 {"faceDetected":false,"confidence":0}。'
].join('');

const USER_TEXT = '请观察这张照片，按约定 JSON 输出面部特征。只描述看得见的部分。';

const ENUM_KEYS = ['faceShape', 'forehead', 'eyebrows', 'eyes', 'nose', 'mouth', 'ears', 'jaw', 'cheekbones', 'complexion', 'threeZones'];

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, CORS)
  });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

function stripFence(text) {
  let t = String(text || '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a !== -1 && b > a) t = t.slice(a, b + 1);
  return t;
}

function normalize(raw) {
  let obj;
  try { obj = JSON.parse(stripFence(raw)); } catch (e) { return null; }
  if (!obj || typeof obj !== 'object') return null;
  if (obj.faceDetected === false) return { faceDetected: false };
  const out = { faceDetected: true };
  for (const k of ENUM_KEYS) {
    out[k] = typeof obj[k] === 'string' ? obj[k].slice(0, 24) : '';
  }
  const c = Number(obj.confidence);
  out.confidence = isFinite(c) ? Math.max(0, Math.min(1, c)) : 0.6;
  if (!out.faceShape && !out.eyes && !out.nose) return null;
  return out;
}

async function callUpstream(env, imageDataURL, strict) {
  const base = (env.VISION_BASE || 'https://api.siliconflow.cn/v1').replace(/\/+$/, '');
  const model = env.VISION_MODEL || 'Qwen/Qwen2.5-VL-7B-Instruct';
  const key = env.VISION_KEY;
  if (!key) {
    const err = new Error('服务端未配置 VISION_KEY');
    err.code = 'NO_KEY';
    throw err;
  }

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'text', text: strict ? USER_TEXT + ' 上一次输出不是合法 JSON，请只返回 JSON 对象本身。' : USER_TEXT },
        { type: 'image_url', image_url: { url: imageDataURL } }
      ]
    }
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(base + '/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 600,
        response_format: { type: 'json_object' },
        messages
      })
    });
    const text = await res.text();
    if (res.status === 429) {
      const err = new Error('视觉模型繁忙');
      err.code = 'BUSY';
      throw err;
    }
    if (!res.ok) {
      const err = new Error('视觉接口返回 ' + res.status + '：' + text.slice(0, 120));
      err.code = 'UPSTREAM';
      throw err;
    }
    let data;
    try { data = JSON.parse(text); } catch (e) {
      const err = new Error('视觉接口返回格式异常');
      err.code = 'UPSTREAM';
      throw err;
    }
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    return content || '';
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestPost({ request, env }) {
  let body = {};
  try { body = await request.json(); } catch (e) { /* ignore */ }

  /* 诊断端点：只报告配置状态，不暴露密钥内容、不调用上游 */
  if (body && body.debug === true) {
    const k = env.VISION_KEY || '';
    return json({
      ok: true,
      debug: {
        hasKey: !!k,
        keyLen: k.length,
        keyPrefix: k.slice(0, 3),
        model: env.VISION_MODEL || 'Qwen/Qwen2.5-VL-7B-Instruct',
        base: (env.VISION_BASE || 'https://api.siliconflow.cn/v1')
      }
    });
  }

  /* 探针：最小化 fetch 上游，返回状态与片段，用于定位网络层问题 */
  if (body && body.probe === true) {
    const base = (env.VISION_BASE || 'https://api.siliconflow.cn/v1').replace(/\/+$/, '');
    const model = env.VISION_MODEL || 'Qwen/Qwen2.5-VL-7B-Instruct';
    try {
      const r = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (env.VISION_KEY || '') },
        body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: 'user', content: 'hi' }] })
      });
      const t = await r.text();
      return json({ ok: true, status: r.status, body: t.slice(0, 400) });
    } catch (e) {
      return json({ ok: false, code: 'FETCH_FAIL', name: String(e && e.name), message: String((e && e.message) || e) }, 500);
    }
  }

  const image = body.image;
  if (typeof image !== 'string' || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(image)) {
    return json({ ok: false, code: 'BAD_IMAGE', message: '请上传 JPG 或 PNG 照片' }, 400);
  }
  if (image.length > 1.8 * 1024 * 1024) {
    return json({ ok: false, code: 'TOO_LARGE', message: '照片过大，请压缩后再试' }, 413);
  }

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await callUpstream(env, image, attempt > 0);
        const feat = normalize(raw);
        if (feat && feat.faceDetected === false) {
          return json({ ok: false, code: 'NO_FACE', message: '没有识别到清晰正脸，请换一张光线充足的正脸照片' });
        }
        if (feat) return json({ ok: true, features: feat });
      } catch (e) {
        if (e.code === 'BUSY' && attempt === 0) {
          await new Promise(r => setTimeout(r, 1200));
          continue;
        }
        if (e.code === 'NO_KEY') {
          return json({ ok: false, code: 'NO_KEY', message: '面相识别服务尚未配置，可先手动选择五官特征' }, 503);
        }
        if (e.code === 'UPSTREAM') {
          return json({ ok: false, code: 'UPSTREAM', message: '识别服务暂时不可用，可先手动选择五官特征' }, 502);
        }
        return json({ ok: false, code: 'UPSTREAM', message: '识别服务暂时不可用，可先手动选择五官特征' }, 502);
      }
    }
    return json({ ok: false, code: 'PARSE', message: '未能解析出面部特征，可先手动选择五官特征' });
  } catch (e) {
    return json({ ok: false, code: 'CRASH', message: String((e && e.name) || '') + ': ' + String((e && e.message) || e) }, 500);
  }
}
