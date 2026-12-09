/* 玄空飞星 · 沈氏玄空下卦（不含替卦） */
(function (global) {
  'use strict';

  /* 洛书九宫：1 坎、2 坤、3 震、4 巽、5 中、6 乾、7 兑、8 艮、9 离 */
  const PALACES = {
    1: { name: '坎', dir: '北', wx: '水', mountains: ['壬', '子', '癸'] },
    2: { name: '坤', dir: '西南', wx: '土', mountains: ['未', '坤', '申'] },
    3: { name: '震', dir: '东', wx: '木', mountains: ['甲', '卯', '乙'] },
    4: { name: '巽', dir: '东南', wx: '木', mountains: ['辰', '巽', '巳'] },
    5: { name: '中', dir: '中', wx: '土', mountains: [] },
    6: { name: '乾', dir: '西北', wx: '金', mountains: ['戌', '乾', '亥'] },
    7: { name: '兑', dir: '西', wx: '金', mountains: ['庚', '酉', '辛'] },
    8: { name: '艮', dir: '东北', wx: '土', mountains: ['丑', '艮', '寅'] },
    9: { name: '离', dir: '南', wx: '火', mountains: ['丙', '午', '丁'] }
  };

  /* 二十四山，按罗盘顺时针，子 0° 起，每山 15° */
  const MOUNTAINS = ['子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙',
    '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'];

  /* 三元龙 */
  const YUAN = {};
  ['子', '午', '卯', '酉', '乾', '巽', '艮', '坤'].forEach(m => { YUAN[m] = '天'; });
  ['辰', '戌', '丑', '未', '甲', '庚', '丙', '壬'].forEach(m => { YUAN[m] = '地'; });
  ['寅', '申', '巳', '亥', '乙', '辛', '丁', '癸'].forEach(m => { YUAN[m] = '人'; });

  /* 阴阳：阳顺阴逆 */
  const YANG = {};
  ['乾', '巽', '艮', '坤', '甲', '庚', '丙', '壬', '寅', '申', '巳', '亥'].forEach(m => { YANG[m] = true; });

  const MOUNTAIN_PALACE = {};
  Object.keys(PALACES).forEach(p => {
    (PALACES[p].mountains || []).forEach(m => { MOUNTAIN_PALACE[m] = Number(p); });
  });

  const NUM2PALACE = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9 };
  /* 飞星路径：中 → 乾 → 兑 → 艮 → 离 → 坎 → 坤 → 震 → 巽 */
  const FLY_ORDER = [5, 6, 7, 8, 9, 1, 2, 3, 4];
  const GRID_ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6]; // 上排巽离坤 / 中排震中兑 / 下排艮坎乾
  const YUN_STARS = { 1: '一白', 2: '二黑', 3: '三碧', 4: '四绿', 5: '五黄', 6: '六白', 7: '七赤', 8: '八白', 9: '九紫' };

  function mod9(n) {
    const r = ((n - 1) % 9 + 9) % 9;
    return r + 1;
  }

  function yunOfYear(year) {
    return Math.floor((Number(year) - 1864) / 20) % 9 + 1;
  }

  function yunRange(yun) {
    const start = 1864 + (yun - 1) * 20;
    return [start, start + 19];
  }

  function mountainAtDeg(deg) {
    const d = ((Number(deg) % 360) + 360) % 360;
    return MOUNTAINS[Math.floor(d / 15)];
  }

  function opposite(mountain) {
    const i = MOUNTAINS.indexOf(mountain);
    return MOUNTAINS[(i + 12) % 24];
  }

  function fly(n, dir) {
    const g = {};
    FLY_ORDER.forEach((p, i) => { g[p] = mod9(n + i * dir); });
    return g;
  }

  /* 入中数 n 对应宫位中，与 target 同元龙之山的阴阳 */
  function flyDir(n, target) {
    const pal = n === 5 ? 2 : NUM2PALACE[n]; // 五黄寄坤
    const list = PALACES[pal].mountains;
    const same = list.filter(m => YUAN[m] === YUAN[target]);
    const pick = same[0] || list[1] || list[0];
    return YANG[pick] ? 1 : -1;
  }

  /**
   * @param {{year:number, sit:string}} opts sit 为坐山名（二十四山）
   */
  function calc(opts) {
    const year = Number(opts.year);
    const yun = yunOfYear(year);
    const sit = opts.sit;
    if (!MOUNTAIN_PALACE[sit]) throw new Error('坐山无效：' + sit);
    const facing = opposite(sit);

    const yunGrid = fly(yun, 1);
    const sitPal = MOUNTAIN_PALACE[sit];
    const facePal = MOUNTAIN_PALACE[facing];

    const shanN = yunGrid[sitPal];
    const xiangN = yunGrid[facePal];
    const shanGrid = fly(shanN, flyDir(shanN, sit));
    const xiangGrid = fly(xiangN, flyDir(xiangN, facing));

    const sitCell = { shan: shanGrid[sitPal], xiang: xiangGrid[sitPal] };
    const faceCell = { shan: shanGrid[facePal], xiang: xiangGrid[facePal] };
    let pattern = '';
    if (sitCell.shan === yun && sitCell.xiang === yun) pattern = '双星会坐';
    else if (faceCell.shan === yun && faceCell.xiang === yun) pattern = '双星会向';
    else if (sitCell.xiang === yun && faceCell.shan === yun) pattern = '上山下水';
    else if (sitCell.shan === yun && faceCell.xiang === yun) pattern = '到山到向';

    return {
      year, yun, sit, facing, sitPal, facePal,
      yunGrid, shanGrid, xiangGrid, pattern,
      sitCell, faceCell
    };
  }

  function starLevel(star, yun) {
    if (star === yun) return { text: '当旺', cls: 'good' };
    if (star === mod9(yun + 1)) return { text: '生气', cls: 'good' };
    if (star === 5) return { text: '五黄', cls: 'bad' };
    return { text: '', cls: '' };
  }

  const YUN_NAMES = YUN_STARS;

  /* ---------------- 自测 ---------------- */
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function selfTest() {
    const out = [];
    const t = (name, ok, detail) => out.push({ name, ok: !!ok, detail: detail || '' });

    t('元运 2004=8', yunOfYear(2004) === 8);
    t('元运 2023=8', yunOfYear(2023) === 8);
    t('元运 2024=9', yunOfYear(2024) === 9);
    t('元运 1864=1', yunOfYear(1864) === 1);
    t('度数定向 0°=子', mountainAtDeg(0) === '子' && mountainAtDeg(180) === '午' && mountainAtDeg(90) === '卯');

    const r1 = calc({ year: 2010, sit: '子' });
    t('八运子山午向 运盘', eq(r1.yunGrid, { 5: 8, 6: 9, 7: 1, 8: 2, 9: 3, 1: 4, 2: 5, 3: 6, 4: 7 }), JSON.stringify(r1.yunGrid));
    t('八运子山午向 山盘', eq(r1.shanGrid, { 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 1: 9, 2: 1, 3: 2, 4: 3 }), JSON.stringify(r1.shanGrid));
    t('八运子山午向 向盘', eq(r1.xiangGrid, { 5: 3, 6: 2, 7: 1, 8: 9, 9: 8, 1: 7, 2: 6, 3: 5, 4: 4 }), JSON.stringify(r1.xiangGrid));
    t('八运子山午向 双星会向', r1.pattern === '双星会向', r1.pattern);

    const r2 = calc({ year: 2010, sit: '坤' });
    t('八运坤山艮向 上山下水', r2.pattern === '上山下水', r2.pattern);
    t('八运坤山艮向 宫位', r2.sitCell.shan === 2 && r2.sitCell.xiang === 8 && r2.faceCell.shan === 8 && r2.faceCell.xiang === 5,
      JSON.stringify([r2.sitCell, r2.faceCell]));

    const r3 = calc({ year: 2010, sit: '壬' });
    const r3ok = r3.shanGrid[4] === 5 && r3.xiangGrid[4] === 2 &&
      r3.shanGrid[9] === 9 && r3.xiangGrid[9] === 7 &&
      r3.shanGrid[2] === 7 && r3.xiangGrid[2] === 9 &&
      r3.shanGrid[1] === 8 && r3.xiangGrid[1] === 8;
    t('八运壬山丙向 宫位', r3ok, JSON.stringify({ shan: r3.shanGrid, xiang: r3.xiangGrid }));

    // 全 24 山性质
    let propOk = true, propDetail = '';
    MOUNTAINS.forEach(sit => {
      const r = calc({ year: 2010, sit });
      [r.yunGrid, r.shanGrid, r.xiangGrid].forEach((g, k) => {
        const nums = Object.keys(g).map(x => g[x]).sort();
        const sum = nums.reduce((a, b) => a + b, 0);
        if (!eq(nums, [1, 2, 3, 4, 5, 6, 7, 8, 9]) || sum !== 45) {
          propOk = false;
          propDetail = sit + ' 第' + (k + 1) + '盘异常';
        }
      });
      if (r.yunGrid[5] !== 8) { propOk = false; propDetail = sit + ' 运盘中宫不是 8'; }
    });
    t('24 山 · 每盘 1-9 齐全且和 45', propOk, propDetail);

    return out;
  }

  global.XJG = global.XJG || {};
  global.XJG.xuankong = {
    PALACES, MOUNTAINS, YUAN, YANG, GRID_ORDER, YUN_STARS, YUN_NAMES,
    yunOfYear, yunRange, mountainAtDeg, opposite, calc, starLevel, mod9, selfTest
  };
})(window);
