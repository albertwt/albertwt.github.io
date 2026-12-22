(() => {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const S = { trips: [], a: '', b: '', A: null, B: null, r: null, open: null, words: {}, made: false, showAll: false, blob: null };
  const MODES = [['count', 'Count it'], ['move', 'A move, don’t count'], ['skip', 'Leave it out']];
  const nice = d => { const [y, m, n] = d.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + +n + ', ' + y; };
  const clock = t => { const h = +t.slice(0, 2); return (h % 12 || 12) + ':' + t.slice(3) + (h < 12 ? 'am' : 'pm'); };
  const the = p => /^(bay area|united |uk$|us$|usa$|netherlands|philippines|bahamas|maldives)/i.test(p) ? 'the ' + p : p;
  const track = n => { try { window.goatcounter && window.goatcounter.count({ path: 'bicoastal-' + n, title: 'Bicoastal Wrapped: ' + n, event: true }); } catch {} };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  $('prompt').textContent = `Search my email for every flight I have actually flown: airline confirmations, receipts, itineraries, schedule changes and check-in emails, plus Chase Travel, Expedia, Google Travel and other booking sites. Go back as far as my email goes.

Give me the result as a downloadable .csv file with this exact header:
date,departure_time,arrival_date,arrival_time,from,to,airline,flight

Rules:
- One row per flight. A trip with a layover is two rows.
- Include every flight to anywhere, not just one route. The flights in between show when I left a place.
- date and arrival_date as YYYY-MM-DD. Times as 24-hour HH:MM, local to each airport, as scheduled.
- from and to as 3-letter airport codes. airline as a full name.
- If a flight was changed or rebooked, include only the version I flew. Leave out canceled flights and flights that haven't happened yet.
- Never guess. If a time isn't in the email, leave it blank.
- No duplicates. Sort by date.

After the CSV, list anything you were unsure about so I can check it.`;

  const ready = Promise.all(['airports.json', 'airlines.json'].map(f => fetch(f).then(r => { if (!r.ok) throw 0; return r.json(); }))).then(([p, l]) => {
    Calc.setData(p, l); $('spots').innerHTML = [...Calc.metros(), 'California', 'Florida', 'Texas', 'Colorado', 'Japan', 'Taiwan', 'Mexico', 'UK'].map(x => `<option value="${esc(x)}">`).join('');
  });
  ready.catch(() => { $('msg').textContent = 'The airport list didn’t load. Check your connection and refresh the page.'; });

  /* ---------- getting flights in ---------- */
  let add = async function (list) { // [{name, text}]
    $('msg').textContent = ''; try { await ready; } catch { return; }
    const bad = [], fresh = !S.trips.length; let got = 0, same = 0, missed = 0, kinds = new Set();
    for (const f of list) {
      const p = Calc.parse(f.text); if (!p.trips.length) { bad.push(f.name); continue; }
      kinds.add(p.kind); missed += p.bad; same += Calc.merge(S.trips, p.trips); got += p.trips.length;
    }
    if (bad.length) $('msg').textContent = `We couldn’t find any flights in ${bad.join(', ')}. The file needs a header row with at least date, from and to.`;
    if (!got) return;
    
    if (fresh && !$('a').value.trim() && !$('b').value.trim()) { // fill in the two places we see most; whichever you spend fewer days in is "the other place"
      const wide = x => { const w = x && Calc.widen(Calc.place(x), S.trips); return w ? w.state : x; }, [x, y] = Calc.guess(S.trips).map(wide);
      if (x && y) { const days = (h, o) => { const r = Calc.compute(S.trips, Calc.place(h), Calc.place(o)); return r.empty ? Infinity : r.days; };
        [S.a, S.b] = days(x, y) <= days(y, x) ? [x, y] : [y, x]; $('a').value = S.a; $('b').value = S.b; } }
    S.made = false; $('result').hidden = true;
    $('loaded').textContent = `We found ${plural(S.trips.length, 'flight')}${same ? `, ${same} already here` : ''}${missed ? `. ${plural(missed, 'line')} couldn’t be read` : ''}. Change your two places if these aren’t right.`; track('upload-' + [...kinds].join('-').toLowerCase());
    $('work').hidden = false; update(); $('h-places').focus({ preventScroll: true }); $('work').scrollIntoView({ behavior: 'smooth' });
  };
  const read = files => Promise.all([...files].map(async f => ({ name: f.name, text: await f.text() }))).then(l => add(l)).catch(() => { $('msg').textContent = 'That file couldn’t be opened. Try exporting it again.'; });
  $('file').onchange = e => { read(e.target.files); e.target.value = ''; };
  for (const ev of ['dragover', 'dragleave', 'drop']) addEventListener(ev, e => { e.preventDefault(); $('drop').classList.toggle('over', ev === 'dragover'); if (ev === 'drop' && e.dataTransfer.files.length) read(e.dataTransfer.files); });
    $('copy').onclick = async () => { track('copy-prompt'); try { await navigator.clipboard.writeText($('prompt').textContent); $('copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('prompt')); $('copy').textContent = 'Selected, now copy it'; } setTimeout(() => { $('copy').textContent = 'Copy the prompt'; }, 2500); };

  /* ---------- places ---------- */
  $('a').oninput = $('b').oninput = () => { S.a = $('a').value; S.b = $('b').value; clearTimeout(S.t); S.t = setTimeout(update, 250); };
    function hits(id, P, other) {
    const el = $(id + '-hit'), seen = [...new Set(S.trips.flatMap(t => [t.from, t.to]))].filter(c => P.codes.has(c));
    const both = other && seen.find(c => other.codes.has(c));
    el.className = 'hit' + (seen.length && !both ? '' : ' bad');
    el.textContent = P.fixed && seen.length && !both ? `Using ${P.label}. Your airports: ${seen.join(', ')}` : !P.label ? '' : !P.codes.size ? 'We don’t know that place. Try a city, state, country or airport codes' : both ? `${both} is in both places. Use airport codes to split them` : seen.length ? 'Your airports here: ' + seen.join(', ') : `None of your flights use an airport in ${P.label}`;
    const st = Calc.widen(P, S.trips), more = $(id + '-more'); more.hidden = !st || both || (other && st.adds.some(c => other.codes.has(c)));
    if (st) { more.textContent = `Use all of ${st.state} (adds ${st.adds.join(', ')})`; more.onclick = () => { $(id).value = S[id] = st.state; update(); $(id).focus(); }; }
    return seen.length && !both;
  }

  /* ---------- everything below redraws from the trips ---------- */
  function update() {
    S.A = Calc.place(S.a); S.B = Calc.place(S.b);
    const ok = hits('a', S.A) & hits('b', S.B, S.A); if (S.B.fixed || S.A.fixed) S.words = { ...S.words };
    S.r = Calc.compute(S.trips, S.A, S.B); S.ok = ok && !S.r.empty;
    if (S.made) S.ok ? render() : ($('result').hidden = true); else $('makemsg').textContent = '';
  }
  function stats() {
    const r = S.r, b = esc(the(S.B.label || 'your other place'));
    if (!S.ok) { $('stats').innerHTML = `<p>No flights between these two places yet. Check the place names above.</p>`; return; }
    const st = style(), max = Math.max(1, ...r.years.map(y => y.days)), long = Math.max(0, ...r.stays.map(s => s.days));
    $('stats').innerHTML = `<div class="tiles"><div class="tile"><b>${r.days}</b><span>days in ${b}</span></div><div class="tile"><b>${r.crossings}</b><span>${r.crossings === 1 ? 'crossing' : 'crossings'}</span></div><div class="tile"><b>${r.pct}%</b><span>${esc(r.text.pct1)} in ${b}</span></div><div class="tile"><b>${r.median}d</b><span>median stay</span></div></div>
    <div class="two"><dl><div><dt>Top route</dt><dd>${esc(r.route.name)}, ${r.route.pct}% of crossings</dd></div><div><dt>Top airline</dt><dd>${r.line ? esc(r.line.name) + ', ' + r.line.pct + '% of crossings' : 'Not in your file'}</dd></div><div><dt>Flight style</dt><dd>${esc(st.name)}, ${esc(st.value)}</dd></div><div><dt>First and latest crossing</dt><dd>${nice(r.first)} to ${nice(r.last)}</dd></div></dl>
    <div aria-label="Days per year">${r.years.map(y => `<div class="yr"><span>${y.year}</span><i style="width:${100 * y.days / max}%"></i><b>${y.days}</b></div>`).join('')}</div></div>
    <details><summary>See all ${plural(r.stays.length, 'stay')} in ${b}${long ? ` (longest ${long} days)` : ''}</summary><ul class="stays">${r.stays.map(s => `<li>${nice(new Date(s.a * 864e5).toISOString().slice(0, 10))}: ${plural(s.days, 'day')}</li>`).join('')}</ul><p>A stay runs from the day you land to the day you fly out to anywhere else. The day you leave isn’t counted.</p></details>`;
  }
  /* ---------- the card ---------- */
  const style = () => S.r.styles.find(s => s.id === S.words.style) || S.r.styles[0];
  function model() {
    const r = S.r, w = k => (S.words[k] ?? '') || r.text[k], st = style(), years = r.years.slice(-10);
    const lonOf = p => { const c = r.cross.find(x => x.counted) || r.cross[0], code = c.dir[0] === p ? c.from : c.to; return Calc.air()[code][5]; };
    let gap = lonOf('B') - lonOf('A'); if (Math.abs(gap) > 180) gap = -gap; // across the Pacific, west is the short way round
    return { over: w('over'), title: w('title'), days: r.days, inB: the(S.B.label), a: S.A.label, b: S.B.label, bLeft: gap < 0, crossings: r.crossings, cross2: r.text.cross2, pct: r.pct, pct1: r.text.pct1, pct2: r.text.pct2, median: r.median,
      route: [r.route.name, r.route.pct + '% of crossings'], line: r.line ? [r.line.name, r.line.pct + '% of flights'] : ['A mystery', 'not in the file'], style: [st.name, st.value],
      barsTitle: `DAYS IN ${the(S.B.label).toUpperCase()}, ${r.years.length > 10 ? 'LAST 10 YEARS' : 'PER YEAR'}`, years, first: [nice(r.first), w('first')], last: [nice(r.last), w('last')] };
  }
  const canvas = document.createElement('canvas'); let turn = 0;
  async function render() {
    const mine = ++turn; await Card.fonts(); if (mine !== turn) return; const m = model(); Card.draw(canvas, m);
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png')); if (mine !== turn) return;
    S.blob = blob; if (S.url) URL.revokeObjectURL(S.url); S.url = URL.createObjectURL(blob);
    $('card').src = S.url; $('card').alt = `Your card: ${m.days} days in ${m.inB}, ${m.crossings} crossings, ${m.pct}% ${m.pct1}, median stay ${m.median} days.`;
    $('result').hidden = false;
    const file = new File([blob], 'bicoastal-wrapped.png', { type: 'image/png' }); $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches);
  }
  $('make').onclick = async () => {
    if (!S.ok) { $('makemsg').textContent = 'Type two places you’ve flown between.'; return; }
    S.made = true; track('make-card'); await render(); $('result').scrollIntoView({ behavior: 'smooth' }); $('h-card').focus({ preventScroll: true });
  };
  const say = m => { $('savemsg').textContent = m; }, HOLD = 'Press and hold the card to save it, or right-click it on a computer.';
  $('save').onclick = async () => {
    if (!S.blob) return; track('download');
    if (window.claude && window.claude.use) {
      const d = await Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(r, 4000, null))]);
      if (!d) return say('The download button doesn’t work in this view. ' + HOLD);
      try { await d.save({ filename: 'bicoastal-wrapped.png', data: S.blob }); say('Saved. It’s ready for your Story.'); } catch (e) { if (!e || e.code !== 'declined') say('That didn’t save. ' + HOLD); }
      return;
    }
    const a = document.createElement('a'); a.href = S.url; a.download = 'bicoastal-wrapped.png'; document.body.append(a); a.click(); a.remove(); 
  };
  // Saving the image happens in the phone's (or browser's) own menu, which the page can't see. Count opening that menu
  // (press and hold on a phone, right-click on a computer) once per card, as the closest signal for a save.
  let held = null, heldFor = null; const hold = () => { if (heldFor !== S.url) { heldFor = S.url; track('save-photo-menu-opened'); } };
  $('card').addEventListener('touchstart', () => { clearTimeout(held); held = setTimeout(hold, 500); }, { passive: true });
  for (const ev of ['touchend', 'touchmove', 'touchcancel']) $('card').addEventListener(ev, () => clearTimeout(held), { passive: true });
  $('card').addEventListener('contextmenu', hold);
  $('share').onclick = async () => { track('share'); try { await navigator.share({ files: [new File([S.blob], 'bicoastal-wrapped.png', { type: 'image/png' })] }); track('share-completed'); } catch (e) { if (e.name !== 'AbortError') say(HOLD); } };
})();
