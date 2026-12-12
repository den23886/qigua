/* 玄机阁 · AI 调用与多轮对话 */
(function (global) {
  'use strict';
  const { esc } = global.XJG;

  /* 轻量 Markdown 渲染 */
  function renderMD(md) {
    let s = esc(md || '');
    s = s.replace(/```[\s\S]*?```/g, m => '<pre>' + m.replace(/```[a-z]*\n?/g, '') + '</pre>');
    s = s.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
    s = s.replace(/^##\s+(.+)$/gm, '<h3>$1</h3>');
    s = s.replace(/^#\s+(.+)$/gm, '<h3>$1</h3>');
    s = s.replace(/^&gt;\s?(.+)$/gm, '<blockquote>$1</blockquote>');
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    // 列表
    s = s.replace(/(?:^|\n)((?:[-•]\s+.+(?:\n|$))+)/g, (m, block) => {
      const items = block.trim().split('\n').map(l => '<li>' + l.replace(/^[-•]\s+/, '') + '</li>').join('');
      return '\n<ul>' + items + '</ul>';
    });
    s = s.replace(/(?:^|\n)((?:\d+[.、]\s+.+(?:\n|$))+)/g, (m, block) => {
      const items = block.trim().split('\n').map(l => '<li>' + l.replace(/^\d+[.、]\s+/, '') + '</li>').join('');
      return '\n<ol>' + items + '</ol>';
    });
    // 段落
    s = s.split(/\n{2,}/).map(p => {
      const t = p.trim();
      if (!t) return '';
      if (/^<(h3|ul|ol|blockquote|pre)/.test(t)) return t;
      return '<p>' + t.replace(/\n/g, '<br>') + '</p>';
    }).join('');
    return s;
  }

  /* 调用服务端 AI 代理，支持流式；超时/网络中断自动重试一次 */
  async function callAI(opts) {
    try {
      return await callAIOnce(opts);
    } catch (e) {
      const msg = String((e && e.message) || '');
      const retriable = (e && e.name === 'AbortError') || /失败|网络|超时|HTTP 5|中断|Failed|fetch/i.test(msg);
      if (!retriable) throw e;
      if (typeof opts.onRetry === 'function') opts.onRetry();
      return await callAIOnce(opts);
    }
  }

  async function callAIOnce(opts) {
    const messages = opts.messages || [];
    const onDelta = opts.onDelta || function () {};
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), (opts.timeout || 120) * 1000);
    let full = '';
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: opts.model || 'deepseek-chat',
          stream: true,
          temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.8,
          max_tokens: opts.maxTokens || 2000,
          messages
        })
      });
      if (!res.ok) {
        const t = await res.text().catch(() => '');
        throw new Error(extractErr(t) || ('HTTP ' + res.status));
      }
      const ctype = res.headers.get('content-type') || '';
      if (ctype.indexOf('event-stream') === -1) {
        const j = await res.json().catch(() => null);
        const text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (!text) throw new Error(extractErr(JSON.stringify(j)) || 'AI 没有返回内容');
        full = text;
        onDelta(text, true);
        return full;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          const s = line.trim();
          if (!s.startsWith('data:')) continue;
          const data = s.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const j = JSON.parse(data);
            const delta = j.choices && j.choices[0] && j.choices[0].delta;
            if (delta && delta.content) {
              full += delta.content;
              onDelta(full, false);
            }
          } catch (e) { /* 半包忽略 */ }
        }
      }
      onDelta(full, true);
      return full;
    } finally {
      clearTimeout(timer);
    }
  }

  function extractErr(text) {
    try {
      const j = JSON.parse(text);
      if (j && j.error) return typeof j.error === 'string' ? j.error : (j.error.message || '');
    } catch (e) { /* ignore */ }
    return '';
  }

  /* 多轮对话组件 */
  function createChat(container, opts) {
    const o = opts || {};
    container.innerHTML =
      '<div class="chat-msgs"></div>' +
      '<div class="chat-input">' +
      '  <input type="text" placeholder="' + esc(o.placeholder || '继续追问，例如：我的财帛宫怎么理解？') + '" />' +
      '  <button class="btn sm" type="button">发送</button>' +
      '</div>';
    const msgsEl = container.querySelector('.chat-msgs');
    const input = container.querySelector('input');
    const btn = container.querySelector('button');
    let history = [];
    let busy = false;

    function add(role, text) {
      const div = document.createElement('div');
      div.className = 'chat-msg ' + (role === 'user' ? 'user' : 'ai');
      div.innerHTML = '<div class="avatar">' + (role === 'user' ? '我' : '易') + '</div>' +
        '<div class="body">' + (role === 'user' ? esc(text) : renderMD(text)) + '</div>';
      msgsEl.appendChild(div);
      msgsEl.scrollTop = msgsEl.scrollHeight;
      return div.querySelector('.body');
    }

    function setHistory(baseMessages) {
      history = (baseMessages || []).slice();
      msgsEl.innerHTML = '';
      history.forEach(m => {
        if (m.role === 'system') return;
        if (m.role === 'user' && o.hideFirstUser) return;
        add(m.role, m.content);
      });
    }

    async function ask(text) {
      text = (text || '').trim();
      if (!text || busy) return;
      busy = true;
      btn.disabled = true;
      input.value = '';
      add('user', text);
      history.push({ role: 'user', content: text });
      const bubble = add('assistant', '');
      let full = '';
      try {
        full = await callAI({
          messages: history,
          temperature: 0.8,
          maxTokens: 1200,
          onDelta: (t) => {
            full = t;
            bubble.innerHTML = renderMD(t) + '<span class="cursor"></span>';
            msgsEl.scrollTop = msgsEl.scrollHeight;
          }
        });
        bubble.innerHTML = renderMD(full);
        history.push({ role: 'assistant', content: full });
      } catch (e) {
        bubble.innerHTML = '<span style="color:#c9605a">' + esc(e.message || '请求失败，请稍后再试') + '</span>';
        history.pop();
      } finally {
        busy = false;
        btn.disabled = false;
        msgsEl.scrollTop = msgsEl.scrollHeight;
      }
    }

    btn.addEventListener('click', () => ask(input.value));
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); ask(input.value); }
    });

    return { setHistory, add, ask, getHistory: () => history.slice() };
  }

  global.XJG.renderMD = renderMD;
  global.XJG.callAI = callAI;
  global.XJG.createChat = createChat;
})(window);
