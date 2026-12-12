/* 户型图 + 九宫叠加 */
(function (global) {
  'use strict';
  const { esc } = global.XJG;
  const XK = global.XJG.xuankong;

  function createOverlay(stage, opts) {
    const o = opts || {};
    stage.innerHTML =
      '<img class="fs-img" alt="户型图" />' +
      '<div class="fs-grid"></div>';
    const img = stage.querySelector('.fs-img');
    const grid = stage.querySelector('.fs-grid');

    const state = {
      img: null,
      grid: { x: 0.5, y: 0.5, scale: 0.72, rotation: 0, opacity: 0.85, locked: false },
      cells: []
    };

    function render() {
      if (!stage.isConnected) return;   // 视图已被卸载，忽略残留的 resize 回调
      const s = state.grid;
      const rect = stage.getBoundingClientRect();
      const size = Math.max(40, rect.width * s.scale);
      grid.style.width = size + 'px';
      grid.style.height = size + 'px';
      grid.style.left = (s.x * 100) + '%';
      grid.style.top = (s.y * 100) + '%';
      grid.style.transform = 'translate(-50%,-50%) rotate(' + s.rotation + 'deg)';
      grid.style.opacity = String(s.opacity);
      if (typeof o.onChange === 'function') o.onChange(getGrid());
    }

    function getGrid() {
      return Object.assign({}, state.grid);
    }

    function setGrid(g) {
      Object.assign(state.grid, g || {});
      render();
    }

    function setImage(src) {
      state.img = src;
      img.src = src;
      grid.classList.remove('hidden');
      return new Promise(resolve => {
        if (img.complete) { render(); resolve(); }
        else img.onload = () => { render(); resolve(); };
      });
    }

    function setChart(result) {
      state.cells = XK.GRID_ORDER.map(p => ({
        p,
        palace: XK.PALACES[p],
        yun: result.yunGrid[p],
        shan: result.shanGrid[p],
        xiang: result.xiangGrid[p]
      }));
      renderCells();
      render();
    }

    function renderCells() {
      if (!state.cells.length) { grid.innerHTML = ''; return; }
      grid.innerHTML = state.cells.map(c => {
        const isCenter = c.p === 5;
        if (isCenter) {
          return '<div class="c">' +
            '<span class="lb">中宫</span>' +
            '<span class="nums">运<b>' + c.yun + '</b> 山<b>' + c.shan + '</b> 向<b>' + c.xiang + '</b></span>' +
            '</div>';
        }
        return '<div class="c">' +
          '<span class="lb">' + esc(c.palace.name) + ' ' + esc(c.palace.dir) + '</span>' +
          '<span class="nums">运<b>' + c.yun + '</b> 山<b>' + c.shan + '</b> 向<b>' + c.xiang + '</b></span>' +
          '</div>';
      }).join('');
    }

    /* ---------- 手势 ---------- */
    let pointers = {};
    let dragStart = null;
    let pinchStart = null;

    function pos(e) {
      const r = stage.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    }

    stage.addEventListener('pointerdown', e => {
      if (state.grid.locked) return;
      stage.setPointerCapture(e.pointerId);
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      const ids = Object.keys(pointers);
      if (ids.length === 1) {
        dragStart = { px: pointers[ids[0]].x, py: pointers[ids[0]].y, gx: state.grid.x, gy: state.grid.y };
        pinchStart = null;
      } else if (ids.length === 2) {
        const a = pointers[ids[0]], b = pointers[ids[1]];
        pinchStart = {
          d: Math.hypot(a.x - b.x, a.y - b.y),
          ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI,
          scale: state.grid.scale,
          rotation: state.grid.rotation
        };
        dragStart = null;
      }
    });

    stage.addEventListener('pointermove', e => {
      if (!pointers[e.pointerId] || state.grid.locked) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      const ids = Object.keys(pointers);
      const rect = stage.getBoundingClientRect();
      if (ids.length === 1 && dragStart) {
        const dx = (e.clientX - dragStart.px) / rect.width;
        const dy = (e.clientY - dragStart.py) / rect.height;
        state.grid.x = Math.max(0, Math.min(1, dragStart.gx + dx));
        state.grid.y = Math.max(0, Math.min(1, dragStart.gy + dy));
        render();
      } else if (ids.length === 2 && pinchStart) {
        const a = pointers[ids[0]], b = pointers[ids[1]];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
        state.grid.scale = Math.max(0.25, Math.min(1.6, pinchStart.scale * (d / (pinchStart.d || 1))));
        state.grid.rotation = pinchStart.rotation + (ang - pinchStart.ang);
        render();
      }
    });

    function endPointer(e) {
      delete pointers[e.pointerId];
      if (Object.keys(pointers).length < 2) pinchStart = null;
      if (Object.keys(pointers).length === 0) dragStart = null;
    }
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);

    /* ---------- 导出合成 ---------- */
    function compose(scaleFactor) {
      const k = scaleFactor || 2;
      const rect = stage.getBoundingClientRect();
      const cv = document.createElement('canvas');
      cv.width = Math.round(rect.width * k);
      cv.height = Math.round(rect.height * k);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#0b0e13';
      ctx.fillRect(0, 0, cv.width, cv.height);

      if (img.naturalWidth) {
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
      }

      const s = state.grid;
      const size = rect.width * s.scale * k;
      const cx = s.x * cv.width;
      const cy = s.y * cv.height;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.rotation * Math.PI / 180);
      ctx.globalAlpha = s.opacity;
      const cell = size / 3;
      const cells = state.cells;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const idx = r * 3 + c;
          const data = cells[idx];
          const x = -size / 2 + c * cell;
          const y = -size / 2 + r * cell;
          ctx.fillStyle = 'rgba(13,16,21,.36)';
          ctx.fillRect(x, y, cell, cell);
          ctx.strokeStyle = 'rgba(217,178,106,.75)';
          ctx.lineWidth = k;
          ctx.strokeRect(x, y, cell, cell);
          if (data) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#f0d9a6';
            ctx.font = Math.round(cell * 0.13) + 'px "Songti SC",serif';
            const label = data.p === 5 ? '中宫' : (data.palace.name + ' ' + data.palace.dir);
            ctx.fillText(label, x + cell / 2, y + cell * 0.3);
            ctx.fillStyle = '#ffffff';
            ctx.font = Math.round(cell * 0.15) + 'px sans-serif';
            ctx.fillText('山' + data.shan + ' 向' + data.xiang, x + cell / 2, y + cell * 0.55);
            ctx.fillStyle = '#8a8f99';
            ctx.font = Math.round(cell * 0.11) + 'px sans-serif';
            ctx.fillText('运' + data.yun, x + cell / 2, y + cell * 0.76);
          }
        }
      }
      ctx.restore();
      return cv;
    }

    window.addEventListener('resize', render);

    return {
      setImage, setChart, getGrid, setGrid, render, compose,
      state,
      showGrid(show) { grid.style.display = show ? '' : 'none'; }
    };
  }

  global.XJG.fsOverlay = createOverlay;
})(window);
