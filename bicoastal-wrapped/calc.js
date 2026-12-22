// Reads flight files and works out every number on the card. No network, no storage.
(function (root) {
  'use strict';
  let AIR = {}, TZ = [], LINES = {}, MAIN = [], ICAO = {};
  function setData(airports, airlines) {
    AIR = airports.a; TZ = airports.tz; LINES = airlines.codes; MAIN = airlines.main;
    ICAO = {}; for (const k in AIR) if (AIR[k][0]) ICAO[AIR[k][0]] = k;
  }
  const city = c => AIR[c] ? AIR[c][1] : '', state = c => AIR[c] ? AIR[c][2] : '', country = c => AIR[c] ? AIR[c][3] : '';
  const lat = c => AIR[c][4], lon = c => AIR[c][5], tz = c => TZ[AIR[c][6]];

  /* ---------- dates: local strings in, whole days out ---------- */
  const DAY = 864e5, pad = n => String(n).padStart(2, '0');
  const dayNo = d => Math.round(Date.parse(d.slice(0, 10) + 'T00:00:00Z') / DAY);
  const fromDayNo = n => new Date(n * DAY).toISOString().slice(0, 10);
  const fmts = {};
  function offset(ms, zone) {
    const f = fmts[zone] || (fmts[zone] = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }));
    const p = {}; for (const x of f.formatToParts(ms)) p[x.type] = +x.value;
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 6e4) * 6e4;
  }
  function toUTC(local, code) {
    const ms = Date.parse(local + ':00Z');
    if (!AIR[code]) return ms;
    try { const a = ms - offset(ms, tz(code)); return ms - offset(a, tz(code)); } catch { return ms; }
  }
  function toLocal(ms, code) {
    try { return new Date(ms + offset(ms, tz(code))).toISOString().slice(0, 16); } catch { return new Date(ms).toISOString().slice(0, 16); }
  }
  function km(a, b) {
    if (!AIR[a] || !AIR[b]) return 0;
    const r = Math.PI / 180, h = Math.sin((lat(b) - lat(a)) * r / 2) ** 2 + Math.cos(lat(a) * r) * Math.cos(lat(b) * r) * Math.sin((lon(b) - lon(a)) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }
  const guessHours = (a, b) => km(a, b) / 800 + 0.6;

  /* ---------- reading files ---------- */
  function rows(text) {
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    // AI assistants wrap the table in chat text: start at the first line that names both airports.
    const at = lines.findIndex(l => /\b(from|origin|departure[ _]airport|dep[ _]airport)\b/i.test(l) && /\b(to|destination|arrival[ _]airport|arr[ _]airport)\b/i.test(l) && /[,;\t]/.test(l));
    if (at < 0) return [];
    const head = lines[at], sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
    const body = lines.slice(at).join('\n'), out = []; let row = [], cell = '', q = false;
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (q) { if (c === '"') { if (body[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
      else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') { row.push(cell.trim()); out.push(row); row = []; cell = ''; }
      else cell += c;
    }
    row.push(cell.trim()); out.push(row);
    return out.filter(r => r.some(Boolean));
  }
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function readDate(s, dmy) {
    s = (s || '').trim(); let m, y, mo, d;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) [, y, mo, d] = m;
    else if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/))) [, d, mo, y] = m;
    else if ((m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/))) { [, mo, d, y] = m; if (dmy) [mo, d] = [d, mo]; }
    else if ((m = s.match(/([A-Za-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})/))) { mo = MON.indexOf(m[1].toLowerCase()) + 1; d = m[2]; y = m[3]; }
    else if ((m = s.match(/(\d{1,2}) ([A-Za-z]{3})[a-z]*\.?,? (\d{4})/))) { mo = MON.indexOf(m[2].toLowerCase()) + 1; d = m[1]; y = m[3]; }
    else return null;
    if (+y < 100) y = 2000 + +y;
    const iso = `${y}-${pad(+mo)}-${pad(+d)}`, t = new Date(iso + 'T00:00:00Z');
    return isNaN(t) || t.toISOString().slice(0, 10) !== iso ? null : iso;
  }
  function readTime(s) {
    const m = (s || '').match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?m?/i);
    if (!m) return null;
    let h = +m[1]; if (m[3]) h = h % 12 + (/p/i.test(m[3]) ? 12 : 0);
    return h > 23 || +m[2] > 59 ? null : pad(h) + ':' + m[2];
  }
  function airport(s) {
    s = (s || '').trim().toUpperCase();
    if (AIR[s]) return s;
    if (ICAO[s]) return ICAO[s];
    const m = s.match(/\(([A-Z]{3,4})\)/) || s.match(/^([A-Z]{3})\b(?=\s*[-–—])/);
    return m ? (AIR[m[1]] ? m[1] : ICAO[m[1]] || m[1]) : s.slice(0, 4);
  }
  function airline(s, flight) {
    s = (s || '').trim();
    if (!s) { const m = (flight || '').toUpperCase().match(/^([A-Z]{3}|[A-Z]\d|\d[A-Z]|[A-Z]{2})\s?\d+/); return m && LINES[m[1]] || ''; }
    if (/^[A-Z0-9]{2,3}$/.test(s) && LINES[s]) return LINES[s];
    const low = s.toLowerCase();
    const hit = MAIN.find(n => low === n.toLowerCase()) || MAIN.filter(n => low.startsWith(n.toLowerCase() + ' ')).sort((a, b) => b.length - a.length)[0];
    return hit || s;
  }
  const ALIAS = {
    date: ['date', 'flightdate', 'departuredate', 'depdate'], dep: ['departuretime', 'deptime', 'departure', 'scheduleddeparture', 'depart'],
    arrDate: ['arrivaldate', 'arrdate'], arr: ['arrivaltime', 'arrtime', 'arrival', 'scheduledarrival', 'arrive'],
    from: ['from', 'origin', 'departureairport', 'depairport', 'fromairport'], to: ['to', 'destination', 'arrivalairport', 'arrairport', 'toairport'],
    airline: ['airline', 'carrier', 'airlinename'], flight: ['flight', 'flightnumber', 'flightno', 'flightnum'], status: ['status', 'canceled', 'cancelled'], dur: ['duration']
  };
  let seq = 0;
  function parse(text) {
    const r = rows(text);
    if (!r.length) return { kind: null, trips: [], bad: 0 };
    const raw = r[0], norm = raw.map(h => h.toLowerCase().replace(/[^a-z]/g, ''));
    const kind = raw.includes('Gate Departure (Scheduled)') || raw.includes('Flight Flighty ID') ? 'Flighty' : norm.includes('fromoid') ? 'OpenFlights' : 'CSV';
    const col = {}; for (const k in ALIAS) { col[k] = -1; for (const a of ALIAS[k]) { const i = norm.indexOf(a); if (i >= 0) { col[k] = i; break; } } }
    const at = (row, name) => { const i = raw.indexOf(name); return i < 0 ? '' : row[i] || ''; };
    const get = (row, k) => col[k] < 0 ? '' : row[col[k]] || '';
    const dmy = r.slice(1).some(x => { const m = get(x, 'date').match(/^(\d{1,2})[\/-](\d{1,2})[\/-]\d{2,4}/); return m && +m[1] > 12; });
    const trips = []; let bad = 0;
    for (const row of r.slice(1)) {
      if (row.length < 3) continue;
      let date, dep, arr = null, to = get(row, 'to'), off = '';
      if (kind === 'Flighty') {
        const d = at(row, 'Gate Departure (Scheduled)') || at(row, 'Take off (Scheduled)') || at(row, 'Gate Departure (Actual)') || at(row, 'Take off (Actual)');
        const a = at(row, 'Gate Arrival (Scheduled)') || at(row, 'Landing (Scheduled)') || at(row, 'Gate Arrival (Actual)') || at(row, 'Landing (Actual)');
        date = readDate(d) || readDate(at(row, 'Date')); dep = readTime(d); if (readDate(a) && readTime(a)) arr = readDate(a) + 'T' + readTime(a);
        if (/^true$/i.test(at(row, 'Canceled'))) off = 'Canceled in Flighty';
        if (at(row, 'Diverted To')) to = at(row, 'Diverted To');
      } else {
        date = readDate(get(row, 'date') || get(row, 'dep'), dmy);
        dep = readTime(get(row, 'dep')) || readTime(get(row, 'date'));
        if (/^(true|yes|cancel)/i.test(get(row, 'status'))) off = 'Marked canceled';
      }
      const from = airport(get(row, 'from')); to = airport(to);
      if (!date || !from || !to || from === to) { bad++; continue; }
      if (kind !== 'Flighty') {
        const at2 = readTime(get(row, 'arr')), du = get(row, 'dur').match(/^(\d{1,2}):(\d{2})/);
        if (at2) {
          const ad = readDate(get(row, 'arrDate'), dmy) || readDate(get(row, 'arr'), dmy);
          if (ad) arr = ad + 'T' + at2;
          else if (dep) { // no arrival date given: take the landing closest to a normal flight time
            const est = toUTC(date + 'T' + dep, from) + guessHours(from, to) * 36e5;
            arr = [-1, 0, 1, 2].map(n => fromDayNo(dayNo(date) + n) + 'T' + at2).sort((x, y) => Math.abs(toUTC(x, to) - est) - Math.abs(toUTC(y, to) - est))[0];
          }
        } else if (dep && du && kind === 'OpenFlights') arr = toLocal(toUTC(date + 'T' + dep, from) + (+du[1] * 60 + +du[2]) * 6e4, to);
      }
      const flight = get(row, 'flight');
      trips.push({ id: ++seq, date, dep, arr, from, to, airline: airline(get(row, 'airline'), flight), flight, off, mode: null });
    }
    return { kind, trips, bad };
  }
  // Adding a second file never doubles a flight that is already there.
  function merge(list, more) {
    const num = t => (t.flight.match(/(\d+)\D*$/) || [])[1] || ''; let same = 0;
    for (const t of more) {
      const twin = list.find(x => x.date === t.date && x.from === t.from && x.to === t.to && (!num(x) || !num(t) || num(x) === num(t)));
      if (!twin) { list.push(t); continue; }
      same++; for (const k of ['dep', 'arr', 'airline', 'flight']) if (!twin[k]) twin[k] = t[k];
    }
    return same;
  }

  /* ---------- places ---------- */
  const METRO = [
    ['NYC', 'JFK LGA EWR', 'new york,new york city,ny,nyc'], ['LA', 'LAX BUR SNA LGB ONT', 'los angeles,la'],
    ['Bay Area', 'SFO OAK SJC', 'sf,san francisco,bay area,sf bay area,the bay'], ['SoCal', 'LAX BUR SNA LGB ONT SAN PSP SBA', 'southern california,socal'],
    ['DC', 'DCA IAD BWI', 'dc,washington dc,washington d.c.,d.c.'], ['Chicago', 'ORD MDW', 'chicago'], ['Miami', 'MIA FLL PBI', 'miami,south florida'],
    ['Dallas', 'DFW DAL', 'dallas,dfw'], ['Houston', 'IAH HOU', 'houston'], ['Seattle', 'SEA PAE', 'seattle'], ['Boston', 'BOS', 'boston'],
    ['London', 'LHR LGW STN LTN LCY SEN', 'london'], ['Paris', 'CDG ORY BVA', 'paris'], ['Tokyo', 'HND NRT', 'tokyo'], ['Osaka', 'KIX ITM UKB', 'osaka'],
    ['Seoul', 'ICN GMP', 'seoul'], ['Taipei', 'TPE TSA', 'taipei'], ['Shanghai', 'PVG SHA', 'shanghai'], ['Beijing', 'PEK PKX', 'beijing'], ['Bangkok', 'BKK DMK', 'bangkok'],
    ['Toronto', 'YYZ YTZ YHM', 'toronto'], ['Montreal', 'YUL', 'montreal,montréal'], ['Milan', 'MXP LIN BGY', 'milan'], ['Rome', 'FCO CIA', 'rome'], ['Berlin', 'BER', 'berlin'],
    ['Mexico City', 'MEX NLU', 'mexico city,cdmx'], ['São Paulo', 'GRU CGH VCP', 'sao paulo,são paulo'], ['Dubai', 'DXB DWC', 'dubai'], ['Bali', 'DPS', 'bali'],
    ['Hawaii', 'HNL OGG KOA LIH ITO MKK LNY', 'hawaii'], ['Puerto Rico', 'SJU BQN PSE', 'puerto rico'],
    ['Portland', 'PDX', 'portland'], ['Phoenix', 'PHX AZA', 'phoenix'], ['Denver', 'DEN', 'denver'], ['Atlanta', 'ATL', 'atlanta'], ['Philly', 'PHL', 'philly,philadelphia'], ['Vegas', 'LAS', 'vegas,las vegas'], ['Austin', 'AUS', 'austin'], ['Orlando', 'MCO SFB', 'orlando'], ['Minneapolis', 'MSP', 'minneapolis'], ['Detroit', 'DTW', 'detroit'], ['San Diego', 'SAN', 'san diego']
  ].map(m => ({ label: m[0], codes: m[1].split(' '), names: m[2].split(',') }));
  const region = (() => { try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); return c => { try { return d.of(c); } catch { return c; } }; } catch { return c => c; } })();
  const COUNTRY = { usa: 'US', us: 'US', 'the us': 'US', 'the states': 'US', america: 'US', uk: 'GB', england: 'GB', korea: 'KR', holland: 'NL', turkey: 'TR', 'czech republic': 'CZ', uae: 'AE' };
  function place(text) {
    const label = (text || '').trim(), s = label.toLowerCase().replace(/\s+/g, ' ');
    const none = { label, codes: new Set() }; if (!s) return none;
    const m = METRO.find(x => x.names.includes(s) || x.label.toLowerCase() === s); if (m) return { label, codes: new Set(m.codes) };
    const parts = label.toUpperCase().split(/[\s,\/+&]+/).filter(Boolean);
    if (parts.length && parts.every(p => /^[A-Z]{3}$/.test(p) && AIR[p]) && (parts.length > 1 || label === label.toUpperCase())) return { label, codes: new Set(parts) };
    const all = Object.keys(AIR), pick = f => new Set(all.filter(f));
    const usState = pick(c => country(c) === 'US' && state(c).toLowerCase() === s); if (usState.size) return { label, codes: usState };
    const cc = COUNTRY[s] || [...new Set(all.map(country))].find(c => region(c).toLowerCase() === s); if (cc) return { label, codes: pick(c => country(c) === cc) };
    const ct = pick(c => city(c).toLowerCase() === s); if (ct.size) return { label, codes: ct };
    const st = pick(c => state(c).toLowerCase() === s); if (st.size) return { label, codes: st };
    if (parts.length === 1 && AIR[parts[0]]) return { label, codes: new Set(parts) };
    const fix = typo(s); if (fix) { const p = place(fix); if (p.codes.size) return { label: fix, codes: p.codes, fixed: true }; }
    return none;
  }
  // Spelling help: "Housten" finds Houston. Short words are left alone, since a typo there could be anything.
  let NAMES = null;
  function lev(a, b, cap) {
    if (Math.abs(a.length - b.length) > cap) return cap + 1; let prev = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const cur = [i]; let low = i; for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, cur[j]); } if (low > cap) return cap + 1; prev = cur; }
    return prev[b.length];
  }
  function typo(s) {
    if (s.length < 5) return null; const cap = s.length < 8 ? 1 : 2;
    if (!NAMES) { const seen = new Map(), put = n => { if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n); };
      METRO.forEach(m => m.names.forEach(n => put(n.replace(/\b\w/g, c => c.toUpperCase())))); const all = Object.keys(AIR);
      all.filter(c => country(c) === 'US').forEach(c => put(state(c))); [...new Set(all.map(country))].forEach(c => put(region(c))); all.forEach(c => put(city(c))); NAMES = [...seen]; }
    let best = null, bd = cap + 1; for (const [k, v] of NAMES) { const d = lev(s, k, Math.min(cap, bd - 1 < 0 ? 0 : bd - 1)); if (d < bd) { bd = d; best = v; if (!d) break; } }
    return bd <= cap ? best : null;
  }
  const metroOf = c => (METRO.find(m => m.codes.includes(c) && m.label !== 'SoCal') || { label: city(c) || c }).label;
  // "Bay Area" plus flights to LAX? Offer the whole state.
  function widen(P, trips) {
    const seen = [...new Set(trips.flatMap(t => [t.from, t.to]))].filter(c => AIR[c]), mine = seen.filter(c => P.codes.has(c)), st = mine.length && state(mine[0]);
    if (!st || country(mine[0]) !== 'US' || mine.some(c => state(c) !== st)) return null;
    const adds = seen.filter(c => country(c) === 'US' && state(c) === st && !P.codes.has(c)); return adds.length ? { state: st, adds } : null;
  }
  // First guess at someone's two places: the pair of areas they flew between most.
  function guess(trips) {
    const pair = {}, ends = {};
    for (const t of trips) {
      const a = metroOf(t.from), b = metroOf(t.to); if (a === b || t.off) continue;
      const k = [a, b].sort().join('|'); pair[k] = (pair[k] || 0) + 1; ends[a] = (ends[a] || 0) + 1; ends[b] = (ends[b] || 0) + 1;
    }
    const top = Object.entries(pair).sort((x, y) => y[1] - x[1])[0];
    return top ? top[0].split('|').sort((a, b) => ends[b] - ends[a]) : ['', ''];
  }

  /* ---------- the numbers ---------- */
  const WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE'];
  const depUTC = t => toUTC(t.date + 'T' + (t.dep || '12:00'), t.from);
  const arrUTC = t => t.arr ? toUTC(t.arr, t.to) : depUTC(t) + guessHours(t.from, t.to) * 36e5;
  // Landing before 4am counts as the night before.
  function arrDay(t) {
    if (!t.arr && !t.dep) return dayNo(t.date);
    const l = t.arr || toLocal(arrUTC(t), t.to); return dayNo(l) - (+l.slice(11, 13) < 4 && dayNo(l) > dayNo(t.date) ? 1 : 0);
  }
  function redeye(t) { // by schedule: leaves 8pm-3am, lands 4am-noon
    if (!t.dep || !t.arr) return null;
    const d = +t.dep.slice(0, 2), a = +t.arr.slice(11, 13); return (d >= 20 || d < 3) && a >= 4 && a < 12;
  }
  function hours(t) {
    const est = guessHours(t.from, t.to); if (!t.dep || !t.arr) return est;
    const h = (toUTC(t.arr, t.to) - toUTC(t.date + 'T' + t.dep, t.from)) / 36e5; return h > est * 0.5 && h < est * 2 + 1 ? h : est;
  }
  const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

  function compute(trips, A, B, today) {
    today = today || (() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();
    const side = c => A.codes.has(c) ? 'A' : B.codes.has(c) ? 'B' : '';
    const order = [...trips].sort((x, y) => depUTC(x) - depUTC(y) || x.id - y.id);
    // Two flights on one day with no times: put the one that continues the journey first.
    for (let i = 1; i < order.length; i++) { const p = order[i - 2], a = order[i - 1], b = order[i]; if (a.date === b.date && (!a.dep || !b.dep) && b.to === a.from && (!p || p.to !== a.from)) { order[i - 1] = b; order[i] = a; } }
    const note = {}, warn = {}, mode = {}, clash = {}, say = (t, m) => { (note[t.id] = note[t.id] || []).push(m); warn[t.id] = true; };
    let prev = null; const live = [];
    for (const t of order) {
      let auto = 'count', why = '';
      if (t.off) { auto = 'skip'; why = t.off; }
      else if (t.date > today) { auto = 'skip'; why = 'Hasn’t happened yet'; }
      else if (prev && ((t.date === prev.date && t.from !== prev.to && (side(t.from) ? side(t.from) === side(prev.from) : t.from === prev.from) && (side(t.to) ? side(t.to) === side(prev.to) : t.to === prev.to)) || (t.dep && prev.dep && prev.arr && depUTC(t) < arrUTC(prev) - 36e5))) {
        auto = 'skip'; why = `Overlaps ${prev.from} → ${prev.to}${prev.airline ? ' on ' + prev.airline : ''}. Keep the one you took`; clash[t.id] = prev.id; if (!t.mode) warn[t.id] = true;
      }
      mode[t.id] = t.mode || auto; if (why && !(t.mode && t.mode !== 'skip')) (note[t.id] = note[t.id] || []).push(why);
      if (!AIR[t.from] || !AIR[t.to]) say(t, `We don’t know the airport ${AIR[t.from] ? t.to : t.from}`);
      if (mode[t.id] !== 'skip') { live.push(t); prev = t; }
    }
    // Crossings: one place to the other, with layovers under 24 hours folded in.
    const cross = [];
    for (let i = 0; i < live.length; i++) {
      const s = side(live[i].from); if (!s) continue; let j = i;
      while (!side(live[j].to) && live[j + 1] && live[j + 1].from === live[j].to && depUTC(live[j + 1]) - arrUTC(live[j]) < DAY) j++;
      const e = side(live[j].to); if (!e || e === s) continue;
      const legs = live.slice(i, j + 1), first = legs[0], last = legs[legs.length - 1], big = legs.reduce((a, b) => km(b.from, b.to) > km(a.from, a.to) ? b : a);
      cross.push({ dir: s + e, from: first.from, to: last.to, date: first.date, dep: first.dep, airline: big.airline, legs, red: legs.some(x => redeye(x)), timed: !!first.dep, counted: legs.every(x => mode[x.id] !== 'move') });
      if (legs.length > 1) legs.forEach((x, k) => k || (note[x.id] = [...(note[x.id] || []), `One crossing, ${first.from} → ${last.to}`]));
      i = j;
    }
    const used = new Set(cross.flatMap(c => c.legs.map(l => l.id))), base = { order, note, warn, mode, clash, cross, used, side };
    const counted = cross.filter(c => c.counted); if (!counted.length) return { ...base, empty: true };
    const start = dayNo(cross[0].date), end = dayNo(cross[cross.length - 1].date), span = Math.max(1, end - start);
    // Stays: from landing in B until the next flight out of B, wherever it goes.
    const stays = []; let inB = null, known = false, gaps = 0;
    for (const t of live) {
      const f = side(t.from) === 'B', to = side(t.to) === 'B';
      if (inB !== null && !f) { say(t, `No flight out of ${B.label} before this one, so that stay isn’t counted`); gaps++; inB = null; }
      if (inB === null && f && known && !to) { say(t, `No flight into ${B.label} before this one, so that stay isn’t counted`); gaps++; }
      if (to && !f) inB = { day: arrDay(t), t };
      else if (to && f && inB === null) { if (known) { say(t, `No flight into ${B.label} before this one`); gaps++; } inB = { day: dayNo(t.date), t }; }
      else if (f && !to) { if (inB !== null) { const a = Math.max(inB.day, start), b = Math.min(dayNo(t.date), end); if (b > a) stays.push({ a, b, days: b - a }); } inB = null; }
      known = true;
    }
    const days = stays.reduce((s, x) => s + x.days, 0), y0 = +fromDayNo(start).slice(0, 4), y1 = +fromDayNo(end).slice(0, 4), years = [];
    for (let y = y0; y <= y1; y++) { const a = dayNo(y + '-01-01'), b = dayNo(y + 1 + '-01-01'); years.push({ year: y, days: stays.reduce((s, x) => s + Math.max(0, Math.min(x.b, b) - Math.max(x.a, a)), 0), crossings: counted.filter(c => +c.date.slice(0, 4) === y).length }); }
    const n = counted.length, pct = k => Math.round(100 * k / n);
    const top = key => { const m = {}; counted.forEach((c, i) => { const k = key(c); if (!k) return; m[k] = m[k] || { k, n: 0, last: 0 }; m[k].n++; m[k].last = i; }); return Object.values(m).sort((a, b) => b.n - a.n || b.last - a.last); };
    const routes = top(c => c.dir === 'AB' ? c.from + ' ↔ ' + c.to : c.to + ' ↔ ' + c.from), lines = top(c => c.airline);
    // Flight style: the best true thing we can say.
    const run = { n: 0, dir: '' }; for (const d of ['AB', 'BA']) { let r = 0; for (const c of counted) if (c.dir === d) { r = c.red ? r + 1 : 0; if (r > run.n) { run.n = r; run.dir = d; } } }
    const red = counted.filter(c => c.red).length, timed = counted.filter(c => c.timed), hr = c => +c.dep.slice(0, 2), share = f => Math.round(100 * timed.filter(f).length / timed.length);
    const air = Math.round(counted.reduce((s, c) => s + c.legs.reduce((q, l) => q + hours(l), 0), 0)), styles = [];
    if (run.n >= 2) styles.push({ id: 'redeye', name: 'Redeye warrior', value: run.n + ' in a row' });
    if (timed.length >= n / 2) {
      const am = share(c => hr(c) >= 3 && hr(c) < 10), pm = share(c => hr(c) >= 18 || hr(c) < 3);
      if (am >= 40) styles.push({ id: 'early', name: 'Early bird', value: am + '% before 10am' });
      if (pm >= 50) styles.push({ id: 'night', name: 'Night owl', value: pm + '% after 6pm' });
    }
    const quick = stays.filter(x => x.days <= 4).length; // short visits: median stay of 4 days or less
    if (stays.length >= 3 && median(stays.map(x => x.days)) <= 4) styles.push({ id: 'quick', name: 'Quick-tripper', value: quick + ' trips of 4 days or less' });
    styles.push({ id: 'hours', name: 'Sky regular', value: '≈' + air.toLocaleString('en-US') + ' hours in the air' });
    // Words that depend on where the two places are.
    const mid = (p, d) => { const l = counted.map(c => c.dir[0] === p ? c.from : c.to).filter(c => AIR[c]); return l.reduce((s, c) => s + d(c), 0) / (l.length || 1); };
    const inUS = p => counted.every(c => country(c.dir[0] === p ? c.from : c.to) === 'US'), la = mid('A', lon), lb = mid('B', lon);
    const us = inUS('A') && inUS('B'), coasts = us && Math.max(la, lb) > -85 && Math.min(la, lb) < -114 && Math.min(la, lb) > -126;
    const yrs = Math.round(span / 365.25), months = Math.max(1, Math.round(span / 30.44)), long = span >= 547, num = long ? yrs : months, unit = (long ? 'year' : 'month') + (num === 1 ? '' : 's');
    const go = (c, last) => { const t = c.dir[1] === 'A' ? la : lb, f = c.dir[1] === 'A' ? lb : la; return coasts ? (t > f ? 'east' : 'west') : 'to ' + (c.dir[1] === 'A' ? A.label : B.label); };
    return { ...base, empty: false, crossings: n, days, span, pct: Math.round(100 * days / span), median: Math.round(median(stays.map(s => s.days))), stays, years, gaps, routes, lines,
      route: { name: routes[0].k, pct: pct(routes[0].n) }, line: lines[0] ? { name: lines[0].k, pct: pct(lines[0].n) } : null, styles, redeyes: red, hours: air, coasts,
      first: cross[0].date, last: cross[cross.length - 1].date,
      text: { over: `${(WORDS[num] || num)} ${unit.toUpperCase()}, TWO ${coasts ? 'COASTS' : 'PLACES'}`, title: coasts ? 'Bicoastal' : 'Back & forth', cross2: coasts ? 'coast to coast' : 'back and forth', pct1: `of ${num} ${unit}`, pct2: coasts ? (lb < la ? 'out west' : 'back east') : 'spent there', first: 'first crossing', last: 'latest crossing' } };
  }
  root.Calc = { setData, parse, merge, place, guess, widen, compute, airport, airline, readDate, known: c => !!AIR[c], city, metros: () => METRO.map(m => m.label), air: () => AIR, region };
})(typeof window === 'undefined' ? globalThis : window);
