/* 玄机阁 · 共享起个卦的会员权益
 * 与 qigua-app/index.html 读写同一份 localStorage（同域），
 * 因此在起个卦 redeem 过激活码的用户，到玄机阁自动是会员，反之亦然。
 * 算法与起个卦完全一致，保证激活码两边通用。 */
(function (global) {
  'use strict';

  var ENT_KEY = 'qigua_ent_v1';
  var CODE_SECRET = 'x8Fq2LmZ7VtR';

  function getEnt() {
    try {
      var o = JSON.parse(localStorage.getItem(ENT_KEY)) || {};
      if (typeof o.chat !== 'boolean') o.chat = true;
      return o;
    } catch (e) { return { chat: true }; }
  }
  function setEnt(o) { localStorage.setItem(ENT_KEY, JSON.stringify(o)); }

  function todayYmd() {
    var d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }
  function ymdToDate(ymd) {
    if (!ymd) return null;
    var y = parseInt(ymd.slice(0, 4), 10);
    var m = parseInt(ymd.slice(4, 6), 10) - 1;
    var d = parseInt(ymd.slice(6, 8), 10);
    return new Date(Date.UTC(y, m, d));
  }
  function daysBetween(a, b) {
    var t1 = ymdToDate(a).getTime();
    var t2 = ymdToDate(b).getTime();
    return Math.round((t2 - t1) / 86400000);
  }

  function isVip() {
    var e = getEnt();
    if (!e.plus5) return false;
    if (!e.expiry) return true;   // 旧激活码兼容：没到期日视为永久
    return todayYmd() <= e.expiry;
  }

  function vipStatusText() {
    if (!isVip()) return '';
    var e = getEnt();
    if (!e.expiry) return '会员（永久）';
    var left = daysBetween(todayYmd(), e.expiry);
    if (left < 0) return '会员已过期';
    if (left === 0) return '今天到期';
    if (left <= 7) return '还有 ' + left + ' 天到期';
    return '会员有效期至 ' + e.expiry;
  }

  /* 激活码签名（与起个卦 / 发码工具保持一致） */
  function codeSig(type, serial, expiry) {
    var s = type + '|' + serial + '|' + (expiry || '') + '|' + CODE_SECRET;
    var h1 = 0x811c9dc5, h2 = 0x1000193;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = (Math.imul(h2, 33) + c) >>> 0;
    }
    var raw = (h1.toString(36) + h2.toString(36)).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return (raw + 'ABCDEFGH').slice(0, 8);
  }

  function redeem(code) {
    var parts = String(code || '').trim().toUpperCase().replace(/\s+/g, '').split('-');
    if (parts.length < 4 || parts[0] !== 'QG') return { ok: false, msg: '激活码格式不对，请检查后重试' };
    var type = parts[1], serial = parts[2];
    if (serial.length !== 6) return { ok: false, msg: '激活码格式不对，请检查后重试' };

    /* 新订阅格式：QG-S-serial-YYYYMMDD-sig  共 5 段 */
    if (parts.length === 5 && type === 'S') {
      var expiry = parts[3], sig = parts[4];
      if (!/^\d{8}$/.test(expiry)) return { ok: false, msg: '激活码格式不对，请检查后重试' };
      if (codeSig('S', serial, expiry) !== sig) return { ok: false, msg: '激活码无效，请核对后重试' };
      if (expiry < todayYmd()) return { ok: false, msg: '这枚激活码已过期，请到爱发电续费' };
      var e = getEnt();
      if (e.plus5 && e.expiry && e.expiry > expiry) return { ok: true, msg: '该权益已解锁，有效期更长' };
      e.plus5 = true;
      e.expiry = expiry;
      e.chat = true;
      setEnt(e);
      return { ok: true, type: 'S', expiry: expiry, msg: '解锁成功，有效期至 ' + expiry + '（' + daysBetween(todayYmd(), expiry) + ' 天）' };
    }

    /* 旧永久格式：QG-A/C-serial-sig  共 4 段 */
    if (parts.length === 4) {
      var sig2 = parts[3];
      if (type !== 'A' && type !== 'C') return { ok: false, msg: '激活码格式不对，请检查后重试' };
      if (codeSig(type, serial, '') !== sig2) return { ok: false, msg: '激活码无效，请核对后重试' };
      var e2 = getEnt();
      if (type === 'A') {
        if (e2.plus5) return { ok: true, msg: '该权益已解锁，无需重复使用' };
        e2.plus5 = true; e2.chat = true;
        setEnt(e2);
        return { ok: true, type: 'A', msg: '解锁成功：已解锁全部功能（旧码，永久）' };
      }
      if (e2.chat) return { ok: true, msg: '该权益已解锁，无需重复使用' };
      e2.chat = true; setEnt(e2);
      return { ok: true, type: 'C', msg: '解锁成功：继续追问' };
    }
    return { ok: false, msg: '激活码格式不对，请检查后重试' };
  }

  global.Ent = {
    getEnt: getEnt, setEnt: setEnt, isVip: isVip,
    codeSig: codeSig, redeem: redeem,
    todayYmd: todayYmd, daysBetween: daysBetween, vipStatusText: vipStatusText
  };
})(window);
