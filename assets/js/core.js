/* 玄机阁 · 公共工具 */
(function (global) {
  'use strict';

  /* 查询根节点：合并进起个卦后由宿主设为 #xuanHost，避免与起卦页同名 ID 串台 */
  let ROOT = document;
  function setRoot(el) { ROOT = el || document; }

  const $ = (sel, root) => (root || ROOT).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || ROOT).querySelectorAll(sel));

  /* 把查询限定在指定容器内：多个模块同页并存时各用各的作用域 */
  function scopeTo(sel) {
    const root = () => (typeof sel === 'string' ? document.querySelector(sel) : sel) || document;
    return {
      $: (s, r) => (r || root()).querySelector(s),
      $$: (s, r) => Array.prototype.slice.call((r || root()).querySelectorAll(s))
    };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  let toastTimer = null;
  function toast(msg) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  const store = {
    get(key, def) {
      try {
        const v = localStorage.getItem('xjg_' + key);
        return v == null ? def : JSON.parse(v);
      } catch (e) { return def; }
    },
    set(key, val) {
      try { localStorage.setItem('xjg_' + key, JSON.stringify(val)); } catch (e) { /* 忽略配额错误 */ }
    },
    del(key) {
      try { localStorage.removeItem('xjg_' + key); } catch (e) { /* ignore */ }
    }
  };

  /* 图片压缩：按 EXIF 方向摆正，长边限制，居中裁切，返回 dataURL */
  async function compressImage(file, opts) {
    const o = Object.assign({ maxSide: 1024, ratio: 0, type: 'image/jpeg', quality: 0.82 }, opts || {});
    if (file.size > 8 * 1024 * 1024) throw new Error('图片超过 8MB，请换一张更小的照片');
    let bmp;
    try {
      bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      throw new Error('无法读取这张图片，HEIC 格式请先转成 JPG');
    }
    let sw = bmp.width, sh = bmp.height;
    if (o.ratio) {
      const target = o.ratio; // 宽/高
      if (sw / sh > target) { const nw = Math.round(sh * target); sw = nw; }
      else { const nh = Math.round(sw / target); sh = nh; }
    }
    const scale = Math.min(1, o.maxSide / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    const sx = Math.round((bmp.width - sw) / 2);
    const sy = Math.round((bmp.height - sh) / 2);
    const cv = document.createElement('canvas');
    cv.width = dw; cv.height = dh;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, dw, dh);
    if (bmp.close) bmp.close();
    return cv.toDataURL(o.type, o.quality);
  }

  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('读取文件失败'));
      r.readAsDataURL(file);
    });
  }

  function downloadDataURL(dataURL, filename) {
    const a = document.createElement('a');
    a.href = dataURL;
    a.download = filename || '玄机阁.png';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 100);
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function bindSeg(root, onChange) {
    const btns = $$('button', root);
    btns.forEach(b => b.addEventListener('click', () => {
      btns.forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      if (onChange) onChange(b.dataset.val, b);
    }));
  }

  function segVal(root) {
    const on = $('button.on', root);
    return on ? on.dataset.val : null;
  }

  global.XJG = {
    $, $$, esc, toast, store, compressImage, fileToDataURL,
    downloadDataURL, todayStr, pad, bindSeg, segVal, setRoot, scopeTo
  };
})(window);
