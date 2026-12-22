/* =========================================================================
 * report.js — 지자체 제출용 실적 보고서 PDF
 * PDF 라이브러리와 한글 글꼴(약 4MB)은 처음 만들 때만 받는다.
 * ========================================================================= */
(function (global) {
  'use strict';
  const BASE = 'js/vendor/pdf/', { num, fmtDate } = Store.util;
  let ready = null;

  const script = (src) => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = `${BASE}${src}?v=${UI.VERSION}`; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('load ' + src)); };
    document.head.append(s);
  });
  const font = async (file) => {
    const r = await fetch(`${BASE}${file}?v=${UI.VERSION}`);
    if (!r.ok) throw new Error('load ' + file);
    const blob = await r.blob();
    return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = no; f.readAsDataURL(blob); });
  };
  const load = () => ready || (ready = (async () => {
    const [reg, bold] = await Promise.all([font('NanumGothic-Regular.ttf'), font('NanumGothic-Bold.ttf'), script('jspdf.umd.min.js').then(() => script('jspdf.plugin.autotable.min.js'))]);
    return { reg, bold };
  })().catch((e) => { ready = null; console.error(e); throw new Error('PDF를 만들 준비를 하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'); }));

  const dot = (d) => d.replace(/-/g, '.');
  const pct = (n, all) => all ? `${(n / all * 100).toFixed(1)}%` : '-';

  /** o: { city: 표시 이름, from, to: 'YYYY-MM-DD', company, data: manager_city_report 결과 } → jsPDF 문서 */
  async function build(o) {
    const fonts = await load(), r = o.data;
    const doc = new global.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    doc.addFileToVFS('r.ttf', fonts.reg); doc.addFont('r.ttf', 'Nanum', 'normal');
    doc.addFileToVFS('b.ttf', fonts.bold); doc.addFont('b.ttf', 'Nanum', 'bold');
    const L = 18, W = 174, NAVY = [40, 58, 110], LINE = [205, 211, 224];
    const text = (s, x, y, size, style, color, opt) => { doc.setFont('Nanum', style || 'normal'); doc.setFontSize(size); doc.setTextColor(...(color || [30, 36, 50])); doc.text(s, x, y, opt); };
    let y = 30;
    text('AI 학습 지원 서비스 이용 실적 보고서', 105, y, 19, 'bold', NAVY, { align: 'center' });
    text(o.city, 105, y + 9, 13, 'bold', null, { align: 'center' });
    doc.setDrawColor(...NAVY); doc.setLineWidth(0.6); doc.line(L, y + 15, L + W, y + 15);
    y += 21;

    const grid = (opt) => {
      doc.autoTable(Object.assign({
        startY: y, margin: { left: L, right: L, top: 20, bottom: 20 }, theme: 'grid', rowPageBreak: 'avoid',
        styles: { font: 'Nanum', fontSize: 9.5, cellPadding: 2.3, lineColor: LINE, lineWidth: 0.2, textColor: [30, 36, 50], valign: 'middle' },
        headStyles: { fontStyle: 'bold', fillColor: [232, 237, 248], textColor: NAVY, halign: 'center' },
      }, opt));
      y = doc.lastAutoTable.finalY + 11;
    };
    const section = (title) => { if (y > 245) { doc.addPage(); y = 24; } text(title, L, y, 12, 'bold', NAVY); y += 3.5; };
    /** 첫 칸은 이름, 나머지는 숫자인 표 */
    const list = (title, head, rows, width) => {
      section(title);
      const col = { 0: { halign: 'left' } }; head.slice(1).forEach((_, i) => { col[i + 1] = { halign: 'right', cellWidth: width }; });
      grid(rows.length ? { head: [head], body: rows, columnStyles: col }
        : { head: [head], body: [[{ content: '이용 내역이 없습니다.', colSpan: head.length, styles: { halign: 'center' } }]] });
    };

    const label = { fontStyle: 'bold', fillColor: [245, 247, 252], cellWidth: 34 };
    grid({ body: [['보고 기간', `${dot(o.from)} ~ ${dot(o.to)}`, '발행일', dot(fmtDate(Date.now()))]].concat(o.company ? [['제출', { content: o.company, colSpan: 3 }]] : []), columnStyles: { 0: label, 2: label } });

    section('1. 요약');
    const right = { halign: 'right', cellWidth: 53 };
    grid({
      body: [
        ['등록 학교', `${num(r.schools.length)}곳`, '등록 선생님', `${num(r.teachers)}명`],
        ['등록 학생', `${num(r.students)}명`, '이용 학생', `${num(r.active)}명`],
        ['AI 이용 건수', `${num(r.total)}건`, '이용 학생 1인당', r.active ? `${(r.total / r.active).toFixed(1)}건` : '-'],
        ['충전 포인트', `${num(r.charged)}p`, '사용 포인트', `${num(r.points)}p`],
        ['현재 잔액', `${num(r.balance)}p`, '', ''],
      ], columnStyles: { 0: label, 1: right, 2: label, 3: right },
    });
    list('2. 월별 이용 현황', ['월', '이용 학생', '이용 건수', '사용 포인트'], r.months.map((m) => [m.month.replace('-', '년 ').replace(/ 0?(\d+)$/, ' $1월'), `${num(m.active)}명`, `${num(m.total)}건`, `${num(m.points)}p`]), 42);
    const share = (map, names) => { const all = Object.values(map).reduce((a, b) => a + b, 0); return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([k, n]) => [names[k] || k, `${num(n)}건`, pct(n, all)]); };
    list('3. 기능별 이용 현황', ['기능', '이용 건수', '비율'], share(r.features, Store.FEATURES), 42);
    list('4. 과목별 문제 풀이', ['과목', '풀이 건수', '비율'], share(r.subjects, Store.SUBJECTS), 42);
    list('5. 학교별 이용 현황', ['학교', '등록 학생', '이용 학생', '이용 건수', '사용 포인트'], r.schools.map((s) => [s.name, `${num(s.students)}명`, `${num(s.active)}명`, `${num(s.total)}건`, `${num(s.points)}p`]), 28);

    const tests = r.tests || [];
    if (tests.length) {
      list('6. 진단 평가 결과', ['과목', '응시 학생', '비교 학생', '학기 초 평균', '학기 말 평균', '향상'], tests.map((t) => [Store.SUBJECTS[t.subject] || t.subject, `${num(t.taken)}명`, `${num(t.both)}명`]
        .concat(t.both ? [`${Number(t.pre).toFixed(1)}점`, `${Number(t.post).toFixed(1)}점`, `${t.post - t.pre > 0 ? '+' : ''}${(t.post - t.pre).toFixed(1)}점`] : ['-', '-', '-'])), 27);
    }

    if (y > 262) { doc.addPage(); y = 24; }
    text(['※ 등록 학교·선생님·학생 수와 현재 잔액은 발행일 기준이며, 나머지는 보고 기간 기준입니다.', '※ 처리에 실패해 포인트를 돌려준 건은 제외했습니다.'].concat(tests.length ? ['※ 진단 평가는 100점 기준이며, 학기 초와 학기 말 평가를 모두 본 학생(비교 학생)의 평균을 비교했습니다.'] : []), L, y - 3, 8.5, 'normal', [90, 98, 115], { lineHeightFactor: 1.6 });

    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) { doc.setPage(i); text(`${i} / ${pages}`, 105, 287, 8.5, 'normal', [90, 98, 115], { align: 'center' }); }
    doc.setProperties({ title: `${o.city} AI 학습 지원 서비스 이용 실적 보고서` });
    return doc;
  }

  global.Report = {
    build,
    async save(o) { (await build(o)).save(`${o.city.replace(/\s+/g, '_')}_이용실적보고서_${o.from.replace(/-/g, '')}-${o.to.replace(/-/g, '')}.pdf`); },
  };
})(window);
