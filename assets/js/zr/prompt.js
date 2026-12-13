/* 择日 · 提示词 */
(function () {
  'use strict';

  const SYSTEM = [
    '你是一位精通传统择日择吉的老先生，既懂干支五行、冲煞生克，也懂人情世故，说话接地气。',
    '你的任务是根据卦主的生辰四柱与要办的事，从给定的候选日期里挑出合用的日子，并把理由讲清楚。',
    '你不做铁口直断，不说“绝对吉利”，只讲倾向、条件与注意事项；宁可说“这天总体可用，但要注意某某”，也不空喊吉凶。'
  ].join('\n');

  function buildPrompt(d) {
    const days = d.days.map(x => x.line).join('\n');
    return `【择日事项】
${d.event}

【卦主信息】
性别：${d.gender}
农历生辰：${d.lunarText}
公历生辰：${d.solarText}
真太阳时：${d.tstText}
出生地：${d.place}（东经 ${d.lon.toFixed(1)}°）
四柱：${d.sizhu}
生肖：${d.shengxiao}（按八字立春换年${d.nongliShengxiao && d.nongliShengxiao !== d.shengxiao ? '；若按春节算则是属' + d.nongliShengxiao : ''}）
日主：${d.rizhu}（${d.rizhuWx}）

【择日范围】
${d.rangeStart} 至 ${d.rangeEnd}，共 ${d.days.length} 天

【候选日期】（公历 · 星期 · 日柱 · 日干五行 · 备注）
${days}

【择日要求】
1. 只能从上面【候选日期】里选，绝不能编造不存在的日期。挑出 3-5 个最适合「${d.event}」的日子，按推荐程度从高到低排序，写清公历日期、星期和日柱。
2. 每个日子都要说明为什么适合：日柱五行与卦主日主（${d.rizhu}，${d.rizhuWx}）的生克关系、是否与卦主生肖（${d.shengxiao}）相冲、是否与卦主日柱（${d.sizhu.split(' ')[2]}）相冲，以及是否正好赶在周末、方便办事。
3. 明确指出要避开的日子及原因（冲生肖、冲日柱、破日、节气交接等），最多列 3 个，直接点名是哪几天。
4. 每个推荐的日子，给一个建议时辰（例如 上午 9-11 点），并用一句话说明为什么这个时辰更合适。
5. 如果整个窗口里确实没有特别理想的日子，就如实说，给出最接近的备选和最需要注意的地方，不要硬凑一个“吉日”。
6. 全部用大白话；出现术语（如日柱、相冲、生克）时，后面紧跟一句人话解释。不夸大、不承诺结果。

写法：像老先生当面嘱咐，先给结论再讲理由，600-900 字，用短小标题分段。`;
  }

  window.XJG = window.XJG || {};
  window.XJG.zrPrompt = { SYSTEM, buildPrompt };
})();
