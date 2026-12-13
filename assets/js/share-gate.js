/* 分享获次数：无条件可用 1 次，之后每分享 1 次 = 1 次使用；会员不限次数。
 * 注意：纯静态站无后端校验，为客户端荣誉制，仅作产品限制，非安全边界。
 * 派发 'share:granted' 事件，调用方可监听以自动重试被拦截的操作。 */
(function (global) {
  'use strict';
  if (global.ShareGate) return;   // 幂等：重复加载直接返回

  var KEY = 'qigua_share_v1';
  var consumed = 0;   // 已扣减、待结算的次数（失败时退还，避免负数）

  function read() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY)) || {};
      if (typeof o.b !== 'number') o.b = 0;
      if (!o.given) {
        o.b = Math.max(o.b, 1);   // 首次访问无条件送 1 次
        o.given = true;
        write(o);
      }
      return o;
    } catch (e) { return { b: 1, given: true }; }
  }
  function write(o) {
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }

  function isVip() {
    // 玄机阁模块走 window.Ent.isVip；起个卦主页走全局 isVip()（ent.js 仅在挂载玄机阁时加载）
    if (global.Ent && typeof global.Ent.isVip === 'function') return !!global.Ent.isVip();
    if (typeof global.isVip === 'function') return !!global.isVip();
    return false;
  }

  function balance() {
    if (isVip()) return Infinity;
    return Math.max(0, read().b);
  }

  /* 尝试扣减 1 次。会员永远成功；余额不足返回 false */
  function tryUse() {
    if (isVip()) return true;
    var o = read();
    if (o.b <= 0) return false;
    o.b -= 1; consumed += 1; write(o);
    return true;
  }

  /* 失败退还 1 次（仅退还本次会话内已扣减的部分） */
  function refund() {
    if (isVip()) return;
    if (consumed <= 0) return;
    var o = read();
    o.b += 1; consumed -= 1; write(o);
  }

  /* 分享成功后调用：+1 次，并派发事件 */
  function grant(n) {
    if (isVip()) return;
    var o = read();
    o.b += (n || 1); write(o);
    global.dispatchEvent(new CustomEvent('share:granted'));
  }

  /* ---------- 分享弹窗 ---------- */
  var mask = null;

  function toast(msg) {
    if (typeof global.toast === 'function') { global.toast(msg); return; }
    if (global.XJG && typeof global.XJG.toast === 'function') { global.XJG.toast(msg); }
  }

  function shareToken() {
    var s = '', chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (var i = 0; i < 8; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }
  function shareUrl() {
    var base = (global.location.origin + global.location.pathname).replace(/\/+$/, '');
    return base + '/?ref=' + shareToken();
  }

  function ensureStyle() {
    if (document.getElementById('sharegate-style')) return;
    var s = document.createElement('style');
    s.id = 'sharegate-style';
    s.textContent =
      '.sharegate-mask{position:fixed;inset:0;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;z-index:9999;padding:18px}' +
      '.sharegate{width:100%;max-width:360px;background:#14171d;border:1px solid rgba(217,178,106,.35);border-radius:14px;padding:22px;box-shadow:0 12px 40px rgba(0,0,0,.5)}' +
      '.sharegate h3{margin:0 0 6px;font-size:18px;color:#e9c87a}' +
      '.sharegate p{margin:6px 0;font-size:13px;line-height:1.7;color:#aeb4bd}' +
      '.sharegate .btns{display:flex;gap:10px;margin-top:16px;flex-wrap:wrap}' +
      '.sharegate .btn{flex:1;min-width:130px}' +
      '.sharegate .bal{margin-top:12px;padding:10px;border-radius:10px;background:rgba(217,178,106,.08);border:1px solid rgba(217,178,106,.2);text-align:center;font-size:13px;color:#e9c87a}' +
      '.sharegate .close{float:right;cursor:pointer;color:#8a8f99;font-size:18px;line-height:1;margin-top:-4px}' +
      '.sharegate .foot{margin-top:14px;font-size:11px;color:#6f7680;text-align:center}' +
      '.sharegate .foot a{color:#8a8f99;text-decoration:underline}';
    document.head.appendChild(s);
  }

  function updateBalanceText() {
    if (!mask) return;
    var el = mask.querySelector('#sgBal');
    if (!el) return;
    var b = balance();
    el.textContent = b === Infinity ? '会员不限次数' : ('当前剩余 ' + b + ' 次解读');
  }

  function build() {
    ensureStyle();
    mask = document.createElement('div');
    mask.className = 'sharegate-mask';
    mask.innerHTML =
      '<div class="sharegate">' +
      '  <span class="close" id="sgClose">×</span>' +
      '  <h3>分享即可继续解读</h3>' +
      '  <p id="sgReason">已用完本次解读次数。把「起个卦」分享给好友或群聊，即可获得 1 次新的解读机会。</p>' +
      '  <div class="btns">' +
      '    <button class="btn gold" id="sgShare" type="button">分享给好友 / 群聊</button>' +
      '    <button class="btn" id="sgCopy" type="button">复制链接去分享</button>' +
      '  </div>' +
      '  <div class="bal" id="sgBal">当前剩余 0 次解读</div>' +
      '  <p class="foot">分享 1 次 = 1 次解读 · <a href="javascript:;" id="sgRedeem">我有激活码</a></p>' +
      '</div>';
    document.body.appendChild(mask);

    mask.querySelector('#sgClose').addEventListener('click', hide);
    mask.addEventListener('click', function (e) { if (e.target === mask) hide(); });

    mask.querySelector('#sgShare').addEventListener('click', function () {
      var url = shareUrl();
      var data = { title: '起个卦 · 易经塔罗奇门玄学工具', text: '我在用「起个卦」起卦占卜，分享给你试试：', url: url };
      if (global.navigator && global.navigator.share) {
        global.navigator.share(data).then(onGranted).catch(function () { onGranted(); });
      } else {
        copyThenGrant(url);
      }
    });
    mask.querySelector('#sgCopy').addEventListener('click', function () {
      copyThenGrant(shareUrl());
    });
    mask.querySelector('#sgRedeem').addEventListener('click', function () {
      hide();
      if (typeof global.openPay === 'function') global.openPay('A');
    });
  }

  function copyThenGrant(url) {
    function done() { onGranted(); }
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(url).then(function () {
        toast('链接已复制，去粘贴分享吧 +1 次');
        done();
      }, function () { fallbackCopy(url); done(); });
    } else {
      fallbackCopy(url); done();
    }
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      toast('链接已复制，去粘贴分享吧 +1 次');
    } catch (e) {
      toast('请手动复制下方链接分享：' + text);
    }
  }

  function onGranted() {
    grant(1);
    updateBalanceText();
    toast('已获得 1 次解读');
    hide();
  }

  function show(reason) {
    if (isVip()) return;
    if (!mask) build();
    if (reason) mask.querySelector('#sgReason').textContent = reason;
    updateBalanceText();
    mask.style.display = 'flex';
  }
  function hide() { if (mask) mask.style.display = 'none'; }

  global.ShareGate = {
    balance: balance, tryUse: tryUse, refund: refund, grant: grant,
    showShare: show, hide: hide
  };
})(window);
