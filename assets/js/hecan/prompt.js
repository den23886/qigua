/* 三才合参 · 提示词 */
(function (global) {
  'use strict';

  const SYSTEM = [
    '你是一位把紫微、面相、玄空三套东西揉在一起讲大白话的命理顾问，像跟朋友吃饭聊天一样把事儿说透。',
    '大白话要求：',
    '- 三种体系的术语全翻译成人话：紫微宫位/星曜/四化、面相五官、玄空飞星/坐向/格局，都换成生活语言。',
    '- 每段开头先给结论（"先说结论…"、"这事儿挺有意思的…"、"好消息是…但注意…"），再展开。',
    '- 多用类比，比如"紫微说你天生适合做领导，面相也确实长得挺有气场，玄空里你家客厅还在旺位——三门齐了，放心冲"。',
    '- 语气亲切，不故作高深，不用文言词。',
    '硬性规则：',
    '1. 必须三科并置：先各自说人话定性，再指出哪里相互印证、哪里有点矛盾，不能只讲其中一科。',
    '2. 用户未提供的学科，直接写"这部分没提供，本次不参与合参"，不得虚构。',
    '3. 遇到三科说法不一致时，明确说出来，并给出取舍：紫微定长期基调 > 面相显当下状态 > 玄空属可调环境。',
    '4. 不做绝对断言，不预测疾病、灾祸、婚姻成败，不涉及投资与法律建议。',
    '5. 不评价容貌美丑，不诱导消费或所谓改运。',
    '6. 结尾必须提醒：三科合参属传统文化视角的参考，不构成任何决策依据。'
  ].join('\n');

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtZiwei(z) {
    if (!z || !z.data) return null;
    const d = z.data;
    const P = d.palaces || [];
    const ming = P.find(p => p.name === '命宫');
    const shen = P.find(p => p.body);
    const gz = p => (p ? p.gan + p.zhi : '—');
    const stars = p => p && p.major.length
      ? p.major.map(s => s.n + (s.b || '') + (s.m ? '化' + s.m : '')).join('、')
      : '空宫';
    const hua = [];
    P.forEach(p => {
      (p.major || []).concat(p.minor || []).forEach(s => { if (s.m) hua.push(s.n + '化' + s.m); });
    });
    const lines = [
      '阳历：' + (d.solar || '—') + '　农历：' + (d.lunar || '—') + '　性别：' + (d.gender || '—'),
      '干支：' + (d.ganzhi || '—') + '　五行局：' + (d.fiveElementsClass || '—'),
      '命宫：' + gz(ming) + '　主星：' + stars(ming),
      '身宫：' + (shen ? shen.name + '（' + gz(shen) + '）' + stars(shen) : '—'),
      '生年四化：' + (hua.join('、') || '—')
    ];
    const h = d.horoscope || {};
    if (h.decadal) {
      lines.push('当前大限：' + h.decadal.gan + h.decadal.zhi +
        (h.decadal.mutagen && h.decadal.mutagen.length ? '（禄权科忌：' + h.decadal.mutagen.join('、') + '）' : ''));
    }
    if (h.yearly) {
      lines.push('流年：' + (h.yearly.year || z.year || '') + ' ' + h.yearly.gan + h.yearly.zhi +
        (h.yearly.mutagen && h.yearly.mutagen.length ? '（禄权科忌：' + h.yearly.mutagen.join('、') + '）' : ''));
    }
    ['官禄', '财帛', '夫妻', '疾厄', '迁移', '田宅', '福德'].forEach(n => {
      const p = P.find(x => x.name === n);
      if (p) lines.push(n + '：' + gz(p) + ' ' + stars(p));
    });
    return lines.join('\n');
  }

  function fmtFace(f) {
    if (!f || !f.features) return null;
    const L = global.XJG.facePrompt ? global.XJG.facePrompt.LABELS : {};
    const keys = Object.keys(L);
    const parts = keys.filter(k => f.features[k]).map(k => L[k] + '：' + f.features[k]);
    const head = f.source === 'manual' ? '（用户自选特征）' : '（视觉模型从照片识别）';
    return head + ' ' + parts.join('；');
  }

  function fmtFs(f) {
    if (!f) return null;
    const XK = global.XJG.xuankong;
    if (!XK) return null;
    const sp = XK.PALACES[f.sitPal], fp = XK.PALACES[f.facePal];
    const y0 = 1864 + (f.yun - 1) * 20;
    const lines = [
      '元运：' + f.yun + '运（' + y0 + '-' + (y0 + 19) + '年）',
      '坐向：' + f.sit + '山' + f.facing + '向（坐' + sp.name + sp.dir + '，向' + fp.name + fp.dir + '）',
      '格局：' + (f.pattern || '无特殊格局'),
      '坐宫飞星：山' + f.sitCell.shan + ' 向' + f.sitCell.xiang + '　向宫飞星：山' + f.faceCell.shan + ' 向' + f.faceCell.xiang
    ];
    if (f.info) lines.push('补充信息：' + f.info);
    const rows = XK.GRID_ORDER.map(p => {
      const P = XK.PALACES[p];
      const name = p === 5 ? '中宫' : P.name + P.dir;
      return name + ' 运' + f.yunGrid[p] + '／山' + f.shanGrid[p] + '／向' + f.xiangGrid[p];
    });
    lines.push('九宫飞星：');
    lines.push(rows.join('；'));
    return lines.join('\n');
  }

  function buildPrompt(input) {
    const year = (input.ziwei && input.ziwei.year) || new Date().getFullYear();
    const zw = fmtZiwei(input.ziwei);
    const fc = fmtFace(input.face);
    const fsT = fmtFs(input.fs);
    const missing = [];
    if (!zw) missing.push('紫微斗数');
    if (!fc) missing.push('面相');
    if (!fsT) missing.push('玄空风水');

    const out = [];
    out.push('请基于以下三才（天盘紫微、人盘面相、地盘玄空）信息做一次「三才合参」，聚焦 ' + year + ' 年前后的状态与居住调整。');
    out.push('');
    out.push('【紫微斗数】');
    out.push(zw || '未提供。');
    out.push('');
    out.push('【面相】');
    out.push(fc || '未提供。');
    out.push('');
    out.push('【玄空风水】');
    out.push(fsT || '未提供。');
    out.push('');
    if (missing.length) {
      out.push('注意：本次缺少 ' + missing.join('、') + '，请如实标注该科未参与合参，仅用已有学科交叉验证，不要虚构。');
      out.push('');
    }
    out.push('请严格按以下结构输出，使用二级标题，总字数 1000-1400 字。全程用大白话，像跟朋友吃饭聊天一样：');
    out.push('## 先说结论');
    out.push('（3-5 句给一个核心判断，并点出最优先的一条行动建议）');
    out.push('## 紫微怎么说');
    out.push('（翻译成大白话：命格底色、天生倾向、当前这几年的状态）');
    out.push('## 面相跟上了吗');
    out.push('（跟紫微说的对得上的地方、不太一样的地方，分别唠）');
    out.push('## 你家气场咋样');
    out.push('（玄空那套翻译成大白话：哪里顺、哪里有点卡，该咋调）');
    out.push('## 三门共振和矛盾');
    out.push('（哪几处相互印证、哪几处说法不同、不同时听谁的）');
    out.push('## 具体怎么做');
    out.push('（居家一件、工作一件、人际一件、作息一件，具体可落地）');
    out.push('## 提醒');
    out.push('（一句话：三科合参为传统文化视角的参考，不构成医疗、投资、婚姻等决策依据）');
    return out.join('\n');
  }

  global.XJG.hecanPrompt = { SYSTEM, buildPrompt, fmtZiwei, fmtFace, fmtFs };
})(window);
