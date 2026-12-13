/* 面相 · 页面逻辑 */
(function () {
  'use strict';
  const { toast, esc, store } = window.XJG;
  const { $, $$ } = window.XJG.scopeTo('#xuanFace');
  const P = window.XJG.facePrompt;

  let currentImage = null;
  let features = null;
  let source = 'vision';
  let chat = null;
  let aiBusy = false;

  function initManual() {
    const keys = Object.keys(P.LABELS);
    $('#manualGrid').innerHTML = keys.map(k => {
      const opts = P.MANUAL[k].map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join('');
      return '<label class="field"><span>' + P.LABELS[k] + '</span>' +
        '<select id="m_' + k + '"><option value="">请选择</option>' + opts + '</select></label>';
    }).join('');
  }

  function manualFeatures() {
    const out = {};
    Object.keys(P.LABELS).forEach(k => {
      const el = $('#m_' + k);
      if (el && el.value) out[k] = el.value;
    });
    return out;
  }

  function renderFeatures(feat) {
    const keys = Object.keys(P.LABELS);
    $('#featGrid').innerHTML = keys.map(k => {
      const v = feat[k];
      if (!v) return '';
      return '<div class="feat-item"><span class="k">' + P.LABELS[k] + '</span>' +
        '<span class="v">' + esc(v) + '</span></div>';
    }).join('') || '<div class="feat-item"><span class="k">提示</span><span class="v">未获取到特征</span></div>';
    const sp = $('#sharePhoto');
    if (currentImage) {
      sp.src = currentImage;
      sp.style.display = '';
    } else {
      sp.style.display = 'none';
    }
    $('#result').classList.remove('hidden');
  }

  function saveData() {
    store.set('data_face', { features: features, source: source, at: Date.now() });
    document.dispatchEvent(new CustomEvent('xuan:change'));
  }

  async function handleFile(file) {
    if (!file) return;
    $('#statusNote').textContent = '正在处理照片…';
    let dataURL;
    try {
      dataURL = await window.XJG.faceImage.prepare(file);
    } catch (e) {
      $('#statusNote').textContent = e.message || '图片处理失败';
      toast(e.message || '图片处理失败');
      return;
    }
    currentImage = dataURL;
    $('#preview').src = dataURL;
    $('#previewWrap').classList.remove('hidden');
    $('#statusNote').textContent = '正在识别面部特征…';
    $('#manualCard').classList.add('hidden');

    try {
      const feat = await window.XJG.faceImage.analyze(dataURL);
      features = feat;
      source = 'vision';
      renderFeatures(feat);
      saveData();
      $('#statusNote').textContent = '特征识别完成，正在生成解读…';
      await runAI();
    } catch (e) {
      $('#statusNote').textContent = '识别未成功：' + (e.message || '未知错误');
      if (e.code === 'NO_FACE') toast('没有识别到清晰正脸，请换一张照片');
      $('#manualCard').classList.remove('hidden');
      $('#manualCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  async function runAI() {
    if (aiBusy || !features) return;
    if (!window.ShareGate.tryUse()) {
      window.ShareGate.showShare('分享给好友或群聊，即可获得 1 次 AI 面相解读；五官识别结果可免费查看。');
      const retry = () => { window.removeEventListener('share:granted', retry); runAI(); };
      window.addEventListener('share:granted', retry);
      return;
    }
    aiBusy = true;
    $('#aiBtn').disabled = true;
    const box = $('#aiBox');
    box.innerHTML = '<div class="thinking">正在推演 <span>·</span><span>·</span><span>·</span></div>';
    $('#aiNote').textContent = '正在生成面相解读，约需 20-40 秒';
    const userMsg = P.buildPrompt(features, source);
    let full = '';
    try {
      full = await window.XJG.callAI({
        messages: [
          { role: 'system', content: P.SYSTEM },
          { role: 'user', content: userMsg }
        ],
        temperature: 0.8,
        maxTokens: 1600,
        onRetry: () => { $('#aiNote').textContent = '网络波动，正在自动重试…'; },
        onDelta: (t) => {
          full = t;
          box.innerHTML = window.XJG.renderMD(t) + '<span class="cursor"></span>';
        }
      });
      box.innerHTML = window.XJG.renderMD(full);
      $('#aiNote').textContent = '解读完成 · 可在下方继续追问';
      $('#statusNote').textContent = '';
      $('#chatCard').classList.remove('hidden');
      chat = window.XJG.createChat($('#chatBox'), {});
      chat.setHistory([
        { role: 'system', content: P.SYSTEM },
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

  function boot() {
    initManual();

    $('#uploader').addEventListener('click', () => $('#photoFile').click());
    $('#photoFile').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      handleFile(f);
    });
    $('#rechooseBtn').addEventListener('click', () => $('#photoFile').click());

    $('#manualBtn').addEventListener('click', () => {
      const f = manualFeatures();
      if (!Object.keys(f).length) { toast('请至少选择一项特征'); return; }
      features = f;
      source = 'manual';
      renderFeatures(f);
      saveData();
      runAI();
    });

    $('#aiBtn').addEventListener('click', () => {
      if (!features) { toast('请先上传照片或选择特征'); return; }
      runAI();
    });

    $('#shareBtn').addEventListener('click', () => {
      window.XJG.capture($('#shareArea'), { filename: '玄机阁-面相特征.png' });
    });
  }

  window.XJG.pages = window.XJG.pages || {};
  window.XJG.pages.face = { boot };
  /* 独立页面自动启动；合并进起个卦时由宿主调用 boot() */
  if (!window.__XUAN_HOSTED__) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
