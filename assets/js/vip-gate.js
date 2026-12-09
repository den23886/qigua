/* 玄机阁 · 会员解锁浮层
 * 非会员触发 AI 解读 / 三盘合参时弹出，支持去爱发电订阅或粘贴激活码 redeem。
 * redeem 成功后派发 'vip:unlocked' 事件，页面可监听以自动重试。 */
(function (global) {
  'use strict';
  var MEMBER_URL = 'https://afdian.com/a/qigua-tool';
  var mask = null;

  function toast(msg) { if (global.XJG && global.XJG.toast) global.XJG.toast(msg); }

  function ensureStyle() {
    if (document.getElementById('vipgate-style')) return;
    var s = document.createElement('style');
    s.id = 'vipgate-style';
    s.textContent =
      '.vipgate-mask{position:fixed;inset:0;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;z-index:9999;padding:18px}' +
      '.vipgate{width:100%;max-width:360px;background:#14171d;border:1px solid rgba(217,178,106,.35);border-radius:14px;padding:22px;box-shadow:0 12px 40px rgba(0,0,0,.5)}' +
      '.vipgate h3{margin:0 0 6px;font-size:18px;color:#e9c87a}' +
      '.vipgate p{margin:6px 0;font-size:13px;line-height:1.7;color:#aeb4bd}' +
      '.vipgate .btns{display:flex;gap:10px;margin-top:16px;flex-wrap:wrap}' +
      '.vipgate .btn{flex:1;min-width:120px}' +
      '.vipgate .code-row{margin-top:14px;display:none;gap:8px}' +
      '.vipgate .code-row.show{display:flex}' +
      '.vipgate input{flex:1;padding:10px;border-radius:8px;border:1px solid rgba(217,178,106,.3);background:#0d1015;color:#e9c87a;font-size:13px;outline:none}' +
      '.vipgate .close{float:right;cursor:pointer;color:#8a8f99;font-size:18px;line-height:1;margin-top:-4px}' +
      '.vipgate .vip-ok{color:#7fd49a}';
    document.head.appendChild(s);
  }

  function build() {
    ensureStyle();
    mask = document.createElement('div');
    mask.className = 'vipgate-mask';
    mask.innerHTML =
      '<div class="vipgate">' +
      '  <span class="close" id="vgClose">×</span>' +
      '  <h3>会员专享功能</h3>' +
      '  <p id="vgReason">AI 深度解读与三盘合参为会员权益。排盘与特征识别结果可免费查看。</p>' +
      '  <div class="btns">' +
      '    <a class="btn gold" id="vgAfdian" target="_blank" rel="noopener" href="' + MEMBER_URL + '">去爱发电订阅</a>' +
      '    <button class="btn" id="vgHaveCode" type="button">我有激活码</button>' +
      '  </div>' +
      '  <div class="code-row" id="vgCodeRow">' +
      '    <input type="text" id="vgCode" placeholder="QG-S-000001-20270101-XXXXXXXX" autocomplete="off" autocapitalize="characters" />' +
      '    <button class="btn gold sm" id="vgRedeem" type="button">解锁</button>' +
      '  </div>' +
      '  <p style="margin-top:12px;font-size:11px;color:#6f7680">会员在「起个卦」与「玄机阁」通用，已在起个卦解锁过的无需重复购买。</p>' +
      '</div>';
    document.body.appendChild(mask);

    mask.querySelector('#vgClose').addEventListener('click', hide);
    mask.addEventListener('click', function (e) { if (e.target === mask) hide(); });
    mask.querySelector('#vgHaveCode').addEventListener('click', function () {
      mask.querySelector('#vgCodeRow').classList.add('show');
      setTimeout(function () { mask.querySelector('#vgCode').focus(); }, 50);
    });
    mask.querySelector('#vgRedeem').addEventListener('click', doRedeem);
    mask.querySelector('#vgCode').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); doRedeem(); }
    });
  }

  function doRedeem() {
    var input = mask.querySelector('#vgCode');
    var res = global.Ent.redeem(input.value);
    if (!res.ok) { toast(res.msg || '激活失败'); return; }
    toast(res.msg || '解锁成功');
    hide();
    global.dispatchEvent(new CustomEvent('vip:unlocked'));
  }

  function show(reason) {
    if (global.Ent && global.Ent.isVip && global.Ent.isVip()) return;
    if (!mask) build();
    if (reason) mask.querySelector('#vgReason').textContent = reason;
    mask.querySelector('#vgCodeRow').classList.remove('show');
    mask.querySelector('#vgCode').value = '';
    mask.style.display = 'flex';
  }
  function hide() { if (mask) mask.style.display = 'none'; }

  /* require(fn)：会员则执行 fn 并返回 true，否则弹浮层返回 false */
  function require(fn, reason) {
    if (global.Ent && global.Ent.isVip && global.Ent.isVip()) { if (fn) fn(); return true; }
    show(reason); return false;
  }

  global.VipGate = { show: show, hide: hide, require: require };
})(window);
