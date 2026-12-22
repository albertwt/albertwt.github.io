// Draws the 1080 x 1920 card. Positions come from the original Bicoastal Wrapped design.
(function () {
  'use strict';
  const C = { ink: '#14122B', cream: '#FFF6EA', coral: '#FF5470', lime: '#C8F04B', pink: '#FFB4CB', yellow: '#FFD447', teal: '#00C9A7', orange: '#FF8A3D', blue: '#6EC8FF', dim: '#B9B3D6', soft: '#D9D4F0', shade: '#07061A', rule: 'rgba(255,246,234,0.14)' };
  const ANTON = { f: 'Anton', up: 1.1763 }, BLACK = { f: '"Archivo Black"', up: 0.878 }, INTER = { f: 'Inter', up: 0.96875 };
  const BARS = [C.blue, C.coral, C.yellow, C.teal, C.orange];
  const PLANE = 'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z';

  async function fonts() {
    await Promise.all(['400 40px Anton', '400 40px "Archivo Black"', '400 40px Inter', '500 40px Inter'].map(f => document.fonts.load(f, 'Aa09’%')));
  }
  function draw(canvas, d) {
    canvas.width = 1080; canvas.height = 1920;
    const x = canvas.getContext('2d');
    const font = (F, size, w) => { x.font = `${w || 400} ${size}px ${F.f}, system-ui, sans-serif`; };
    const width = (s, F, size, o = {}) => { font(F, size, o.w); return x.measureText(s).width + (o.ls || 0) * size * s.length; };
    // y is the top of the text box; max shrinks long names so nothing is cut off.
    function text(s, X, y, F, size, color, o = {}) {
      s = String(s); let z = size; while (o.max && z > 10 && width(s, F, z, o) > o.max) z -= 0.5;
      const w = width(s, F, z, o), base = y + Math.round(size * F.up) - (o.mid ? (size - z) * 0.35 : 0);
      x.fillStyle = color; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      let left = o.right ? X - w : X;
      if (o.ls) for (let i = 0; i < s.length; i++) x.fillText(s[i], left + x.measureText(s.slice(0, i + 1)).width - x.measureText(s[i]).width + i * o.ls * z, base);
      else x.fillText(s, left, base);
      return w;
    }
    const box = (X, Y, W, H, r, c) => { x.fillStyle = c; x.beginPath(); x.roundRect ? x.roundRect(X, Y, W, H, r) : (x.moveTo(X + r, Y), x.arcTo(X + W, Y, X + W, Y + H, r), x.arcTo(X + W, Y + H, X, Y + H, r), x.arcTo(X, Y + H, X, Y, r), x.arcTo(X, Y, X + W, Y, r)); x.fill(); };
    const tile = (X, Y, W, H, r, c) => { box(X + 8, Y + 8, W, H, r, C.shade); box(X, Y, W, H, r, c); };
    const disc = (X, Y, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); };
    const rule = Y => { x.fillStyle = C.rule; x.fillRect(80, Y, 920, 2); };

    x.fillStyle = C.ink; x.fillRect(0, 0, 1080, 1920);
    disc(1040, -20, 280, C.coral); disc(0, 2000, 150, C.blue);
    x.save(); x.translate(774, 210); x.scale(56 / 24, 56 / 24); x.fillStyle = C.cream; x.fill(new Path2D('M12 0 L14 10 L24 12 L14 14 L12 24 L10 14 L0 12 L10 10 Z')); x.restore();

    text(d.over.toUpperCase(), 80, 110, INTER, 34, C.lime, { w: 500, ls: 0.06, max: 680 });
    text(d.title.toUpperCase(), 80, 122, ANTON, 140, C.cream, { ls: 0.005, max: 680 });
    text('WRAPPED', 80, 248, ANTON, 140, C.coral, { ls: 0.005 });

    // Hero: days in place B, and the route between the two
    tile(80, 457, 912, 176, 28, C.pink);
    const inB = (d.days === 1 ? 'day in ' : 'days in ') + d.inB;
    const lw = Math.max(text(d.days.toLocaleString('en-US'), 110, 453.8, ANTON, 96, C.ink), text(inB, 110, 577.8, BLACK, 30, C.ink, { max: 390 }));
    const L = 110 + lw + 28, W = 962 - L, k = Math.min(1, W / 440), ox = L + W / 2 - 220 * k;
    x.save(); x.translate(ox, 477 + 55 * (1 - k)); x.scale(k, k);
    x.strokeStyle = C.ink; x.lineCap = 'round'; x.lineWidth = 7; x.setLineDash([0.5, 16]); x.beginPath(); x.moveTo(20, 96); x.quadraticCurveTo(220, -26, 420, 96); x.stroke(); x.setLineDash([]);
    x.lineWidth = 5; for (const cx of [20, 420]) { x.beginPath(); x.arc(cx, 96, 9, 0, 7); x.fillStyle = C.pink; x.fill(); x.stroke(); }
    x.translate(220, 35); x.rotate(d.bLeft ? -Math.PI / 2 : Math.PI / 2); x.scale(2.3, 2.3); x.translate(-12, -12); x.fillStyle = C.ink; x.fill(new Path2D(PLANE)); x.restore();
    const ends = d.bLeft ? [d.b, d.a] : [d.a, d.b];
    text(ends[0].toUpperCase(), L, 591, BLACK, 20, C.ink, { ls: 0.04, max: W / 2 - 12 });
    text(ends[1].toUpperCase(), 962, 591, BLACK, 20, C.ink, { ls: 0.04, max: W / 2 - 12, right: true });

    [[C.yellow, d.crossings.toLocaleString('en-US'), d.crossings === 1 ? 'crossing' : 'crossings', d.cross2], [C.teal, d.pct + '%', d.pct1, d.pct2], [C.orange, d.median + 'd', 'median stay', 'in and out']].forEach((s, i) => {
      const X = 80 + i * 310.667; tile(X, 655, 290.667, 172.6, 24, s[0]);
      text(s[1], X + 24, 656, ANTON, 76, C.ink, { max: 243 }); text(s[2], X + 24, 757, BLACK, 22, C.ink, { max: 243 }); text(s[3], X + 24, 782.3, BLACK, 22, C.ink, { max: 243 });
    });

    // Fewer years leave room, so the sections below spread out a little
    const n = d.years.length, pitch = Math.min(68, 240 / n), spare = (240 - pitch * n) / 4;
    let y = 855.6 + spare;
    [['TOP ROUTE', d.route[0], d.route[1]], ['TOP AIRLINE', d.line[0], d.line[1]], ['FLIGHT STYLE', d.style[0], d.style[1]]].forEach((r, i) => {
      const Y = y + i * 125.3; rule(Math.round(Y));
      text('0' + (i + 1), 80, Y + 21.6, ANTON, 56, C.lime); text(r[0], 184, Y + 22, INTER, 24, C.dim, { ls: 0.08 });
      const rw = text(r[2], 1000, Y + 46.6, INTER, 28, C.soft, { right: true, max: 330 }), max = 1000 - 184 - rw - 24;
      const p = r[1].split(' ↔ ');
      if (p.length < 2) text(r[1], 184, Y + 56, BLACK, 46, C.cream, { max });
      else { // the font has no double arrow, so draw one
        const w = text(p[0], 184, Y + 56, BLACK, 46, C.cream), ax = 184 + w + 25, ay = Y + 88;
        x.strokeStyle = C.cream; x.lineWidth = 3; x.lineCap = 'butt'; x.beginPath(); x.moveTo(ax + 3, ay); x.lineTo(ax + 26, ay); x.stroke();
        x.fillStyle = C.cream; for (const [tip, s] of [[ax, 1], [ax + 29, -1]]) { x.beginPath(); x.moveTo(tip, ay); x.lineTo(tip + 9 * s, ay - 7); x.lineTo(tip + 6.5 * s, ay); x.lineTo(tip + 9 * s, ay + 7); x.fill(); }
        text(p[1], ax + 54, Y + 56, BLACK, 46, C.cream);
      }
    });
    y += 375.9; rule(Math.round(y)); y += 30 + spare;
    text(d.barsTitle, 80, y, INTER, 24, C.dim, { ls: 0.08, max: 920 }); y += 45;
    const z = Math.min(1.25, pitch / 48), big = Math.max(1, ...d.years.map(v => v.days));
    d.years.forEach((v, i) => {
      const cy = y + 16 * z + i * pitch, h = 28 * z, w = v.days ? Math.max(h, 640 * v.days / big) : 0;
      const ls = Math.max(20, 26 * z), vs = Math.max(20, 30 * z);
      text('’' + String(v.year).slice(2), 80, cy - 0.596 * ls, INTER, ls, C.soft);
      if (w) box(160, cy - h / 2, w, h, h / 2, BARS[i % 5]);
      text(v.days, 160 + w + (w ? 14 : 0), cy - 0.533 * vs, BLACK, vs, C.cream);
    });
    y += pitch * n - 16 * (pitch / 48) + 28 + spare; rule(Math.round(y - 0.5)); y += 30 + spare / 2;
    [[d.first, C.lime], [d.last, C.coral]].forEach(([r, c], i) => { const w = text(r[0], 80, y + i * 53, BLACK, 38, c); text(r[1], 80 + w + 16, y + 6 + i * 53, INTER, 28, C.soft, { max: 904 - w }); });
  }
  window.Card = { fonts, draw };
})();
