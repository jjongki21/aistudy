/* math.js — 글 속 수식을 교과서처럼 표시한다 (KaTeX 사용)
 *  - AI가 $...$ 안에 쓴 LaTeX
 *  - 일반 글자로 쓴 간단한 수식: 1/3, (x+1)/2, √2, x^2 (예전 기록, 정답, 학생이 입력한 글) */
(function (global) {
  'use strict';
  const esc = global.Store.util.esc;

  function tex(src, display) {
    try { return global.katex.renderToString(display ? src : `\\displaystyle ${src}`, { // 줄 안의 분수도 작아지지 않게
      displayMode: !!display, throwOnError: true, strict: false }); } catch (e) { return null; }
  }

  // 괄호 식(한글이 없는 것) | 근호 | 숫자(+문자 하나) | 문자 하나
  const PAREN = '\\([^()가-힣]{1,40}\\)';
  const ROOT = `√(?:${PAREN}|\\d+(?:\\.\\d+)?|[a-zA-Z](?![a-zA-Z]))`;
  const NUM = '\\d+(?:\\.\\d+)?';
  const TOP = `(?:\\d*${ROOT}|${PAREN}|${NUM}[a-zπ]?|[a-zπ])`;
  const BOTTOM = `(?:\\d*${ROOT}|${PAREN}|${NUM}(?!\\d)|[xyzabnπ](?![a-zA-Z]))`;
  const PLAIN = new RegExp(
    `(?<![\\w./√)])(${TOP})/(${BOTTOM})(?!\\d|[./(]\\S)` +
    `|(${ROOT})` +
    `|(?<![\\w])([a-zA-Z0-9]|${PAREN})\\^(-?\\d+|[a-z](?![a-z])|${PAREN})`, 'g');
  const unwrap = (s) => (/^\([^()]*\)$/.test(s) ? s.slice(1, -1) : s);
  const inner = (s) => s
    .replace(new RegExp(ROOT, 'g'), (m) => `\\sqrt{${inner(unwrap(m.slice(1)))}}`)
    .replace(/\^\(([^()]*)\)/g, '^{$1}').replace(/\^(-?\d+)/g, '^{$1}')
    .replace(/×/g, '\\times ').replace(/÷/g, '\\div ').replace(/±/g, '\\pm ').replace(/π/g, '\\pi ')
    .replace(/[²³⁴]/g, (c) => `^{${{ '²': 2, '³': 3, '⁴': 4 }[c]}}`);
  function plainMath(s) {
    let out = '', last = 0;
    s.replace(PLAIN, (m, a, b, root, base, exp, at) => {
      const src = a ? `\\frac{${inner(unwrap(a))}}{${inner(unwrap(b))}}` : root ? inner(root) : `${inner(base)}^{${inner(unwrap(exp))}}`;
      out += esc(s.slice(last, at)) + (tex(src) || esc(m));
      last = at + m.length;
      return m;
    });
    return out + esc(s.slice(last));
  }

  // $ 바로 안쪽이 공백이거나 닫는 $ 뒤가 숫자면 돈 표시로 본다 ("$5 and $10")
  const LATEX = /\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g;
  /** 글 → 안전한 HTML. 수식이 아닌 부분은 모두 이스케이프한다 */
  function html(s) {
    s = String(s == null ? '' : s);
    let out = '', last = 0;
    s.replace(LATEX, (m, block, inline, at) => {
      out += plainMath(s.slice(last, at)) + (tex(block || inline, !!block) || esc(block || inline));
      last = at + m.length;
      return m;
    });
    return out + plainMath(s.slice(last));
  }

  /** 목록처럼 한 줄로 줄여 보여줄 곳: LaTeX → 일반 글자 */
  const SYMBOLS = { times: '×', div: '÷', pm: '±', cdot: '·', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', angle: '∠', triangle: '△', circ: '°', to: '→', rightarrow: '→', infty: '∞', int: '∫', sum: 'Σ', therefore: '∴', degree: '°' };
  const paren = (x) => (/^[\w.√π]+$/.test(x) ? x : `(${x})`);
  function text(s) {
    return String(s == null ? '' : s).replace(LATEX, (m, block, inline) => {
      let t = block || inline;
      for (let i = 0; i < 4; i++) {
        t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (x, a, b) => `${paren(a)}/${paren(b)}`)
          .replace(/\\sqrt\s*\{([^{}]*)\}/g, (x, a) => `√${paren(a)}`)
          .replace(/\\(?:text|mathrm|mathbf|overline)\s*\{([^{}]*)\}/g, '$1');
      }
      return t.replace(/\^\s*\{?\\circ\}?/g, '°').replace(/\^\{?2\}?(?!\d)/g, '²').replace(/\^\{?3\}?(?!\d)/g, '³').replace(/_\{?(\d)\}?/g, (x, d) => '₀₁₂₃₄₅₆₇₈₉'[d])
        .replace(/\\([a-zA-Z]+)\s?/g, (x, n) => SYMBOLS[n] || (/^(left|right|quad|displaystyle)$/.test(n) ? '' : n))
        .replace(/\\[,;:! ]/g, ' ').replace(/[{}]/g, '');
    });
  }

  global.MathText = { html, text };
})(window);
