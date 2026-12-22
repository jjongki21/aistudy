/* charts.js — 외부 라이브러리 없이 SVG로 그리는 간단한 차트 (라인/막대/도넛) */
(function (global) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const PALETTE = ['#3b6cf6', '#f59e0b', '#94a3b8', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** 눈금: 정수로 고르게 나뉘게 최댓값과 칸 수를 함께 정한다 */
  function scale(v) {
    const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))), step = Math.max(1, [0.2, 0.5, 1, 2].map((k) => k * p).find((k) => v / k <= 5) || p);
    const ticks = Math.max(1, Math.ceil(v / step));
    return { max: step * ticks, ticks };
  }
  /** 글자 폭 어림값 (한글 11px, 그 밖은 6.5px) */
  const textW = (t) => [...String(t)].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 11 : 6.5), 0);
  const fit = (t, w) => { let s = String(t); if (textW(s) <= w) return s; while (s.length > 1 && textW(s + '…') > w) s = s.slice(0, -1); return s + '…'; };
  function frame(w, h) { return `<svg xmlns="${NS}" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none" role="img">`; }

  function axes(w, h, pad, max, ticks, color) {
    let s = '';
    for (let i = 0; i <= ticks; i++) {
      const y = pad.t + (h - pad.t - pad.b) * (1 - i / ticks);
      const v = Math.round(max * i / ticks);
      s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y}" y2="${y}" stroke="${color}" stroke-width="1"/>`;
      s += `<text x="${pad.l - 8}" y="${y + 4}" text-anchor="end" class="ch-tick">${v}</text>`;
    }
    return s;
  }

  /** 라인 차트: data = [{label, value}] */
  function line(el, data, opts) {
    opts = Object.assign({ color: '#405189', grid: 'rgba(148,163,184,.25)', height: 260, every: 3 }, opts);
    const w = el.clientWidth || 600, h = opts.height, pad = { t: 16, r: 12, b: 28, l: 36 };
    const { max, ticks } = scale(Math.max(...data.map((d) => d.value), 1));
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const pts = data.map((d, i) => [pad.l + (data.length === 1 ? iw / 2 : iw * i / (data.length - 1)), pad.t + ih * (1 - d.value / max)]);
    // 부드러운 곡선 (catmull-rom → bezier)
    let path = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      path += ` C${c1[0]},${Math.min(c1[1], pad.t + ih)} ${c2[0]},${Math.min(c2[1], pad.t + ih)} ${p2[0]},${p2[1]}`;
    }
    let s = frame(w, h) + axes(w, h, pad, max, ticks, opts.grid);
    s += `<path d="${path} L${pts[pts.length - 1][0]},${pad.t + ih} L${pts[0][0]},${pad.t + ih} Z" fill="${opts.color}" opacity=".08"/>`;
    s += `<path d="${path}" fill="none" stroke="${opts.color}" stroke-width="2.2"/>`;
    const every = Math.max(opts.every, Math.ceil(40 * data.length / iw)); // 좁은 화면에서는 날짜를 띄엄띄엄 쓴다
    data.forEach((d, i) => {
      if (i % every === 0) s += `<text x="${pts[i][0]}" y="${h - 8}" text-anchor="middle" class="ch-tick">${esc(d.label)}</text>`;
      s += `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="9" fill="transparent"><title>${esc(d.label)}: ${d.value}</title></circle>`;
    });
    el.innerHTML = s + '</svg>';
  }

  /** 막대 차트: data = [{label, value}] */
  function bar(el, data, opts) {
    opts = Object.assign({ color: '#3b6cf6', grid: 'rgba(148,163,184,.25)', height: 260, unit: '' }, opts);
    const w = el.clientWidth || 600, h = opts.height, pad = { t: 16, r: 12, b: 28, l: 40 };
    const { max, ticks } = scale(Math.max(...data.map((d) => d.value), 1));
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const slot = iw / data.length, bw = Math.min(slot * 0.55, 64);
    let s = frame(w, h) + axes(w, h, pad, max, ticks, opts.grid);
    data.forEach((d, i) => {
      const x = pad.l + slot * i + (slot - bw) / 2;
      const bh = ih * d.value / max;
      s += `<rect x="${x}" y="${pad.t + ih - bh}" width="${bw}" height="${Math.max(bh, 0)}" rx="3" fill="${d.color || opts.color}"><title>${esc(d.label)}: ${d.value}${opts.unit}</title></rect>`;
      s += `<text x="${x + bw / 2}" y="${h - 8}" text-anchor="middle" class="ch-tick">${esc(fit(d.label, slot - 4))}</text>`;
    });
    el.innerHTML = s + '</svg>';
  }

  /** 도넛 차트: items = [{label, value, color?}] — 범례는 호출 측에서 그림 */
  function donut(el, items, opts) {
    opts = Object.assign({ size: 240, thickness: 0.28, showPct: true, empty: '데이터가 없습니다.' }, opts);
    const total = items.reduce((a, b) => a + b.value, 0);
    if (!total) { el.innerHTML = `<div class="ch-empty">${opts.empty}</div>`; return; }
    const S = opts.size, r = S / 2 - 4, ri = r * (1 - opts.thickness * 2) + r * opts.thickness * 0.6, cx = S / 2, cy = S / 2;
    let a0 = -Math.PI / 2, s = `<svg xmlns="${NS}" viewBox="0 0 ${S} ${S}" class="ch-donut">`;
    items.forEach((it, i) => {
      if (!it.value) return;
      const frac = it.value / total;
      const a1 = a0 + frac * Math.PI * 2;
      const col = it.color || PALETTE[i % PALETTE.length];
      if (frac >= 0.9999) {
        s += `<circle cx="${cx}" cy="${cy}" r="${(r + ri) / 2}" fill="none" stroke="${col}" stroke-width="${r - ri}"><title>${esc(it.label)} 100%</title></circle>`;
      } else {
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = (rad, a) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
        const [x0, y0] = p(r, a0), [x1, y1] = p(r, a1), [x2, y2] = p(ri, a1), [x3, y3] = p(ri, a0);
        s += `<path d="M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${ri},${ri} 0 ${large} 0 ${x3},${y3} Z" fill="${col}" stroke="#fff" stroke-width="1.5"><title>${esc(it.label)} ${(frac * 100).toFixed(1)}%</title></path>`;
      }
      if (opts.showPct && frac > 0.04) {
        const am = (a0 + a1) / 2, rm = (r + ri) / 2;
        s += `<text x="${cx + rm * Math.cos(am)}" y="${cy + rm * Math.sin(am) + 4}" text-anchor="middle" class="ch-pct">${Math.round(frac * 100)}%</text>`;
      }
      a0 = a1;
    });
    el.innerHTML = s + '</svg>';
  }

  function legend(items, opts) {
    opts = opts || {};
    const total = items.reduce((a, b) => a + b.value, 0) || 1;
    return '<ul class="ch-legend">' + items.map((it, i) => {
      const pct = (it.value / total * 100).toFixed(1);
      return `<li><span class="dot" style="background:${it.color || PALETTE[i % PALETTE.length]}"></span><span class="lbl">${esc(it.label)}</span><span class="val">${opts.raw ? it.value : pct + '%'}${opts.suffix ? ` <small>(${it.value}${opts.suffix})</small>` : ''}</span></li>`;
    }).join('') + '</ul>';
  }

  global.Charts = { line, bar, donut, legend, PALETTE };
})(window);
