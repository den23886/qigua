/* 三盘合参 · 页面逻辑 */
(function () {
  'use strict';
  const { $, toast, esc, store } = window.XJG;
  const P = window.XJG.hecanPrompt;

  const ctx = { ziwei: null, face: null, fs: null };
  let chat = null;
  let aiBusy = false;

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
      { ok: !!ctx.ziwei, name: '紫微斗数', desc: zwSummary(), href: 'ziwei' },
      { ok: !!ctx.face, name: '面相', desc: faceSummary(), href: 'face' },
      { ok: !!ctx.fs, name: '玄空风水', desc: fsSummary(), href: 'fengshui' }
    ];
    $('#statusList').innerHTML = rows.map(r =>
      '<div class="hc-item' + (r.ok ? ' ok' : '') + '">' +
      '<span class="dot">' + (r.ok ? '✓' : '○') + '</span>' +
      '<div class="bd"><div class="nm">' + r.name + '</div><div class="ds">' + esc(r.desc) + '</div></div>' +
      (r.ok ? '<span class="go">已就绪</span>'
            : '<a class="go" href="' + r.href + '.html" data-goto="' + r.href + '">去完成</a>') +
      '</div>'
    ).join('');

    const n = count();
    $('#hecanBtn').textContent = n ? '开始合参 · 已具备 ' + n + '/3' : '开始合参';
    $('#hecanBtn').disabled = n === 0;
    $('#missNote').textContent = n === 0
      ? '请先至少完成一个模块：紫微排盘、面相识别或玄空定盘。'
      : (n < 3 ? '已具备 ' + n + ' 科，缺失的科目会自动标注为未参与合参；集齐三科印证更完整。' : '三科齐备，将做完整交叉印证。');

    $('#sumZw').textContent = zwSummary();
    $('#sumFace').textContent = faceSummary();
    $('#sumFs').textContent = fsSummary();
  }

  async function runAI() {
    if (aiBusy) return;
    const n = count();
    if (!n) { toast('请先完成至少一个模块'); return; }
    if (!window.Ent.isVip()) { window.VipGate.show('三盘合参为会员专享功能。'); return; }
    aiBusy = true;
    $('#hecanBtn').disabled = true;
    const box = $('#aiBox');
    $('#result').classList.remove('hidden');
    box.innerHTML = '<div class="thinking">正在合参 <span>·</span><span>·</span><span>·</span></div>';
    $('#aiNote').textContent = '正在交叉比对三盘信息，约需 30-50 秒';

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
      window.XJG.capture($('#shareArea'), { filename: '玄机阁-三盘合参.png' });
    });

    window.addEventListener('focus', () => {
      if (!document.getElementById('hecanBtn')) return;   // 已切走的旧视图，忽略
      const before = count();
      loadAll();
      if (count() !== before) {
        renderStatus();
        $('#chatCard').classList.add('hidden');
        $('#aiBox').innerHTML = '<p style="color:#8a8f99;font-size:13px">三盘信息已更新，点击下方按钮重新合参。</p>';
      }
    });
  }

  window.XJG.pages = window.XJG.pages || {};
  window.XJG.pages.hecan = { boot };
  /* 独立页面自动启动；合并进起个卦时由宿主调用 boot() */
  if (!window.__XUAN_HOSTED__) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
