/* 择日 · 页面逻辑 */
(function () {
  'use strict';
  const { toast, store } = window.XJG;
  const { $, $$ } = window.XJG.scopeTo('#xuanZr');

  /* 可选事项 */
  const EVENTS = [
    '结婚 / 订婚',
    '搬家 / 入宅',
    '开业 / 开市',
    '出行 / 远行',
    '签约 / 合作',
    '动土 / 装修',
    '求医 / 手术',
    '安葬 / 迁坟',
    '剖腹产择时',
    '面试 / 求职',
    '购置大件（房 / 车）',
    '考试 / 报名',
    '相亲 / 见家长',
    '其他重要事项'
  ];

  const SHENGXIAO = { 子:'鼠', 丑:'牛', 寅:'虎', 卯:'兔', 辰:'龙', 巳:'蛇', 午:'马', 未:'羊', 申:'猴', 酉:'鸡', 戌:'狗', 亥:'猪' };

  /* 时辰：0=早子时 … 12=晚子时，取值对应 gz 的时辰序 */
  const HOUR_OPTS = [
    { v:0,  t:'早子时 00:00-00:59' },
    { v:1,  t:'丑时 01:00-02:59' },
    { v:2,  t:'寅时 03:00-04:59' },
    { v:3,  t:'卯时 05:00-06:59' },
    { v:4,  t:'辰时 07:00-08:59' },
    { v:5,  t:'巳时 09:00-10:59' },
    { v:6,  t:'午时 11:00-12:59' },
    { v:7,  t:'未时 13:00-14:59' },
    { v:8,  t:'申时 15:00-16:59' },
    { v:9,  t:'酉时 17:00-18:59' },
    { v:10, t:'戌时 19:00-20:59' },
    { v:11, t:'亥时 21:00-22:59' },
    { v:12, t:'晚子时 23:00-23:59' }
  ];
  const ZHI_NAME = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  const MONTH_NAME = ['正','二','三','四','五','六','七','八','九','十','冬','腊'];

  let busy = false;
  let chat = null;

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function hourOf(hzIdx) { return hzIdx === 12 ? 23 : hzIdx * 2; }

  function lunarDayName(d) {
    if (d === 10) return '初十';
    if (d === 20) return '二十';
    if (d === 30) return '三十';
    const pre = ['初', '十', '廿'][Math.floor((d - 1) / 10)];
    return pre + ['一','二','三','四','五','六','七','八','九','十'][(d - 1) % 10];
  }

  /* ---------- 表单 ---------- */
  function initForm() {
    $('#zrEvent').innerHTML = EVENTS.map((e, i) => `<option value="${i}">${e}</option>`).join('');
    $('#zrHour').innerHTML = HOUR_OPTS.map(o => `<option value="${o.v}">${o.t}</option>`).join('');
    let ys = '';
    for (let y = 1900; y <= 2100; y++) ys += `<option value="${y}">${y}</option>`;
    $('#zrLYear').innerHTML = ys;

    /* 默认：1995 年、午时、时间窗口从今天起 30 天 */
    $('#zrLYear').value = '1995';
    fillMonths();
    $('#zrHour').value = '6';
    const today = new Date();
    const end = new Date(today.getTime() + 29 * 86400000);
    $('#zrStart').value = iso(today);
    $('#zrEnd').value = iso(end);
    $('#zrStart').min = iso(today);
    $('#zrEnd').min = iso(today);

    window.XJG.bindSeg($('#zrGenderSeg'));
    restore();
    updatePreview();
  }

  function fillMonths() {
    const y = +$('#zrLYear').value;
    const leap = (typeof gzLeapMonth === 'function') ? gzLeapMonth(y) : 0;
    let s = '';
    for (let m = 1; m <= 12; m++) {
      s += `<option value="${m}">${MONTH_NAME[m - 1]}月</option>`;
      if (m === leap) s += `<option value="L${m}">闰${MONTH_NAME[m - 1]}月</option>`;
    }
    $('#zrLMonth').innerHTML = s;
    fillDays();
  }

  function fillDays() {
    const y = +$('#zrLYear').value;
    const mv = $('#zrLMonth').value;
    const isLeap = mv[0] === 'L';
    const m = isLeap ? +mv.slice(1) : +mv;
    const n = isLeap ? gzLeapDays(y) : gzMonthDays(y, m);
    let s = '';
    for (let d = 1; d <= n; d++) s += `<option value="${d}">${lunarDayName(d)}</option>`;
    $('#zrLDay').innerHTML = s;
    updatePreview();
  }

  function readLon() {
    let lon = parseFloat($('#zrLon').value);
    if (isNaN(lon)) lon = 120;
    return Math.max(73, Math.min(135, lon));
  }

  /* 读农历生辰 → 公历 Date + 文案 */
  function readBirth() {
    const y = +$('#zrLYear').value;
    const mv = $('#zrLMonth').value;
    const isLeap = mv[0] === 'L';
    const m = isLeap ? +mv.slice(1) : +mv;
    const d = +$('#zrLDay').value;
    const hzIdx = +$('#zrHour').value;
    const base = gzLunarToSolar(y, m, d, isLeap);
    if (!base) return null;
    const solar = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hourOf(hzIdx), 0);
    /* 农历属相按春节换年，八字生肖按立春换年，两者可能不同（年初出生时） */
    const nyz = QM_ZHI[((y - 4) % 12 + 12) % 12];
    return {
      y, m, d, isLeap, hzIdx, solar,
      nongliShengxiao: SHENGXIAO[nyz] || '—',
      lunarText: `农历${y}年${isLeap ? '闰' : ''}${MONTH_NAME[m - 1]}月${lunarDayName(d)} ${ZHI_NAME[hzIdx % 12]}时`
    };
  }

  /* 实时预览：公历 / 真太阳时 / 四柱 / 生肖 / 日主 */
  function updatePreview() {
    const el = $('#zrBirthTst');
    if (!el) return;
    const b = readBirth();
    if (!b) { el.textContent = '农历日期无效，请检查月份与日期'; return; }
    const lon = readLon();
    const useTst = $('#zrTst').checked;
    const bt = useTst ? qmTrueSolar(b.solar, lon) : b.solar;
    const sz = sizhu(bt);
    const yz = sz.year.charAt(1);
    el.innerHTML = `公历生辰：${qmFmt(b.solar)}` +
      (useTst ? `<br>真太阳时：${qmFmt(bt)}（东经 ${lon.toFixed(1)}°）` : '') +
      `<br>四柱：${sz.text}` +
      `<br>八字生肖：${SHENGXIAO[yz] || '—'}（按立春换年）` +
      (b.nongliShengxiao !== (SHENGXIAO[yz] || '') ? `　农历属相：${b.nongliShengxiao}（按春节算）` : '') +
      `<br>日主：${sz.day.charAt(0)}（${GZ_GAN_WX[sz.day.charAt(0)]}）`;
  }

  /* 出生地：省 / 市 / 区县 → 经度（与干支起卦共用同一公开地址库） */
  function initRegion() {
    const prov = $('#zrProv'), city = $('#zrCity'), county = $('#zrCounty');
    const SRC = [
      'https://cdn.jsdelivr.net/gh/qwd/LocationList@master/China-City-List-latest.csv',
      'https://raw.githubusercontent.com/qwd/LocationList/master/China-City-List-latest.csv'
    ];
    let tree = null;
    const setOpt = (sel, arr, ph) => {
      sel.innerHTML = `<option value="">${ph}</option>` + arr.map(v => `<option value="${v}">${v}</option>`).join('');
    };
    function fillCities() {
      const p = prov.value;
      setOpt(county, [], '区县');
      if (!tree || !p) { setOpt(city, [], '市'); return; }
      setOpt(city, Object.keys(tree[p] || {}), '市');
    }
    function fillCounties() {
      const p = prov.value, c = city.value;
      if (!tree || !p || !c) { setOpt(county, [], '区县'); return; }
      const list = (tree[p] && tree[p][c]) || [];
      county.innerHTML = '<option value="">区县</option>' +
        list.map(v => `<option value="${v.lng}">${v.n}</option>`).join('');
    }
    prov.addEventListener('change', fillCities);
    city.addEventListener('change', fillCounties);
    county.addEventListener('change', () => {
      if (!county.value) return;
      $('#zrLon').value = county.value;
      updatePreview();
    });
    function parseCSV(text) {
      const lines = text.split(/\r?\n/), t = {};
      for (let i = 1; i < lines.length; i++) {
        const c = lines[i].split(',');
        if (c.length < 13) continue;
        const n = c[2], adm1 = c[7], adm2 = c[9], lng = parseFloat(c[12]);
        if (!n || !adm1 || isNaN(lng)) continue;
        if (!t[adm1]) t[adm1] = {};
        const cname = adm2 || adm1;
        if (!t[adm1][cname]) t[adm1][cname] = [];
        t[adm1][cname].push({ n: n, lng: lng });
      }
      return t;
    }
    function load(i) {
      if (i >= SRC.length) { toast('地址库加载失败，可手动填写经度'); return; }
      fetch(SRC[i]).then(r => { if (!r.ok) throw 0; return r.text(); })
        .then(txt => {
          tree = parseCSV(txt);
          setOpt(prov, Object.keys(tree), '省');
          fillCities();
        })
        .catch(() => load(i + 1));
    }
    setOpt(prov, [], '省'); setOpt(city, [], '市'); setOpt(county, [], '区县');
    load(0);
  }

  /* ---------- 候选日期 ---------- */
  function chongOf(zhi) {
    const i = QM_ZHI.indexOf(zhi);
    return i < 0 ? '' : QM_ZHI[(i + 6) % 12];
  }

  function buildDays(start, end, userYz, userDz) {
    const out = [];
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    let guard = 0;
    while (d <= last && guard++ < 70) {
      const noon = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0);
      const sz = sizhu(noon);
      const day = sz.day;               // 如「甲子」
      const g = day.charAt(0), z = day.charAt(1);
      const week = '日一二三四五六'.charAt(noon.getDay());
      const notes = [];
      if (z === chongOf(userYz)) notes.push('冲卦主生肖·' + (SHENGXIAO[userYz] || ''));
      if (z === chongOf(userDz)) notes.push('冲卦主日柱');
      if (z === userYz) notes.push('与年支同位');
      /* 当日节气交接 */
      try {
        const term = qmTermBefore(noon);
        const td = new Date((term.jd - 2440587.5) * 86400000);
        if (td.getFullYear() === noon.getFullYear() && td.getMonth() === noon.getMonth() && td.getDate() === noon.getDate()) {
          notes.push('节气·' + term.name);
        }
      } catch (e) { /* 节气推算失败不影响主流程 */ }
      out.push({
        date: iso(noon),
        week: week,
        day: day,
        line: `${iso(noon)} 周${week} ${day}日 ${GZ_GAN_WX[g]} ${notes.length ? notes.join('、') : '—'}`
      });
      d.setDate(d.getDate() + 1);
    }
    return out;
  }

  /* 读全表并校验 */
  function collect() {
    const b = readBirth();
    if (!b) { toast('农历生日无效，请检查月、日是否正确'); return null; }
    const event = EVENTS[+$('#zrEvent').value] || EVENTS[EVENTS.length - 1];
    const s = $('#zrStart').value, e = $('#zrEnd').value;
    if (!s || !e) { toast('请选择择日的时间范围'); return null; }
    const start = new Date(s + 'T00:00:00');
    const end = new Date(e + 'T00:00:00');
    if (isNaN(start.getTime()) || isNaN(end.getTime())) { toast('日期格式不正确'); return null; }
    if (end < start) { toast('最晚日期不能早于最早日期'); return null; }
    const span = Math.round((end - start) / 86400000) + 1;
    if (span > 60) { toast('时间窗口最多 60 天，请缩小范围'); return null; }

    const lon = readLon();
    const useTst = $('#zrTst').checked;
    const bt = useTst ? qmTrueSolar(b.solar, lon) : b.solar;
    const sz = sizhu(bt);
    const userYz = sz.year.charAt(1);
    const userDz = sz.day.charAt(1);
    const days = buildDays(start, end, userYz, userDz);
    if (!days.length) { toast('候选日期为空，请调整时间窗口'); return null; }

    const prov = $('#zrProv'), city = $('#zrCity'), county = $('#zrCounty');
    const place = [prov.value, city.value].filter(Boolean).join(' ') || '未填写';

    const data = {
      event: event,
      gender: window.XJG.segVal($('#zrGenderSeg')) || '男',
      lunarText: b.lunarText,
      solarText: qmFmt(b.solar),
      tstText: useTst ? `${qmFmt(bt)}（真太阳时）` : '未换算真太阳时（按北京时间）',
      place: place,
      lon: lon,
      sizhu: sz.text,
      shengxiao: SHENGXIAO[userYz] || '—',
      nongliShengxiao: b.nongliShengxiao,
      rizhu: sz.day.charAt(0),
      rizhuWx: GZ_GAN_WX[sz.day.charAt(0)] || '',
      rangeStart: iso(start),
      rangeEnd: iso(end),
      days: days
    };

    store.set('zr_input', {
      eventIndex: $('#zrEvent').value,
      ly: $('#zrLYear').value,
      lm: $('#zrLMonth').value,
      ld: $('#zrLDay').value,
      hz: $('#zrHour').value,
      gender: data.gender,
      prov: prov.value, city: city.value, county: county.value,
      lon: $('#zrLon').value,
      tst: useTst,
      start: s, end: e
    });

    return data;
  }

  function renderSummary(d) {
    const rows = [
      ['择日事项', d.event],
      ['卦主性别', d.gender],
      ['农历生辰', d.lunarText],
      ['公历生辰', d.solarText],
      ['真太阳时', d.tstText],
      ['出生地', d.place + '（东经 ' + d.lon.toFixed(1) + '°）'],
      ['四柱', d.sizhu],
      ['生肖 / 日主', '八字生肖 ' + d.shengxiao + '（立春换年）' +
        (d.nongliShengxiao && d.nongliShengxiao !== d.shengxiao ? '　农历属相 ' + d.nongliShengxiao : '') +
        ' / ' + d.rizhu + '（' + d.rizhuWx + '）'],
      ['择日窗口', d.rangeStart + ' 至 ' + d.rangeEnd + '（' + d.days.length + ' 天）']
    ];
    $('#zrSummary').innerHTML = rows.map(r =>
      '<div class="result-item"><span class="k">' + window.XJG.esc(r[0]) + '</span><span class="v">' +
      window.XJG.esc(r[1]) + '</span></div>'
    ).join('');
    $('#zrResult').classList.remove('hidden');
  }

  /* ---------- 调模型 ---------- */
  async function run() {
    if (busy) return;
    const data = collect();
    if (!data) return;

    if (!window.ShareGate.tryUse()) {
      window.ShareGate.showShare('分享给好友或群聊，即可获得 1 次择日解析。');
      const retry = () => { window.removeEventListener('share:granted', retry); run(); };
      window.addEventListener('share:granted', retry);
      return;
    }

    renderSummary(data);
    busy = true;
    $('#zrBtn').disabled = true;
    const box = $('#zrAiBox');
    box.innerHTML = '<div class="thinking">正在排看日课 <span>·</span><span>·</span><span>·</span></div>';
    $('#zrAiNote').textContent = '正在结合四柱与候选日课推演，约需 20-40 秒';
    $('#zrChatCard').classList.add('hidden');

    const userMsg = window.XJG.zrPrompt.buildPrompt(data);
    let full = '';
    try {
      full = await window.XJG.callAI({
        messages: [
          { role: 'system', content: window.XJG.zrPrompt.SYSTEM },
          { role: 'user', content: userMsg }
        ],
        temperature: 0.7,
        maxTokens: 2000,
        onDelta: (t) => {
          full = t;
          box.innerHTML = window.XJG.renderMD(t) + '<span class="cursor"></span>';
        }
      });
      box.innerHTML = window.XJG.renderMD(full);
      $('#zrAiNote').textContent = '择日完成 · 可在下方继续追问';
      $('#zrChatCard').classList.remove('hidden');
      chat = window.XJG.createChat($('#zrChatBox'), {});
      chat.setHistory([
        { role: 'system', content: window.XJG.zrPrompt.SYSTEM },
        { role: 'user', content: userMsg },
        { role: 'assistant', content: full }
      ]);
      setTimeout(() => $('#zrResult').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (e) {
      window.ShareGate && window.ShareGate.refund();
      box.innerHTML = '<p style="color:#c9605a">' + window.XJG.esc(e.message || '请求失败') + '</p>' +
        '<p class="ai-note">请确认已部署 /api/chat 并配置 DS_KEY。</p>';
      $('#zrAiNote').textContent = '';
    } finally {
      busy = false;
      $('#zrBtn').disabled = false;
    }
  }

  /* ---------- 还原上次填写 ---------- */
  function restore() {
    const s = store.get('zr_input', null);
    if (!s) return;
    try {
      if (s.eventIndex != null) $('#zrEvent').value = s.eventIndex;
      if (s.ly) { $('#zrLYear').value = s.ly; fillMonths(); }
      if (s.lm) { $('#zrLMonth').value = s.lm; fillDays(); }
      if (s.ld) $('#zrLDay').value = s.ld;
      if (s.hz) $('#zrHour').value = s.hz;
      if (s.gender) {
        $$('#zrGenderSeg button').forEach(b => b.classList.toggle('on', b.dataset.val === s.gender));
      }
      if (s.lon) $('#zrLon').value = s.lon;
      if (typeof s.tst === 'boolean') $('#zrTst').checked = s.tst;
      if (s.start) $('#zrStart').value = s.start;
      if (s.end) $('#zrEnd').value = s.end;
    } catch (e) { /* 存档损坏时忽略 */ }
  }

  function boot() {
    initForm();
    initRegion();
    $('#zrLYear').addEventListener('change', fillMonths);
    $('#zrLMonth').addEventListener('change', fillDays);
    $('#zrLDay').addEventListener('change', updatePreview);
    $('#zrHour').addEventListener('change', updatePreview);
    $('#zrTst').addEventListener('change', updatePreview);
    $('#zrLon').addEventListener('input', updatePreview);
    $('#zrStart').addEventListener('change', () => {
      const s = $('#zrStart').value;
      if (s) $('#zrEnd').min = s;
    });
    $('#zrBtn').addEventListener('click', run);
    updatePreview();
  }

  window.XJG.pages = window.XJG.pages || {};
  window.XJG.pages.zr = { boot };
})();
