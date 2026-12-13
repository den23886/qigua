/* 三才合参 · 页面逻辑 */
(function () {
  'use strict';
  const { toast, esc, store } = window.XJG;
  const { $ } = window.XJG.scopeTo('#xuanHecan');
  const P = window.XJG.hecanPrompt;

  const ctx = { ziwei: null, face: null, fs: null };
  let chat = null;
  let aiBusy = false;
  let changeBound = false;

  function loadAll() {
    ctx.ziwei = store.get('data_ziwei', null) || null;
    ctx.face = store.get('data_face', null) || null;
    ctx.fs = store.get('data_fs', null) || null;
  }

  function count() {
    return (ctx.ziwei ? 1 : 0) + (ctx.face ? 1 : 0) + (ctx.fs ? 1 : 0);
  }

  function zwSummary() {
    if (!ctx.ziwei) return '尚未排盘';
    const d = ctx.ziwei.data || {};
    const m = (d.palaces || []).find(p => p.name === '命宫');
    const st = m && m.major.length ? m.major.map(s => s.n).join('、') : '空宫';
    return '命宫' + (m ? m.gan + m.zhi : '') + ' · ' + st + (ctx.ziwei.year ? ' · ' + ctx.ziwei.year + '年' : '');
  }

  function faceSummary() {
    if (!ctx.face) return '尚未识别';
    const L = window.XJG.facePrompt.LABELS;
    const f = ctx.face.features || {};
    const parts = Object.keys(L).filter(k => f[k]).map(k => L[k] + '·' + f[k]);
    return (ctx.face.source === 'manual' ? '手动特征 ' : '照片识别 ') +
      (parts.length ? parts.slice(0, 4).join('，') + (parts.length > 4 ? ' 等' : '') : '无');
  }

  function fsSummary() {
    if (!ctx.fs) return '尚未定盘';
    const f = ctx.fs;
    return f.yun + '运 · 坐' + f.sit + '向' + f.facing + (f.pattern ? ' · ' + f.pattern : '');
  }

  function renderStatus() {
    const rows = [
      { ok: !!ctx.ziwei, name: '天盘 · 紫微', desc: zwSummary(), target: 'xuanZiwei' },
      { ok: !!ctx.face, name: '人盘 · 面相', desc: faceSummary(), target: 'xuanFace' },
      { ok: !!ctx.fs, name: '地盘 · 玄空', desc: fsSummary(), target: 'xuanFengshui' }
    ];
    $('#statusList').innerHTML = rows.map(r =>
      '<div class="hc-item' + (r.ok ? ' ok' : '') + '">' +
      '<span class="dot">' + (r.ok ? '✓' : '○') + '</span>' +
      '<div class="bd"><div class="nm">' + r.name + '</div><div class="ds">' + esc(r.desc) + '</div></div>' +
      (r.ok ? '<span class="go">已就绪</span>'
            : '<a class="go" href="javascript:;" data-scroll="' + r.target + '">去填写</a>') +
      '</div>'
    ).join('');

    const n = count();
    $('#hecanBtn').textContent = n ? '开始合参 · 已具备 ' + n + '/3' : '开始合参';
    $('#hecanBtn').disabled = n === 0;
    $('#missNote').textContent = n === 0
      ? '请依次完成上方三才：天盘紫微排盘、人盘面相识别、地盘玄空定盘。'
      : (n < 3 ? '已具备 ' + n + ' 才，缺失的部分会自动标注为未参与合参；三才齐备印证更完整。' : '三才齐备，将做完整交叉印证。');

    $('#sumZw').textContent = zwSummary();
    $('#sumFace').textContent = faceSummary();
    $('#sumFs').textContent = fsSummary();
  }

  async function runAI() {
    if (aiBusy) return;
    const n = count();
    if (!n) { toast('请先完成至少一个模块'); return; }
    if (!window.ShareGate.tryUse()) {
      window.ShareGate.showShare('分享给好友或群聊，即可获得 1 次三才合参解读。');
      const retry = () => { window.removeEventListener('share:granted', retry); runAI(); };
      window.addEventListener('share:granted', retry);
      return;
    }
    aiBusy = true;
    $('#hecanBtn').disabled = true;
    const box = $('#aiBox');
    $('#result').classList.remove('hidden');
    box.innerHTML = '<div class="thinking">正在合参 <span>·</span><span>·</span><span>·</span></div>';
    $('#aiNote').textContent = '正在交叉比对三才信息，约需 30-50 秒';

    const userMsg = P.buildPrompt({ ziwei: ctx.ziwei, face: ctx.face, fs: ctx.fs });
    let full = '';
    try {
      full = await window.XJG.callAI({
        messages: [
          { role: 'system', content: P.SYSTEM },
          { role: 'user', content: userMsg }
        ],
        temperature: 0.75,
        maxTokens: 2000,
        onDelta: (t) => {
          full = t;
          box.innerHTML = window.XJG.renderMD(t) + '<span class="cursor"></span>';
        }
      });
      box.innerHTML = window.XJG.renderMD(full);
      $('#aiNote').textContent = '合参完成 · 可在下方继续追问';
      $('#chatCard').classList.remove('hidden');
      chat = window.XJG.createChat($('#chatBox'), { hideFirstUser: true, placeholder: '继续追问，例如：三科不一致时该先听哪一个？' });
      chat.setHistory([
        { role: 'system', content: P.SYSTEM },
        { role: 'user', content: userMsg },
        { role: 'assistant', content: full }
      ]);
      setTimeout(() => $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (e) {
      window.ShareGate && window.ShareGate.refund();
      box.innerHTML = '<p style="color:#c9605a">' + esc(e.message || '请求失败') + '</p>' +
        '<p class="ai-note">请确认已部署 /api/chat 并配置 DS_KEY。</p>';
      $('#aiNote').textContent = '';
    } finally {
      aiBusy = false;
      $('#hecanBtn').disabled = false;
    }
  }

  function boot() {
    loadAll();
    renderStatus();

    $('#hecanBtn').addEventListener('click', runAI);
    $('#shareBtn').addEventListener('click', () => {
      window.XJG.capture($('#shareArea'), { filename: '玄机阁-三才合参.png' });
    });

    /* 三才里任何一盘更新后，同步刷新合参状态 */
    if (!changeBound) {
      changeBound = true;
      document.addEventListener('xuan:change', () => {
        if (!document.getElementById('hecanBtn')) return;   // 合参页已卸载
        const before = count();
        loadAll();
        renderStatus();
        if (count() !== before) resetResult();
      });
      window.addEventListener('focus', () => {
        if (!document.getElementById('hecanBtn')) return;
        const before = count();
        loadAll();
        renderStatus();
        if (count() !== before) resetResult();
      });
    }
  }

  function resetResult() {
    $('#chatCard').classList.add('hidden');
    $('#result').classList.add('hidden');
    $('#aiBox').innerHTML = '<p style="color:#8a8f99;font-size:13px">三才信息已更新，点击下方按钮开始合参。</p>';
  }

  window.XJG.pages = window.XJG.pages || {};
  window.XJG.pages.hecan = { boot };
  /* 独立页面自动启动；合并进起个卦时由宿主调用 boot() */
  if (!window.__XUAN_HOSTED__) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
