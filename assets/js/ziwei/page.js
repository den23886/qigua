/* 紫微斗数 · 页面逻辑 */
(function () {
  'use strict';
  const { toast, bindSeg, segVal, store } = window.XJG;
  const { $, $$ } = window.XJG.scopeTo('#xuanZiwei');

  let state = { chart: null, horoscope: null, data: null, mode: 'origin', year: 2026 };
  let chat = null;
  let aiBusy = false;

  function initForm() {
    const saved = store.get('ziwei_input', null);
    if (saved) {
      if (saved.date) $('#birthDate').value = saved.date;
      if (saved.time) $('#timeIndex').value = saved.time;
      if (saved.year) $('#yearInput').value = saved.year;
      if (saved.gender) {
        $$('#genderSeg button').forEach(b => b.classList.toggle('on', b.dataset.val === saved.gender));
      }
    }
    const today = new Date();
    const iso = today.getFullYear() + '-' + window.XJG.pad(today.getMonth() + 1) + '-' + window.XJG.pad(today.getDate());
    $('#birthDate').max = iso;
    if (!saved || !saved.year) $('#yearInput').value = new Date().getFullYear();
    bindSeg($('#genderSeg'));
  }

  function readInput() {
    const date = $('#birthDate').value;
    if (!date) throw new Error('请选择出生日期');
    const y = Number(date.slice(0, 4));
    if (y < 1900 || y > 2100) throw new Error('出生年份需在 1900-2100 之间');
    const timeIndex = Number($('#timeIndex').value);
    const gender = segVal($('#genderSeg')) || '男';
    let year = Number($('#yearInput').value) || new Date().getFullYear();
    if (year < 1900 || year > 2100) {
      year = new Date().getFullYear();
      toast('关注年份需在 1900-2100 之间，已按 ' + year + ' 年排盘');
    }
    store.set('ziwei_input', { date, time: String(timeIndex), gender, year });
    return { date, timeIndex, gender, year };
  }

  function calc() {
    let inp;
    try {
      inp = readInput();
    } catch (e) {
      toast(e.message || '请先填写出生日期');
      const d = $('#birthDate');
      if (d && d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!window.iztro || !window.iztro.astro) {
      toast('排盘组件未加载，请稍后重试或刷新页面');
      retryIztro();
      return;
    }
    let a;
    try {
      a = window.iztro.astro.bySolar(inp.date, inp.timeIndex, inp.gender, true, 'zh-CN');
    } catch (e) {
      toast('排盘失败：' + (e.message || '日期异常'));
      return;
    }
    state.chart = a;
    state.year = inp.year;
    state.mode = 'origin';
    try {
      renderChart();
      renderPeriod();
    } catch (e) {
      console.error('[ziwei] render failed', e);
      toast('排盘渲染失败：' + (e.message || '未知错误'));
      return;
    }
    store.set('data_ziwei', { data: state.data, year: state.year, at: Date.now() });
    document.dispatchEvent(new CustomEvent('xuan:change'));
    $('#result').classList.remove('hidden');
    $('#aiBox').innerHTML = '<p style="color:#8a8f99;font-size:13px">点击下方按钮，AI 将结合你的十二宫、主星与四化，给出一份完整解读。</p>';
    $('#aiNote').textContent = '';
    $('#chatCard').classList.add('hidden');
    $('#aiBtn').disabled = false;
    chat = null;
    setTimeout(() => $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  function renderChart() {
    const out = window.XJG.ziweiChart.buildChart(state.chart, { year: state.year, mode: state.mode });
    state.horoscope = out.horoscope;
    $('#board').innerHTML = out.html;
    state.data = window.XJG.ziweiChart.buildData(state.chart, out.horoscope, state.year);
    $('#board').querySelectorAll('.zw-period button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        renderChart();
      });
    });
  }

  function palaceByIndex(i) {
    return state.chart.palaces[i] || null;
  }

  function renderPeriod() {
    const h = state.horoscope;
    if (!h) { $('#periodCard').classList.add('hidden'); return; }
    const dp = palaceByIndex(h.decadal.index);
    const yp = palaceByIndex(h.yearly.index);
    const range = dp && dp.decadal && dp.decadal.range ? dp.decadal.range.join('-') + ' 岁' : '';
    const dm = (h.decadal.mutagen || []).join('、');
    const ym = (h.yearly.mutagen || []).join('、');
    $('#periodCard').classList.remove('hidden');
    $('#periodCard').innerHTML =
      '<h2>运限概览</h2>' +
      '<div class="result-list">' +
      '  <div class="result-item"><span class="k">当前大限</span><span class="v">' +
        escText(h.decadal.heavenlyStem + h.decadal.earthlyBranch) + ' · ' +
        escText(dp ? dp.name : '') + (range ? ' · ' + range : '') + '</span></div>' +
      '  <div class="result-item"><span class="k">大限四化</span><span class="v">' + (escText(dm) || '—') + '</span></div>' +
      '  <div class="result-item"><span class="k">' + state.year + ' 流年</span><span class="v">' +
        escText(h.yearly.heavenlyStem + h.yearly.earthlyBranch) + ' · 命宫在' +
        escText(yp ? yp.earthlyBranch : '') + '宫</span></div>' +
      '  <div class="result-item"><span class="k">流年四化</span><span class="v">' + (escText(ym) || '—') + '</span></div>' +
      '</div>';
  }

  function escText(s) { return window.XJG.esc(s || ''); }

  async function runAI() {
    if (aiBusy || !state.data) return;
    if (!window.ShareGate.tryUse()) {
      window.ShareGate.showShare('分享给好友或群聊，即可获得 1 次 AI 命盘解读；排盘结果可免费查看。');
      const retry = () => { window.removeEventListener('share:granted', retry); runAI(); };
      window.addEventListener('share:granted', retry);
      return;
    }
    aiBusy = true;
    $('#aiBtn').disabled = true;
    const box = $('#aiBox');
    box.innerHTML = '<div class="thinking">正在推演 <span>·</span><span>·</span><span>·</span></div>';
    $('#aiNote').textContent = '正在结合十二宫与四化生成解读，约需 20-40 秒';
    const userMsg = window.XJG.ziweiPrompt.buildPrompt(state.data);
    let full = '';
    try {
      full = await window.XJG.callAI({
        messages: [
          { role: 'system', content: window.XJG.ziweiPrompt.SYSTEM },
          { role: 'user', content: userMsg }
        ],
        temperature: 0.8,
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
        { role: 'system', content: window.XJG.ziweiPrompt.SYSTEM },
        { role: 'user', content: userMsg },
        { role: 'assistant', content: full }
      ]);
    } catch (e) {
      window.ShareGate && window.ShareGate.refund();
      box.innerHTML = '<p style="color:#c9605a">' + escText(e.message || '请求失败') + '</p>' +
        '<p class="ai-note">请确认已部署 /api/chat 并配置 DS_KEY。</p>';
      $('#aiNote').textContent = '';
    } finally {
      aiBusy = false;
      $('#aiBtn').disabled = false;
    }
  }

  function share() {
    window.XJG.capture($('#shareArea'), { filename: '玄机阁-紫微命盘.png' });
  }

  function retryIztro() {
    if (typeof window.xReloadScript !== 'function') return;
    window.xReloadScript('assets/vendor/iztro.min.js')
      .then(() => { if (window.iztro) toast('排盘组件已就绪，请再点一次'); })
      .catch(() => { toast('排盘组件下载失败，请检查网络后刷新'); });
  }

  /* 还原上次的命盘：优先用内存里的盘，其次用已保存的出生信息重排一次 */
  function restore() {
    try {
      if (!state.chart) {
        const saved = store.get('ziwei_input', null);
        if (!saved || !saved.date || !window.iztro || !window.iztro.astro) return;
        state.chart = window.iztro.astro.bySolar(saved.date, Number(saved.time) || 0, saved.gender || '男', true, 'zh-CN');
        state.year = Number(saved.year) || new Date().getFullYear();
        state.mode = 'origin';
      }
      renderChart();
      renderPeriod();
      $('#result').classList.remove('hidden');
    } catch (e) {
      console.error('[ziwei] restore failed', e);
    }
  }

  function boot() {
    initForm();
    $('#calcBtn').addEventListener('click', calc);
    $('#aiBtn').addEventListener('click', runAI);
    $('#shareBtn').addEventListener('click', share);
    restore();
  }

  window.XJG.pages = window.XJG.pages || {};
  window.XJG.pages.ziwei = { boot };
  /* 独立页面自动启动；合并进起个卦时由宿主调用 boot() */
  if (!window.__XUAN_HOSTED__) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
