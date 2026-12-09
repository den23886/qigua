/* 面相 · 图片处理与识别请求 */
(function (global) {
  'use strict';

  async function prepare(file) {
    return global.XJG.compressImage(file, {
      maxSide: 1024,
      ratio: 3 / 4,
      type: 'image/jpeg',
      quality: 0.82
    });
  }

  async function analyze(dataURL) {
    let res;
    try {
      res = await fetch('/api/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataURL, mode: 'face' })
      });
    } catch (e) {
      const err = new Error('网络异常，请稍后再试');
      err.code = 'NETWORK';
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok || !data || !data.ok) {
      const err = new Error((data && data.message) || '识别失败');
      err.code = (data && data.code) || ('HTTP_' + res.status);
      throw err;
    }
    return data.features;
  }

  global.XJG.faceImage = { prepare, analyze };
})(window);
