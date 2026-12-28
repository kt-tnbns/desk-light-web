// Stands in for the board in the online demo. Every number here is made up.
// It replaces fetch, so the demo page never contacts a real device.
(() => {
  const DAY = 86400, ZONE = 25200, now = () => Math.floor(Date.now() / 1000), today = () => Math.floor((now() + ZONE) / DAY);
  const defaults = () => ({ near: 70, far: 85, sit: 1.5, leave: 5, auto: 1, auto_desk: 1, auto_bar: 1, sched: 0, start: 1080, end: 120, days: 127, remind: 0 });
  const past = Array.from({ length: 400 }, (_, i) => i * 7919 % 11 < 2 ? 0 : 7200 + i * 7919 % 21600);
  const history = { first: today() - past.length, s: past };
  const started = now() - 5400;
  let here = true, sitSince = now() - 2520, seated = true, changeAt = 0, pauseEnd = 0, sleepEnd = 0, learnEnd = 0, last = now(), todaySeconds = 9300;
  const s = {
    desk: 1, bar: 1, bright: 10, temp: 4, cc: 1, nrf: 1, hasRemote: 1, history: 1,
    ssid: 'Demo Wi-Fi', ip: '192.0.2.10', rssi: -58, wifiTrying: 0, wifiFailed: 0, cfg: defaults(),
    events: [{ t: sitSince, m: 'เปิดไฟอัตโนมัติ' }, { t: sitSince, m: 'มีคนมานั่ง' }, { t: started, m: 'ต่อ Wi-Fi แล้ว' }],
  };
  const log = m => { s.events.unshift({ t: now(), m }); s.events.length = Math.min(s.events.length, 12); };

  function allowed() {
    const c = s.cfg;
    if (!c.sched) return 1;
    const t = now() + ZONE, m = Math.floor(t % DAY / 60), d = (Math.floor(t / DAY) + 4) % 7, on = x => c.days >> x & 1;
    if (c.start === c.end) return on(d);
    if (c.start < c.end) return +(on(d) && m >= c.start && m < c.end);
    return +((on(d) && m >= c.start) || (on((d + 6) % 7) && m < c.end));
  }
  function auto(v) {
    const c = s.cfg;
    if (!c.auto || pauseEnd || (v && !allowed())) return;
    if (c.auto_desk) s.desk = v;
    if (c.auto_bar) s.bar = v;
    if (c.auto_desk || c.auto_bar) log(v ? 'เปิดไฟอัตโนมัติ' : 'ปิดไฟอัตโนมัติ');
  }
  function tick() {
    const t = now();
    if (seated) todaySeconds += t - last;
    last = t;
    if (pauseEnd && t >= pauseEnd) { pauseEnd = 0; log('หมดเวลาพัก กลับมาทำงานอัตโนมัติ'); }
    if (sleepEnd && t >= sleepEnd) { sleepEnd = 0; s.desk = s.bar = 0; log('ครบเวลาที่ตั้งไว้ ปิดไฟ'); }
    if (here === seated) changeAt = 0;
    else if (!changeAt) changeAt = t + Math.ceil(here ? s.cfg.sit : s.cfg.leave);
    else if (t >= changeAt) {
      changeAt = 0; seated = here; sitSince = t;
      log(seated ? 'มีคนมานั่ง' : 'ไม่มีคนที่โต๊ะ'); auto(+seated);
    }
  }
  function state() {
    tick();
    const t = now(), wobble = Math.round(Math.sin(t) * 2);
    return {
      ...s, cm: (here ? Math.max(5, s.cfg.near - 18) : Math.min(165, s.cfg.far + 40)) + wobble, seated: +seated, seatedFor: seated ? t - sitSince : 0,
      changeIn: changeAt ? Math.max(1, changeAt - t) : 0, allowed: allowed(), pause: pauseEnd ? pauseEnd - t : 0, sleep: sleepEnd ? sleepEnd - t : 0,
      learning: +(learnEnd > t), clock: t, uptime: t - started, stats: [todaySeconds, ...Array.from({ length: 6 }, (_, i) => history.s.at(-1 - i) || 0)],
    };
  }
  function run({ cmd, v }) {
    v = +v;
    if (cmd === 'all') s.desk = s.bar = v;
    else if (cmd === 'barfix') s.bar = v;
    else if (['desk', 'bar', 'bright', 'temp'].includes(cmd)) s[cmd] = v;
    else if (cmd === 'pause') { pauseEnd = v && now() + v * 60; log(v ? 'พักโหมดอัตโนมัติ' : 'เลิกพักโหมดอัตโนมัติ'); }
    else if (cmd === 'sleep') { sleepEnd = v && now() + v * 60; log(v ? 'ตั้งเวลาปิดไฟ' : 'ยกเลิกเวลาปิดไฟ'); }
    else if (cmd === 'learn') learnEnd = now() + 5;
    else if (cmd === 'defaults') s.cfg = defaults();
    else if (cmd === 'clearstats') { history.first = 0; history.s = []; todaySeconds = 0; }
  }
  function set(d) {
    const c = { ...s.cfg };
    for (const k in d) c[k] = d[k].includes(':') ? d[k].split(':').reduce((a, x) => a * 60 + +x, 0) : +d[k];
    if (c.far < c.near + 5 || c.far > 160) return 'far ต้องมากกว่า near อย่างน้อย 5 และไม่เกิน 160 ซม.';
    s.cfg = c;
  }
  window.fetch = async (path, o) => {
    const d = o && o.body ? Object.fromEntries(o.body) : {};
    let bad;
    if (path === '/api/do') run(d);
    if (path === '/api/settings') bad = set(d);
    if (bad) return new Response(bad, { status: 400 });
    return Response.json(path === '/api/history' ? history : path === '/api/scan' ? { list: [{ n: 'Demo Wi-Fi', r: -58, o: 0 }] } : state());
  };

  try { localStorage.lang ??= 'en'; } catch (e) {}
  const css = document.createElement('style');
  css.textContent = '.demo{display:flex;align-items:center;gap:14px;margin-top:10px}.demo button{white-space:nowrap}.demo button{pointer-events:auto}html:lang(en) .demo [lang=th],html:lang(th) .demo [lang=en]{display:none}';
  const box = document.createElement('div');
  box.className = 'demo';
  box.innerHTML = '<button type="button"></button><p><span lang="en">Demo with sample data</span><span lang="th">เว็บตัวอย่าง ใช้ข้อมูลจำลอง</span></p>';
  const b = box.firstChild, name = () => b.innerHTML = here ? '<span lang="en">Stand up</span><span lang="th">ลุกจากโต๊ะ</span>' : '<span lang="en">Sit down</span><span lang="th">นั่งที่โต๊ะ</span>';
  b.onclick = () => { here = !here; name(); };
  name();
  document.head.append(css);
  document.querySelector('.now').append(box);
})();
