/* 玄空风水 · 页面逻辑 */
(function () {
  'use strict';
  const { toast, store, compressImage, esc } = window.XJG;
  const { $, $$ } = window.XJG.scopeTo('#xuanFengshui');
  const XK = window.XJG.xuankong;

  let overlay = null;
  let result = null;
  let chat = null;
  let aiBusy = false;

  const QUICK = [
    ['子', '子山午向 · 坐北朝南'],
    ['午', '午山子向 · 坐南朝北'],
    ['卯', '卯山酉向 · 坐东朝西'],
    ['酉', '酉山卯向 · 坐西朝东'],
    ['乾', '乾山巽向 · 坐西北朝东南'],
    ['巽', '巽山乾向 · 坐东南朝西北'],
    ['艮', '艮山坤向 · 坐东北朝西南'],
    ['坤', '坤山艮向 · 坐西南朝东北']
  ];

  function updateYunHint() {
    const y = Number($('#buildYear').value) || new Date().getFullYear();
    const yun = XK.yunOfYear(y);
    const r = XK.yunRange(yun);
    $('#yunHint').value = yun + ' 运 · ' + XK.YUN_STARS[yun] + '（' + r[0] + '-' + r[1] + '）';
  }

  function initForm() {
    const sel = $('#sitSelect');
    sel.innerHTML = XK.MOUNTAINS.map(m =>
      '<option value="' + m + '">坐' + m + '山 · 向' + XK.opposite(m) + '山</option>'
    ).join('');

    const saved = store.get('fs_input', null);
    if (saved) {
      if (saved.year) $('#buildYear').value = saved.year;
      if (saved.sit) sel.value = saved.sit;
      if (saved.info) $('#extraInfo').value = saved.info;
    } else {
      $('#buildYear').value = new Date().getFullYear();
      sel.value = '子';
    }
    updateYunHint();
    $('#buildYear').addEventListener('input', updateYunHint);
    $('#sitSelect').addEventListener('change', () => {
      const m = $('#sitSelect').value;
      $$('#quickSits .chip').forEach(c => c.classList.toggle('on', c.dataset.sit === m));
    });

    $('#quickSits').innerHTML = QUICK.map(q =>
      '<span class="chip" data-sit="' + q[0] + '">' + q[1] + '</span>'
    ).join('');
    $$('#quickSits .chip').forEach(c => {
      c.addEventListener('click', () => {
        $('#sitSelect').value = c.dataset.sit;
        $$('#quickSits .chip').forEach(x => x.classList.remove('on'));
        c.classList.add('on');
      });
    });
    const cur = sel.value;
    $$('#quickSits .chip').forEach(c => c.classList.toggle('on', c.dataset.sit === cur));
  }

  function initOverlay() {
    overlay = window.XJG.fsOverlay($('#fsStage'), {
      onChange: (g) => store.set('fs_grid', g)
    });
    const draft = store.get('fs_draft', null);
    const g = store.get('fs_grid', null);
    if (g) overlay.setGrid(g);
    if (draft && draft.img) {
      showStage();
      overlay.setImage(draft.img).then(() => {
        if (g) overlay.setGrid(g);
        if (result) overlay.setChart(result);
      });
    }
  }

  function showStage() {
    $('#fsStage').style.display = '';
    $('#fsTools').classList.remove('hidden');
    $('#uploader').classList.add('hidden');
  }

  function hideStage() {
    $('#fsStage').style.display = 'none';
    $('#fsTools').classList.add('hidden');
    $('#uploader').classList.remove('hidden');
  }

  function renderBoard(r) {
    const yun = r.yun;
    let html = '<div class="fw-board">';
    XK.GRID_ORDER.forEach(p => {
      const P = XK.PALACES[p];
      const sy = r.shanGrid[p], xy = r.xiangGrid[p], yy = r.yunGrid[p];
      if (p === 5) {
        html += '<div class="fw-cell center">' +
          '<div><div class="fx-title">' + XK.YUN_STARS[yun] + '运</div>' +
          '<div class="fx-sub">坐' + esc(r.sit) + ' · 向' + esc(r.facing) + '</div>' +
          '<div class="fx-sub">' + esc(r.pattern || '下卦') + '</div></div>' +
          '<div class="fw-nums">' +
          '<span class="n y"><em>运</em><b>' + yy + '</b></span>' +
          '<span class="n s"><em>山</em><b>' + sy + '</b></span>' +
          '<span class="n x"><em>向</em><b>' + xy + '</b></span>' +
          '</div></div>';
        return;
      }
      const ls = XK.starLevel(sy, yun);
      const lx = XK.starLevel(xy, yun);
      const gz = [ls.text ? '山' + ls.text : '', lx.text ? '向' + lx.text : ''].filter(Boolean).join(' · ');
      const cls = (ls.cls === 'bad' || lx.cls === 'bad') ? 'bad' : ((ls.cls === 'good' || lx.cls === 'good') ? 'good' : '');
      let mark = '';
      if (p === r.sitPal) mark = '<span class="mark">坐</span>';
      else if (p === r.facePal) mark = '<span class="mark">向</span>';
      const double = (r.pattern === '双星会向' && p === r.facePal) || (r.pattern === '双星会坐' && p === r.sitPal);
      html += '<div class="fw-cell' + (double ? ' double' : '') + '">' + mark +
        '<div class="dir">' + esc(P.name) + ' ' + esc(P.dir) + ' <span class="wx">' + esc(P.wx) + '</span></div>' +
        '<div class="fw-nums">' +
        '<span class="n y"><em>运</em><b>' + yy + '</b></span>' +
        '<span class="n s"><em>山</em><b>' + sy + '</b></span>' +
        '<span class="n x"><em>向</em><b>' + xy + '</b></span>' +
        '</div>' +
        '<div class="gz ' + cls + '">' + esc(gz || '平') + '</div>' +
        '</div>';
    });
    html += '</div>';
    $('#fwBoard').innerHTML = html;
  }

  function calc() {
    const year = Number($('#buildYear').value);
    const sit = $('#sitSelect').value;
    if (!year || year < 1864 || year > 2100) { toast('请输入 1864-2100 之间的年份'); return; }
    try {
      result = XK.calc({ year, sit });
    } catch (e) {
      toast(e.message || '排盘失败');
      return;
    }
    store.set('fs_input', { year, sit, info: $('#extraInfo').value });
    store.set('data_fs', Object.assign({}, result, { info: $('#extraInfo').value, year: year, at: Date.now() }));
    document.dispatchEvent(new CustomEvent('xuan:change'));
    renderBoard(result);
    if (overlay && $('#fsStage').style.display !== 'none') overlay.setChart(result);
    $('#shareSub').textContent = XK.YUN_STARS[result.yun] + '运 · 坐' + sit + '向' + result.facing;
    $('#result').classList.remove('hidden');
    $('#aiBox').innerHTML = '<p style="color:#8a8f99;font-size:13px">点击下方按钮，AI 将结合元运、坐向与九宫飞星，给出逐宫解读与布置建议。</p>';
    $('#aiNote').textContent = '';
    $('#chatCard').classList.add('hidden');
    $('#aiBtn').disabled = false;
    chat = null;
    setTimeout(() => $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  async function runAI() {
    if (aiBusy || !result) return;
    if (!window.ShareGate.tryUse()) {
      window.ShareGate.showShare('分享给好友或群聊，即可获得 1 次 AI 风水解读；飞星盘可免费查看。');
      const retry = () => { window.removeEventListener('share:granted', retry); runAI(); };
      window.addEventListener('share:granted', retry);
      return;
    }
    aiBusy = true;
    $('#aiBtn').disabled = true;
    const box = $('#aiBox');
    box.innerHTML = '<div class="thinking">正在推演 <span>·</span><span>·</span><span>·</span></div>';
    $('#aiNote').textContent = '正在结合元运与九宫飞星生成解读，约需 20-40 秒';
    const userMsg = window.XJG.fengshuiPrompt.buildPrompt(result, { info: $('#extraInfo').value });
    let full = '';
    try {
      full = await window.XJG.callAI({
        messages: [
          { role: 'system', content: window.XJG.fengshuiPrompt.SYSTEM },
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
      $('#aiNote').textContent = '解读完成 · 可在下方继续追问';
      $('#chatCard').classList.remove('hidden');
      chat = window.XJG.createChat($('#chatBox'), {});
      chat.setHistory([
        { role: 'system', content: window.XJG.fengshuiPrompt.SYSTEM },
        { role: 'user', content: userMsg },
        { role: 'assistant', content: full }
      ]);
    } catch (e) {
      window.ShareGate && window.ShareGate.refund();
      box.innerHTML = '<p style="color:#c9605a">' + esc(e.message || '请求失败') + '</p>' +
        '<p class="ai-note">请确认已部署 /api/chat 并配置 DS_KEY。</p>';
      $('#aiNote').textContent = '';
    } finally {
      aiBusy = false;
      $('#aiBtn').disabled = false;
    }
  }

  function bindImage() {
    $('#uploader').addEventListener('click', () => $('#planFile').click());
    $('#planFile').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        toast('正在处理图片…');
        const dataURL = await compressImage(file, { maxSide: 1600, quality: 0.85 });
        showStage();
        await overlay.setImage(dataURL);
        if (result) overlay.setChart(result);
        store.set('fs_draft', { img: dataURL });
        toast('已上传，拖动九宫格对齐');
      } catch (err) {
        toast(err.message || '图片处理失败');
      }
    });

    $('#fsScale').addEventListener('input', (e) => {
      overlay.setGrid({ scale: Number(e.target.value) / 100 });
    });
    $('#fsOpacity').addEventListener('input', (e) => {
      overlay.setGrid({ opacity: Number(e.target.value) / 100 });
    });

    $$('#fsTools .fs-tools button').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.rot == null) return;
        const v = Number(btn.dataset.rot);
        const cur = overlay.getGrid().rotation;
        overlay.setGrid({ rotation: (Math.abs(v) === 1) ? cur + v : v });
      });
    });
    $('#fsCenter').addEventListener('click', () => overlay.setGrid({ x: 0.5, y: 0.5 }));
    $('#fsLock').addEventListener('click', () => {
      const g = overlay.getGrid();
      overlay.setGrid({ locked: !g.locked });
      $('#fsLock').classList.toggle('on', !g.locked);
      $('#fsLock').textContent = !g.locked ? '已锁定' : '锁定';
    });
    $('#fsReset').addEventListener('click', () => {
      overlay.setGrid({ x: 0.5, y: 0.5, scale: 0.72, rotation: 0, opacity: 0.85, locked: false });
      $('#fsScale').value = 72;
      $('#fsOpacity').value = 85;
      $('#fsLock').classList.remove('on');
      $('#fsLock').textContent = '锁定';
    });
    $('#removePlanBtn').addEventListener('click', () => {
      store.del('fs_draft');
      hideStage();
      toast('已移除户型图');
    });
    $('#sharePlanBtn').addEventListener('click', () => {
      if (!overlay) return;
      const cv = overlay.compose(2);
      window.XJG.fromCanvas(cv, '玄机阁-户型飞星.png');
    });
  }

  function boot() {
    initForm();
    initOverlay();
    bindImage();
    $('#calcBtn').addEventListener('click', calc);
    $('#aiBtn').addEventListener('click', runAI);
    $('#shareBoardBtn').addEventListener('click', () => {
      window.XJG.capture($('#shareArea'), { filename: '玄机阁-玄空飞星.png' });
    });
  }

  window.XJG.pages = window.XJG.pages || {};
  window.XJG.pages.fengshui = { boot };
  /* 独立页面自动启动；合并进起个卦时由宿主调用 boot() */
  if (!window.__XUAN_HOSTED__) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
