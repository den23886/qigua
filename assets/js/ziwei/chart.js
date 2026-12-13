/* 紫微斗数 · 盘面构建 */
(function (global) {
  'use strict';
  const { esc } = global.XJG;

  const BR_ORDER = ['寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'];
  const BR_CLASS = {
    '寅': 'yin', '卯': 'mao', '辰': 'chen', '巳': 'si', '午': 'wu', '未': 'wei',
    '申': 'shen', '酉': 'you', '戌': 'xu', '亥': 'hai', '子': 'zi', '丑': 'chou'
  };
  const MU_CLASS = { '禄': '', '权': 'quan', '科': 'ke', '忌': 'ji' };

  const MINOR_LIMIT = 10;
  /* 关键小星优先落位：禄马、四煞、空劫、六吉，其余杂曜靠后 */
  const MINOR_FIRST = ['禄存', '天马', '擎羊', '陀罗', '火星', '铃星', '地空', '地劫',
                       '左辅', '右弼', '文昌', '文曲', '天魁', '天钺'];
  function orderMinor(list) {
    const rank = s => { const i = MINOR_FIRST.indexOf(s.name); return i < 0 ? 99 : i; };
    return list.slice().sort((a, b) => rank(a) - rank(b));
  }

  function starHTML(s, isMain) {
    const mu = s.mutagen
      ? '<span class="mu ' + (MU_CLASS[s.mutagen] || '') + '">' + esc(s.mutagen) + '</span>'
      : '';
    const br = s.brightness ? '<span class="br">' + esc(s.brightness) + '</span>' : '';
    return '<span class="st' + (isMain ? ' main' : '') + '">' + esc(s.name) + br + mu + '</span>';
  }

  function palaceHTML(p, idx, hi) {
    const major = (p.majorStars || []).map(s => starHTML(s, true)).join('');
    const minor = orderMinor(p.minorStars || []).slice(0, MINOR_LIMIT).map(s => starHTML(s, false)).join('');
    const range = p.decadal && p.decadal.range ? p.decadal.range : null;
    const badge = p.isBodyPalace ? '<span class="zw-badge">身</span>' : '';
    let cls = 'zw-cell ' + (BR_CLASS[p.earthlyBranch] || '');
    if (hi && hi.decadal === idx && hi.yearly === idx) cls += ' is-da-year';
    else {
      if (hi && hi.decadal === idx) cls += ' is-da';
      if (hi && hi.yearly === idx) cls += ' is-year';
    }
    return '<div class="' + cls + '">' +
      '<div class="ph"><b>' + esc(p.name) + '</b><em>' + esc(p.heavenlyStem + p.earthlyBranch) + '</em></div>' +
      '<div class="zw-stars">' + major + '</div>' +
      (minor ? '<div class="zw-stars minor">' + minor + '</div>' : '') +
      (range ? '<div class="zw-dec">大限 ' + range[0] + '-' + range[1] + '</div>' : '') +
      badge +
      '</div>';
  }

  function fourLegend(palaces) {
    const items = [];
    palaces.forEach(p => {
      (p.majorStars || []).concat(p.minorStars || []).forEach(s => {
        if (s.mutagen) {
          items.push('<i class="' + (MU_CLASS[s.mutagen] || '') + '">' + esc(s.name) + '化' + esc(s.mutagen) + '</i>');
        }
      });
    });
    return items.join('');
  }

  /**
   * a: iztro astrolabe
   * opts: { year: number, mode: 'origin'|'decadal'|'yearly' }
   */
  function buildChart(a, opts) {
    const o = opts || {};
    const palaces = a.palaces || [];
    let h = null;
    try {
      h = a.horoscope((o.year || new Date().getFullYear()) + '-06-15');
    } catch (e) { h = null; }

    const indexOf = {};
    palaces.forEach((p, i) => { indexOf[p.earthlyBranch] = i; });

    const all = BR_ORDER.map(br => {
      const i = indexOf[br];
      return i == null ? '' : palaceHTML(palaces[i], i, o.mode === 'origin' ? null : {
        decadal: h ? h.decadal.index : -1,
        yearly: h ? h.yearly.index : -1
      });
    });

    const center =
      '<div class="zw-center">' +
      '  <div class="zw-title">紫 微 命 盘</div>' +
      '  <div class="zw-sub">' + esc(a.gender + ' · ' + a.solarDate + ' ' + a.time) + '</div>' +
      '  <div class="zw-meta">' +
      '    <div><span>农历</span> <b>' + esc(a.lunarDate) + '</b></div>' +
      '    <div><span>干支</span> <b>' + esc(a.chineseDate) + '</b></div>' +
      '    <div><span>五行局</span> <b>' + esc(a.fiveElementsClass) + '</b></div>' +
      '    <div><span>命主</span> <b>' + esc(a.soul) + '</b></div>' +
      '    <div><span>身主</span> <b>' + esc(a.body) + '</b></div>' +
      '    <div><span>生肖</span> <b>' + esc(a.zodiac || '') + '</b></div>' +
      '  </div>' +
      '  <div class="zw-four">' + fourLegend(palaces) + '</div>' +
      '  <div class="zw-period no-shot">' +
      '    <button type="button" data-mode="origin" class="' + (o.mode === 'origin' ? 'on' : '') + '">本命</button>' +
      '    <button type="button" data-mode="decadal" class="' + (o.mode === 'decadal' ? 'on' : '') + '">大限</button>' +
      '    <button type="button" data-mode="yearly" class="' + (o.mode === 'yearly' ? 'on' : '') + '">流年</button>' +
      '  </div>' +
      '</div>';

    // 每个宫格带自己的 grid-area，DOM 顺序不影响落位
    const html = '<div class="zw-board">' + all.join('') + center + '</div>';

    return { html, horoscope: h };
  }

  /* 精简盘面数据给 AI */
  function buildData(a, h, focusYear) {
    const palaces = (a.palaces || []).map(p => ({
      name: p.name,
      gan: p.heavenlyStem,
      zhi: p.earthlyBranch,
      body: !!p.isBodyPalace,
      major: (p.majorStars || []).map(s => ({ n: s.name, b: s.brightness || '', m: s.mutagen || '' })),
      minor: (p.minorStars || []).map(s => ({ n: s.name, m: s.mutagen || '' })),
      decadal: p.decadal && p.decadal.range ? p.decadal.range : null
    }));
    const data = {
      gender: a.gender,
      solar: a.solarDate,
      lunar: a.lunarDate,
      ganzhi: a.chineseDate,
      time: a.time,
      fiveElementsClass: a.fiveElementsClass,
      soul: a.soul,
      body: a.body,
      palaces
    };
    if (focusYear) data.focusYear = Number(focusYear);
    if (h) {
      data.horoscope = {
        decadal: {
          gan: h.decadal.heavenlyStem,
          zhi: h.decadal.earthlyBranch,
          index: h.decadal.index,
          palaceNames: h.decadal.palaceNames,
          mutagen: h.decadal.mutagen
        },
        yearly: {
          year: focusYear ? Number(focusYear) : undefined,
          gan: h.yearly.heavenlyStem,
          zhi: h.yearly.earthlyBranch,
          index: h.yearly.index,
          palaceNames: h.yearly.palaceNames,
          mutagen: h.yearly.mutagen
        }
      };
    }
    return data;
  }

  global.XJG.ziweiChart = { buildChart, buildData, BR_ORDER, BR_CLASS };
})(window);
