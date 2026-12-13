/* 玄机阁 · 长图生成与保存 */
(function (global) {
  'use strict';
  const { downloadDataURL, toast } = global.XJG;

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  function openPreview(dataURL, filename) {
    let mask = document.getElementById('shareMask');
    if (mask) mask.remove();
    mask = document.createElement('div');
    mask.id = 'shareMask';
    mask.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(6,8,11,.92);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:flex-start;' +
      'padding:16px;overflow:auto;-webkit-overflow-scrolling:touch';
    mask.innerHTML =
      '<div style="width:100%;max-width:420px;display:flex;gap:8px;margin-bottom:12px">' +
      '  <button id="shareSave" style="flex:1;padding:12px;border-radius:12px;border:none;' +
      '    background:linear-gradient(135deg,#e6c98a,#cba45e);color:#221a0b;font-size:14px;font-weight:600">保存图片</button>' +
      '  <button id="shareClose" style="flex:1;padding:12px;border-radius:12px;border:1px solid #3a4454;' +
      '    background:transparent;color:#d9b26a;font-size:14px">关闭</button>' +
      '</div>' +
      '<img src="' + dataURL + '" style="width:100%;max-width:420px;border-radius:12px;' +
      'box-shadow:0 20px 60px -20px #000" />' +
      '<p style="color:#8a8f99;font-size:12px;text-align:center;margin:14px 0 40px">' +
      (isIOS ? '在 iPhone 上请长按图片，选择「存储到照片」' : '点击「保存图片」即可下载') +
      '</p>';
    document.body.appendChild(mask);
    mask.querySelector('#shareSave').addEventListener('click', () => downloadDataURL(dataURL, filename));
    mask.querySelector('#shareClose').addEventListener('click', () => mask.remove());
  }

  /* 长图组件按需加载：它体积大，没用到时不拖慢模块挂载 */
  function ensureHtml2Canvas() {
    if (global.html2canvas) return Promise.resolve(global.html2canvas);
    if (typeof global.xLoadList !== 'function') {
      return Promise.reject(new Error('长图组件未加载，请刷新页面后重试'));
    }
    toast('正在加载长图组件…');
    return global.xLoadList(['assets/vendor/html2canvas.min.js']).then(() => {
      if (!global.html2canvas) throw new Error('长图组件未就绪，请刷新后重试');
      return global.html2canvas;
    });
  }

  function capture(element, opts) {
    const o = opts || {};
    toast('正在生成长图…');
    return ensureHtml2Canvas().then(() => document.fonts.ready).then(() => global.html2canvas(element, {
      scale: o.scale || 2,
      backgroundColor: o.background || '#0d1015',
      useCORS: true,
      logging: false,
      windowWidth: element.scrollWidth,
      onclone: (doc) => {
        doc.querySelectorAll('.no-shot').forEach(el => { el.style.display = 'none'; });
      }
    })).then(canvas => {
      let url = canvas.toDataURL('image/jpeg', 0.94);
      openPreview(url, o.filename || '玄机阁.png');
      return url;
    }).catch(e => {
      toast('生成长图失败：' + (e.message || e));
      throw e;
    });
  }

  function fromCanvas(canvas, fileName) {
    const url = canvas.toDataURL('image/jpeg', 0.94);
    openPreview(url, fileName || '玄机阁.png');
    return url;
  }

  global.XJG.capture = capture;
  global.XJG.previewImage = openPreview;
  global.XJG.fromCanvas = fromCanvas;
})(window);
