/* =========================================================================
 * manager.js — 최고관리자 화면
 * ========================================================================= */
(function () {
  'use strict';
  const { $, $$, toast, modal, confirmBox, go, busy } = UI;
  const A = Store.Manager;
  const { esc, num, fmtDateTime, fmtDate } = Store.util;
  const SUBJ = Store.SUBJECTS, FEAT = Store.FEATURES;
  const app = document.getElementById('app');

  if (localStorage.getItem('aistudy_theme') === 'dark') document.documentElement.classList.add('dark');

  const MENU = [
    { key: 'dashboard', label: '대시보드', ico: '◉' },
    { key: 'city', label: '지자체 관리', ico: '▦', items: [['schooloverview', '학교 현황'], ['cityadmin', '지자체 추가·상태'], ['citycontract', '포인트·계약']] },
    { key: 'accounts', label: '계정 발급', ico: '✎', items: [['invites', '학교 초대 코드'], ['teachers', '선생님'], ['limits', '이용 한도']] },
    { key: 'stats', label: '통계', ico: '▥', items: [['citystats', '지자체별 통계'], ['schoolstats', '학교별 통계'], ['studentstats', '학생별 통계'], ['learningstats', '학습 통계'], ['cityreport', '실적 보고서']] },
    { key: 'system', label: '시스템 설정', ico: '⚙', items: [['systemsettings', 'AI 포인트 단가'], ['aimodelsetting', 'AI 모델 관리']] },
  ];
  const LEVEL_EN = { elementary: '초등학교', middle: '중학교', high: '고등학교' };

  // ---------------------------------------------------------------- 셸
  function shell(route, section, title, inner) {
    const me = A.me();
    const grp = MENU.find((g) => g.items && g.items.some(([k]) => k === route.split('/')[0]));
    app.innerHTML = `
      <div class="layout">
        <aside class="side">
          <div class="logo">AI 학습인지</div>
          ${MENU.map((g) => g.items ? `
            <div class="grp ${grp === g ? 'open' : ''}"><button type="button"><span class="ico">${g.ico}</span>${g.label}<span class="car">›</span></button>
              <div class="sub">${g.items.map(([k, l]) => `<a href="#/${k}" class="${route.split('/')[0] === k ? 'on' : ''}">${l}</a>`).join('')}</div></div>`
            : `<a href="#/${g.key}" class="${route === g.key ? 'on' : ''}"><span class="ico">${g.ico}</span>${g.label}</a>`).join('')}
        </aside>
        <div class="main">
          <header class="topbar">
            <button class="btn-icon" data-act="side" aria-label="메뉴 접기">☰</button>
            <div class="grow"></div>
            <button class="btn-icon" ${document.documentElement.requestFullscreen ? '' : 'hidden'} data-act="full" aria-label="전체화면">⛶</button>
            <button class="btn-icon" data-act="theme" aria-label="다크모드">☾</button>
            <div class="user-dd"><button type="button">${esc(me.name)}님 ▾</button><div class="menu"><button data-act="reload">새로고침</button><button data-act="pw">비밀번호 변경</button><button data-act="logout">로그아웃</button></div></div>
          </header>
          <div class="ptitle"><h2>${title}</h2>${section === title ? '' : `<div class="crumb">${section}</div>`}</div>
          <div class="content">${inner}</div>
          <footer class="foot">${UI.COPYRIGHT}</footer>
        </div>
      </div>`;
    $$('.side .grp>button').forEach((b) => b.onclick = () => b.parentElement.classList.toggle('open'));
    $('[data-act="side"]').onclick = () => { document.body.classList.toggle(window.innerWidth <= 760 ? 'side-open' : 'collapsed'); };
    document.body.classList.remove('side-open'); // 메뉴를 골라 화면이 바뀌면 닫는다
    $('[data-act="full"]').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };
    $('[data-act="theme"]').onclick = () => { const d = document.documentElement.classList.toggle('dark'); localStorage.setItem('aistudy_theme', d ? 'dark' : 'light'); };
    const dd = $('.user-dd');
    $('button', dd).onclick = (e) => { e.stopPropagation(); document.body.classList.remove('side-open'); dd.classList.toggle('open'); };
    document.onclick = (e) => {
      dd.classList.remove('open');
      if (!e.target.closest('.side .grp>button, [data-act="side"]')) document.body.classList.remove('side-open');
    };
    $('[data-act="logout"]').onclick = async () => { await A.logout(); go('login'); };
    $('[data-act="pw"]').onclick = () => UI.passwordModal(A.changePassword);
    $('[data-act="reload"]').onclick = async () => { try { await Store.sync(true); route0(); toast('최신 데이터로 갱신했어요.'); } catch (e) { toast(e.message, true); } };
  }

  /** 정렬·검색 가능한 표. cols: [{key,label,sort?,render?}], rows: object[] */
  /** 표가 자리보다 넓으면 옆으로 밀지 않고 볼 수 있게 한 줄을 카드 하나로 쌓는다 */
  function fitTable(el) {
    const w = $('.tbl-wrap', el);
    w.classList.remove('stack');
    if (w.scrollWidth > w.clientWidth + 1) w.classList.add('stack');
  }
  function table(el, cols, rows, opts) {
    opts = opts || {};
    let sortKey = null, dir = 1, q = '';
    function draw() {
      let list = opts.filter ? rows.filter(opts.filter) : rows.slice();
      if (q && opts.searchText) list = list.filter((r) => opts.searchText(r).toLowerCase().includes(q.toLowerCase()));
      if (sortKey) { const c = cols.find((x) => x.key === sortKey); list.sort((a, b) => { const va = c.sort(a), vb = c.sort(b); return (va > vb ? 1 : va < vb ? -1 : 0) * dir; }); }
      const row = (r) => `<tr>${cols.map((c) => `<td class="${c.cls || ''}${c.key === 'name' ? ' t-name' : ''}" data-l="${c.label}">${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}</tr>`;
      const g = opts.group, groups = {};
      let html;
      if (g) {
        list.forEach((r) => (groups[g.name(r)] = groups[g.name(r)] || []).push(r));
        html = Object.keys(groups).sort((a, b) => a.localeCompare(b)).map((k) => {
          const open = g.isOpen(k, q);
          return `<tr class="t-grp"><td colspan="${cols.length}"><div><button type="button" data-grp="${esc(k)}" aria-expanded="${open}"><b>${esc(k)}</b><span>${g.summary(groups[k])}</span></button>${g.action ? `<button class="btn btn-outline btn-sm" type="button" data-gact="${esc(k)}">${g.action}</button>` : ''}</div></td></tr>${open ? groups[k].map(row).join('') : ''}`;
        }).join('');
      } else html = list.map(row).join('');
      el.querySelector('tbody').innerHTML = list.length ? html
        : `<tr><td colspan="${cols.length}" class="empty">${opts.empty || '데이터가 없습니다.'}</td></tr>`;
      if (g) $$('[data-grp]', el).forEach((b) => b.onclick = () => { g.toggle(b.dataset.grp); draw(); });
      if (g && g.action) $$('[data-gact]', el).forEach((b) => b.onclick = () => g.onAction(b.dataset.gact, groups[b.dataset.gact]));
      fitTable(el);
      if (opts.onDraw) opts.onDraw(el, list.length);
    }
    el.innerHTML = `<div class="tbl-wrap"><table><thead><tr>${cols.map((c) => `<th data-k="${c.key}" class="${c.sort ? 'sortable' : ''}">${c.label}</th>`).join('')}</tr></thead><tbody></tbody></table></div>`;
    $$('th.sortable', el).forEach((th) => th.onclick = () => {
      const k = th.dataset.k; dir = sortKey === k ? -dir : 1; sortKey = k;
      $$('th', el).forEach((x) => x.classList.remove('asc', 'desc')); th.classList.add(dir === 1 ? 'asc' : 'desc'); $$('th', el).forEach((x) => x.removeAttribute('aria-sort')); th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending'); draw();
    });
    $$('th.sortable', el).forEach((th) => { th.tabIndex = 0; th.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); th.click(); } }; });
    if (opts.search) { q = opts.search.value.trim(); opts.search.oninput = (e) => { q = e.target.value.trim(); draw(); }; }
    draw();
    let width = el.clientWidth;
    new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; fitTable(el); } }).observe(el);
    return draw;
  }
  // 학교 목록 필터. 저장한 뒤 화면을 다시 그리거나 다른 학교 화면으로 가도 고른 조건을 유지한다
  const sf = { city: '', level: '', use: '', q: '' };
  const sfOptions = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
  function schoolFilterBar() {
    const cities = A.cities().map((c) => [c.code, c.name]).sort((a, b) => a[1].localeCompare(b[1]));
    if (!cities.some((c) => c[0] === sf.city)) sf.city = '';
    return `<div class="filters">
      <select class="select" data-sf="city" aria-label="지자체">${sfOptions([['', '전체 지자체'], ...cities], sf.city)}</select>
      <select class="select" data-sf="level" aria-label="학교급">${sfOptions([['', '전체 학교급'], ...Object.entries(LEVEL_EN)], sf.level)}</select>
      <select class="select" data-sf="use" aria-label="이용 여부">${sfOptions([['', '이용 여부 전체'], ['y', '이용 중인 학교'], ['n', '아직 안 쓰는 학교']], sf.use)}</select>
      <input class="input" id="q" value="${esc(sf.q)}" placeholder="학교·지역 이름 검색"><span id="cnt"></span></div>`;
  }
  /** school: 행 → 학교, using: 행 → 이용 중인지 */
  const schoolFilter = (school, using) => (r) => (!sf.city || school(r).cityCode === sf.city) && (!sf.level || school(r).level === sf.level) && (!sf.use || using(r) === (sf.use === 'y'));
  /** 학교를 지자체별로 묶는다. 평소에는 접어 두고, 검색하거나 조건을 고르면 결과가 보이게 펼친다 */
  const flipped = new Set();
  let flippedFor = '';
  const cityGroup = (summary) => ({
    name: (r) => r.cityName, summary,
    isOpen(k, q) {
      const cond = [sf.city, sf.level, sf.use, q].join('');
      if (cond !== flippedFor) { flipped.clear(); flippedFor = cond; }
      return flipped.has(k) !== !!cond;
    },
    toggle(k) { if (!flipped.delete(k)) flipped.add(k); },
  });
  const sum = (rows, key) => num(rows.reduce((n, r) => n + r[key], 0));
  function bindSchoolFilter(draw) {
    $$('[data-sf]').forEach((x) => x.onchange = () => { sf[x.dataset.sf] = x.value; draw(); });
    $('#q').addEventListener('input', (e) => { sf.q = e.target.value.trim(); });
  }

  const statusBadge = (s) => s === 'active' ? '<span class="badge green">활성</span>' : '<span class="badge gray">비활성</span>';
  const featCols = [
    { key: 'solve', label: '문제 풀이', sort: (r) => r.solve, render: (r) => `${r.solve}건` },
    { key: 'similar', label: '유사문제 추천', sort: (r) => r.similar, render: (r) => `${r.similar}건` },
    { key: 'chat', label: 'AI 채팅 답변', sort: (r) => r.chat, render: (r) => `${r.chat}건` },
    { key: 'recommend', label: '추천 학습', sort: (r) => r.recommend, render: (r) => `${r.recommend}건` },
    { key: 'homework', label: '숙제 만들기', sort: (r) => r.homework, render: (r) => `${r.homework}건` },
    { key: 'diagnosis', label: '진단 평가 만들기', sort: (r) => r.diagnosis, render: (r) => `${r.diagnosis}건` },
  ];

  // ---------------------------------------------------------------- 로그인
  function pageLogin() {
    if (A.me()) return go('dashboard');
    app.innerHTML = `<div class="m-auth"><form id="f" novalidate>
      <h1>AI 학습인지 관리자</h1><p>관리자 계정으로 로그인하세요</p>
      <div class="field"><label>아이디 또는 이메일</label><input class="input" id="id" autocomplete="username"></div>
      <div class="field"><label>비밀번호</label><input class="input" id="pw" type="password" autocomplete="current-password"></div>
      <div class="err" id="e"></div>
      <button class="btn btn-primary btn-block">로그인</button>
      </form>${UI.COPYRIGHT}</div>`;
    $('#f').onsubmit = (e) => { e.preventDefault(); $('#e').textContent = ''; busy($('#f button'), async () => { await A.login($('#id').value.trim(), $('#pw').value); go('dashboard'); }, (msg) => { $('#e').textContent = msg; }); };
  }

  // ---------------------------------------------------------------- 대시보드
  function pageDashboard() {
    const d = A.dashboard();
    const burnLabel = { safe: ['안정적', 'green'], warn: ['주의', 'amber'], danger: ['재계약 필요', 'red'] };
    shell('dashboard', '대시보드', '대시보드', `
      <div class="banner"><span class="ic">✦</span><h3>이번 달 학생 ${d.activeStudents}명이 총 ${d.monthCount}건의 학습을 진행했습니다.</h3><a href="#/studentstats">👤 지원은 했지만 사용하지 않는 학생 ${d.unused}명 →</a></div>
      ${d.topSubject ? `<div class="insight"><span class="ic">💡</span><div style="flex:1"><p><b>${d.topSubject.name} 과목 질문이 전체의 ${d.topSubject.pct.toFixed(1)}%</b>를 차지하고 있어요. ${d.topSubject.pct > 60 ? '특정 과목에 편중되고 있으니 콘텐츠·강사 리소스 확대 편성을 검토해보세요.' : '과목별 이용이 고르게 분포되어 있어요.'}</p><div class="bar"><i style="width:${d.topSubject.pct}%"></i></div></div><a class="btn btn-outline btn-sm" href="#/learningstats">과목별 통계 보기</a></div>` : ''}
      <div class="row c-4">
        <div class="card stat"><span class="ic i-1">🏛</span><div><small>등록 지자체</small><b>${d.cityCount}<span>개</span></b></div></div>
        <div class="card stat"><span class="ic i-2">📄</span><div><small>활성 계약</small><b>${d.activeContracts}<span>건</span></b></div></div>
        <div class="card stat"><span class="ic i-3">💳</span><div><small>전체 유통 잔액</small><b>${num(d.totalBalance)}<span>p</span></b></div></div>
        <div class="card stat"><span class="ic i-4">🔥</span><div><small>이번 달 소진액</small><b>${num(d.monthSpent)}<span>p</span></b></div></div>
      </div>
      <div class="row c-8-4">
        <div class="card"><div class="card-h"><h3>최근 30일 시스템 AI 사용 트래픽</h3></div><div class="card-b"><div id="ch-traffic" style="height:300px"></div></div></div>
        <div class="card"><div class="card-h"><h3>지자체별 포인트 점유율</h3></div><div class="card-b"><div id="ch-share"></div><div id="lg-share"></div></div></div>
      </div>
      <div class="card"><div class="card-h"><h3>포인트 소진 속도 경보 <small>최근 30일 기준</small></h3></div>
        ${d.burn.sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9)).map((b) => `<div class="alert-row ${b.level}"><b>${esc(b.city.name)}</b><span>잔액 ${num(b.city.balance)}p · 30일간 ${num(b.spent)}p 소진</span><span class="badge ${burnLabel[b.level][1]}">${burnLabel[b.level][0]}${b.days != null ? ` (약 ${b.days.toFixed(1)}일)` : ''}</span></div>`).join('')}
      </div>`);
    Charts.line($('#ch-traffic'), d.traffic, { height: 300, every: 3 });
    const share = d.share.filter((s) => s.value > 0);
    Charts.donut($('#ch-share'), share);
    $('#lg-share').innerHTML = Charts.legend(share);
  }

  // ---------------------------------------------------------------- 학교 현황
  function pageSchools() {
    shell('schooloverview', '지자체 관리', '학교 현황', `
      <div class="card"><div class="card-h"><h3>전체 학교</h3><button class="btn btn-primary btn-sm" type="button" id="sync">학교 목록 불러오기</button></div>${schoolFilterBar()}<div id="t"></div></div>`);
    const draw = table($('#t'), [
      { key: 'name', label: '학교명', sort: (r) => r.name },
      { key: 'level', label: '학교급', sort: (r) => r.level, render: (r) => LEVEL_EN[r.level] },
      { key: 'region', label: '지역', sort: (r) => r.region },
      { key: 'students', label: '학생수(활성)', sort: (r) => r.students, render: (r) => `${r.students}명 (${r.active}명)` },
      { key: 'monthUsage', label: '이번 달 사용량', sort: (r) => r.monthUsage, render: (r) => `${r.monthUsage}건` },
      { key: 'limit', label: '사용 한도', render: (r) => r.limit ? `${num(r.limit)}건` : '무제한' },
      { key: 'status', label: '상태', render: (r) => statusBadge(r.status) },
      { key: 'act', label: '', render: (r) => `<button class="btn btn-outline btn-sm" data-lim="${r.id}">한도 설정</button>` },
    ], A.schoolRows(), {
      search: $('#q'), searchText: (r) => r.cityName + r.name + r.region,
      group: Object.assign(cityGroup((l) => `학교 ${num(l.length)}곳 · 학생 ${sum(l, 'students')}명 · 이번 달 ${sum(l, 'monthUsage')}건`), { action: '한도 일괄 설정', onAction: openLimits }),
      filter: schoolFilter((r) => r, (r) => r.students > 0), empty: '조건에 맞는 학교가 없습니다.',
      onDraw: (el, n) => { $('#cnt').textContent = `${num(n)}곳`; $$('[data-lim]', el).forEach((b) => b.onclick = () => openLimit(b.dataset.lim)); },
    });
    bindSchoolFilter(draw);
    $('#sync').onclick = (e) => busy(e.currentTarget, async () => {
      const r = await A.syncSchools();
      if (location.hash === '#/schooloverview') pageSchools();
      toast(r.added || r.updated ? `새 학교 ${r.added}곳을 추가하고 ${r.updated}곳의 정보를 고쳤어요.` : `전국 학교 ${num(r.total)}곳을 확인했어요. 이미 최신이에요.`);
      if (r.skipped.length) console.warn('주소를 알 수 없어 뺀 학교', r.skipped);
      if (r.missing.length) modal(`<div class="modal-h"><h3>나이스에 없는 학교 ${r.missing.length}곳</h3><button class="btn-icon" type="button" data-close>✕</button></div><div class="modal-b"><p>${r.missing.map(esc).join(', ')}</p><p class="hint">지우지 않고 그대로 두었어요.</p></div>`);
    });
  }
  const openLimit = (id) => openLimits(Store.school(id).name, [Store.school(id)]);
  /** 학교 한 곳 또는 묶음에 보이는 학교 모두의 한도. rows: [{ id, limit, cityCode }] */
  function openLimits(name, rows) {
    const many = name !== rows[0].name, same = rows.every((r) => r.limit === rows[0].limit), all = A.schoolRows().filter((r) => r.cityCode === rows[0].cityCode).length;
    const m = modal(`<div class="modal-h"><h3>${esc(name)} · 월 사용 한도</h3><button class="btn-icon" data-close>✕</button></div>
      <form data-f novalidate><div class="modal-b"><div class="field"><label>${many ? '학교마다 ' : ''}한 달 최대 사용 건수</label><input class="input" type="number" min="1" step="1" name="n" value="${same && rows[0].limit || ''}" placeholder="비워두면 무제한"></div>
        <p class="hint">학교 전체 학생의 AI 사용 건수를 합산하며, 매월 1일에 다시 시작돼요.</p>
        ${many && rows.length < all ? `<p class="hint">지금 검색 조건에 맞는 ${num(rows.length)}곳만 바뀌어요. (전체 ${num(all)}곳)</p>` : ''}
        ${many && !same ? '<p class="hint">학교마다 따로 정해 둔 한도도 이 값으로 바뀌어요.</p>' : ''}<div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-outline" type="button" data-close>취소</button><button class="btn btn-primary" type="submit">${many ? `학교 ${num(rows.length)}곳에 저장` : '저장'}</button></div></form>`);
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault();
      const raw = e.target.n.value.trim(), v = Number(raw);
      if (e.target.n.validity.badInput || (raw && (!Number.isInteger(v) || v < 1 || v > 2147483647))) return ($('[data-e]', m.el).textContent = '1 이상의 정수를 입력하거나 비워두세요.');
      busy($('button[type=submit]', m.el), async () => { await A.saveLimitsFor(rows.map((r) => r.id), v); m.close(); toast(many ? `학교 ${num(rows.length)}곳의 한도를 저장했어요.` : '한도를 저장했어요.'); pageSchools(); });
    };
  }

  // ---------------------------------------------------------------- 관리자 계정
  function pageCityAdmin() {
    shell('cityadmin', '지자체 관리', '지자체 추가·상태', `
      <div class="row c-4-8">
        <form class="card" id="f" novalidate><div class="card-h"><h3>지자체 추가</h3></div><div class="card-b">
          <div class="field"><label for="rs">시·도</label><select class="select" id="rs"><option value="">전국</option></select></div>
          <div class="field"><label for="rq">이름 검색</label><input class="input" id="rq" autocomplete="off" placeholder="예) 전라남도, 구미시, 수성구"></div>
          <div id="rl" class="region-list"></div>
          <div id="pick" hidden>
            <div class="field"><span class="label">추가할 지자체</span><b id="pn"></b> <button class="btn btn-outline btn-sm" type="button" id="unpick">다시 고르기</button></div>
            <div class="field"><label>로고 이미지 (선택)</label><input class="input" type="file" name="logo" accept="image/png,image/jpeg"></div>
            <button class="btn btn-primary btn-block">추가</button></div>
          <div class="err" id="e"></div></div></form>
        <div class="card"><div class="card-h"><h3>지자체 목록</h3><input class="input search" id="q" placeholder="검색..."></div><div id="t"></div></div>
      </div>`);
    const draw = () => table($('#t'), [
      { key: 'name', label: '지자체', sort: (c) => c.name, render: (c) => `${esc(c.name)} <small style="color:var(--text-3)">(${esc(c.code)})</small>` },
      { key: 'logo', label: '로고', render: (c) => c.logo ? `<img class="logo-thumb" src="${esc(c.logo)}" alt="">` : '기본' },
      { key: 'balance', label: '잔액', sort: (c) => c.balance, render: (c) => `${num(c.balance)}p` },
      { key: 'status', label: '상태', render: (c) => statusBadge(c.status) },
      { key: 'act', label: '', render: (c) => `<button class="btn btn-outline btn-sm" data-logo="${c.code}">로고 변경</button> <button class="btn btn-outline btn-sm" data-tg="${c.code}">${c.status === 'active' ? '비활성화' : '활성화'}</button>` },
    ], A.cities(), {
      search: $('#q'), searchText: (c) => c.name + c.code,
      onDraw: (el) => {
        $$('[data-logo]', el).forEach((b) => b.onclick = () => openLogo(Store.city(b.dataset.logo), draw));
        $$('[data-tg]', el).forEach((b) => b.onclick = async () => {
          const c = Store.city(b.dataset.tg);
          if (c.status === 'active' && !await confirmBox('지자체 비활성화', `${esc(c.name)}의 선생님과 학생이 모두 AI를 쓸 수 없게 돼요.`, '비활성화', true)) return;
          busy(b, async () => { const s = await A.toggleCity(c.code); toast(s === 'active' ? '활성화했어요.' : '비활성화했어요.'); draw(); });
        });
      },
    });
    draw();
    let regions = null, picked = null, turn = 0;
    const search = async () => {
      const my = ++turn, q = $('#rq').value.trim().replace(/\s+/g, ' ');
      picked = null; $('#pick').hidden = true; $('#e').textContent = '';
      try {
        regions = regions || await A.regions();
        if (my !== turn || !$('#rl')) return;
        if (!regions.length) return ($('#e').textContent = '학교 현황에서 학교 목록 불러오기를 먼저 눌러 주세요.');
        const sido = $('#rs');
        if (sido.options.length === 1) sido.insertAdjacentHTML('beforeend', [...new Set(regions.map((r) => r.sido))].map((s) => `<option>${esc(s)}</option>`).join(''));
        const items = regions.filter((r) => (!sido.value || r.sido === sido.value) && q.split(' ').every((w) => r.search.includes(w) || (w.length > 3 && r.sido.includes(w))));
        $('#rl').innerHTML = items.length ? items.map((r, i) => `<button type="button" data-i="${i}" ${r.state ? 'disabled' : ''}><span><b>${esc(r.title)}</b><small>학교 ${num(r.schools)}곳</small></span>${r.state ? `<span class="badge green">${r.state === 'active' ? '서비스 중' : '시·도 전체에 포함'}</span>` : ''}</button>`).join('') : '<p class="hint">검색 결과가 없어요.</p>';
        $$('#rl [data-i]').forEach((b) => b.onclick = () => {
          picked = items[b.dataset.i];
          $('#pn').textContent = `${picked.title} (학교 ${num(picked.schools)}곳)`; $('#pick').hidden = false; $('#rl').innerHTML = '';
        });
      } catch (err) { if (my === turn && $('#e')) $('#e').textContent = err.message; }
    };
    search();
    $('#rs').onchange = search; $('#unpick').onclick = search;
    let timer;
    $('#rq').oninput = () => { clearTimeout(timer); timer = setTimeout(() => { if ($('#rq')) search(); }, 250); };
    $('#f').onsubmit = async (e) => {
      e.preventDefault(); if (!picked) return search();
      const region = picked, file = e.target.elements.logo.files[0];
      busy($('#f .btn-block'), async () => { const logo = file ? await UI.readLogo(file) : ''; const r = await A.addRegion(region, regions, logo); toast(`추가했어요: ${r.name}. 포인트·계약에서 계약을 시작해 주세요.`); if (location.hash === '#/cityadmin') pageCityAdmin(); }, (msg) => { $('#e').textContent = msg; });
    };
  }

  function openLogo(c, done) {
    const m = modal(`<div class="modal-h"><h3>${esc(c.name)} 로고</h3><button class="btn-icon" type="button" data-close aria-label="닫기">✕</button></div>
      <form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="logo-view" data-v></div>
        <input type="file" accept="image/png,image/jpeg" hidden data-file>
        <button class="btn btn-outline btn-block" type="button" data-pick>이미지 선택</button>
        ${c.logo ? '<button class="btn btn-outline btn-block" type="button" data-clear style="margin-top:8px">기본 로고로 되돌리기</button>' : ''}
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-outline" type="button" data-close>취소</button><button class="btn btn-primary" type="submit" disabled>저장</button></div></form>`);
    const file = $('[data-file]', m.el), save = $('[type=submit]', m.el), err = (msg) => { $('[data-e]', m.el).textContent = msg; };
    let logo = c.logo;
    const show = () => { $('[data-v]', m.el).innerHTML = logo ? `<img src="${esc(logo)}" alt="">` : '🤖'; save.disabled = logo === c.logo; };
    show();
    $('[data-pick]', m.el).onclick = () => file.click();
    file.onchange = async () => {
      const f = file.files[0]; file.value = ''; if (!f) return;
      err(''); try { logo = await UI.readLogo(f); show(); } catch (e) { err(e.message); }
    };
    if (c.logo) $('[data-clear]', m.el).onclick = () => { err(''); logo = ''; show(); };
    $('[data-f]', m.el).onsubmit = (e) => { e.preventDefault(); busy(save, async () => { await A.saveCityLogo(c.code, logo); m.close(); toast('로고를 저장했어요.'); done(); }, err); };
  }

  // ---------------------------------------------------------------- 포인트·계약
  function pageContract() {
    shell('citycontract', '지자체 관리', '포인트·계약', `
      <div class="card"><div class="card-h"><h3>지자체별 포인트·계약 현황</h3></div><div id="t"></div></div>`);
    const draw = () => table($('#t'), [
      { key: 'name', label: '지자체', sort: (c) => c.name },
      { key: 'balance', label: '현재 잔액', sort: (c) => c.balance, render: (c) => `<b>${num(c.balance)}p</b>` },
      { key: 'monthly', label: '월 계약액', sort: (c) => c.monthly, render: (c) => `${num(c.monthly)}p` },
      { key: 'period', label: '계약 기간', render: (c) => `${c.start || ''} ~ ${c.end || ''}` },
      { key: 'ca', label: '계약 상태', render: (c) => c.contractActive ? '<span class="badge green">활성</span>' : '<span class="badge blue">비활성</span>' },
      { key: 'act', label: '', render: (c) => `<button class="btn btn-outline btn-sm" data-ct="${c.code}">충전·계약 관리</button>` },
    ], A.cities().slice().sort((a, b) => a.name.localeCompare(b.name)), {
      onDraw: (el) => {
        $$('[data-ct]', el).forEach((b) => b.onclick = () => openContract(b.dataset.ct, draw));
      },
    });
    draw();
  }
  function openContract(code, after) {
    const c = Store.city(code);
    const log = A.chargeLog(code).slice(-5).reverse();
    const m = modal(`<div class="modal-h"><h3>${esc(c.name)} · 충전/계약 관리</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b">
        <div class="stat" style="padding:0 0 16px"><span class="ic i-3">💳</span><div><small>현재 잔액</small><b data-bal>${num(c.balance)}<span>p</span></b></div></div>
        <h4 style="margin-bottom:8px">수동 포인트 충전</h4>
        <div style="display:flex;gap:8px"><input class="input" type="number" min="1" step="1" data-amt placeholder="충전량 입력"><button class="btn btn-primary" data-charge>충전</button></div>
        ${log.length ? `<p class="hint" style="margin-top:8px">최근 충전: ${log.map((l) => `${fmtDate(l.at)} +${num(l.amount)}p`).join(' · ')}</p>` : ''}
        <h4 style="margin:22px 0 8px;padding-top:16px;border-top:1px solid var(--line-2)">월 계약 정보</h4>
        <form data-f novalidate>
          <div class="field"><label>월 계약액</label><input class="input" type="number" min="0" name="monthly" value="${c.monthly}"></div>
          <div class="row c-2" style="gap:12px"><div class="field"><label>계약 시작일</label><input class="input" type="date" name="start" value="${c.start}"></div><div class="field"><label>계약 종료일</label><input class="input" type="date" name="end" value="${c.end}"></div></div>
          <div class="field"><label>계약 상태</label><select class="select" name="active"><option value="true" ${c.contractActive ? 'selected' : ''}>활성</option><option value="false" ${!c.contractActive ? 'selected' : ''}>비활성</option></select></div>
          <div class="err" data-e></div>
          <button class="btn btn-primary btn-block">계약 정보 저장</button>
        </form></div>`, { onClose: after });
    $('[data-charge]', m.el).onclick = async (e) => {
      const btn = e.currentTarget;
      const amt = Number($('[data-amt]', m.el).value);
      if (!Number.isSafeInteger(amt) || amt <= 0 || amt > 1000000000) return toast('충전량은 1~10억 사이의 정수로 입력하세요.', true);
      if (!(await confirmBox('포인트 충전', `${esc(c.name)}에 <b>${num(amt)}p</b>를 충전할까요? 충전한 뒤에는 되돌릴 수 없어요.`, '충전'))) return;
      let bal;
      if (!(await busy(btn, async () => { bal = await A.chargePoints(code, amt); }))) return;
      $('[data-bal]', m.el).innerHTML = `${num(bal)}<span>p</span>`; $('[data-amt]', m.el).value = '';
      toast(`${num(amt)}p 충전했어요.`);
    };
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault(); const f = e.target;
      const mon = Number(f.monthly.value);
      if (!Number.isInteger(mon) || mon < 0 || mon > 2000000000) return ($('[data-e]', m.el).textContent = '월 계약액은 0~20억 사이의 정수로 입력하세요.');
      if (f.start.value && f.end.value && f.start.value > f.end.value) return ($('[data-e]', m.el).textContent = '종료일은 시작일 이후여야 해요.');
      if (f.active.value === 'true' && (!f.start.value || !f.end.value)) return ($('[data-e]', m.el).textContent = '활성 계약은 계약 기간을 입력해야 해요.');
      busy($('.btn-block', f), async () => {
        await A.saveContract(code, { monthly: f.monthly.value, start: f.start.value, end: f.end.value, active: f.active.value });
        toast('계약 정보를 저장했어요.'); m.close();
      }, (msg) => { $('[data-e]', m.el).textContent = msg; });
    };
  }

  // ---------------------------------------------------------------- 지자체별 통계
  function pageCityStats() {
    const rows = A.cityStats();
    shell('citystats', '통계', '지자체별 통계', `
      <div class="card"><div class="card-h"><h3>지자체별 이번 달 포인트 사용량</h3></div><div class="card-b"><div id="ch" style="height:280px"></div></div></div>
      <div class="card"><div class="card-h"><h3>지자체별 AI 기능 사용 통계 (이번 달)</h3></div><div id="t"></div></div>`);
    Charts.bar($('#ch'), rows.map((r) => ({ label: r.city.name, value: r.points })), { height: 280, color: '#4b7bec', unit: 'p' });
    table($('#t'), [
      { key: 'name', label: '지자체', sort: (r) => r.city.name, render: (r) => esc(r.city.name) },
      { key: 'students', label: '학생수', sort: (r) => r.students, render: (r) => `${r.students}명` },
      { key: 'total', label: '총 사용 건수', sort: (r) => r.total, render: (r) => `${r.total}건` },
      { key: 'points', label: '총 차감 포인트', sort: (r) => r.points, render: (r) => `<b>${num(r.points)}p</b>` },
    ].concat(featCols), rows);
  }

  // ---------------------------------------------------------------- 학교별 통계
  function pageSchoolStats() {
    const rows = A.schoolRows();
    const used = rows.filter((r) => r.agg.total);
    const top = used.sort((a, b) => b.agg.total - a.agg.total).slice(0, 5).map((r) => ({ label: r.name, value: r.agg.total }));
    const byRegion = {}; rows.forEach((r) => { if (r.agg.total) { const k = `${r.cityName} ${r.region}`; byRegion[k] = (byRegion[k] || 0) + r.agg.total; } });
    const reg = Object.entries(byRegion).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value }));
    shell('schoolstats', '통계', '학교별 통계', `
      <div class="row c-2">
        <div class="card"><div class="card-h"><h3>학교별 이용률 Top 5 <small>(이번 달 · 실적 있는 학교만)</small></h3></div><div class="card-b"><div id="d1"></div><div id="l1"></div></div></div>
        <div class="card"><div class="card-h"><h3>읍면동별 이용률 <small>(이번 달 · 실적 있는 지역만)</small></h3></div><div class="card-b"><div id="d2"></div><div id="l2"></div></div></div>
      </div>
      <div class="card"><div class="card-h"><h3>학교별 AI 기능 사용 통계 (이번 달)</h3><input class="input search" id="q" placeholder="학교명 검색..."></div><div id="t"></div></div>`);
    const P = ['#405189', '#0ab39c', '#299cdb', '#f7b84b', '#f06548', '#6559cc'];
    top.forEach((x, i) => x.color = P[i]); reg.forEach((x, i) => x.color = P[i]);
    Charts.donut($('#d1'), top); $('#l1').innerHTML = top.length ? Charts.legend(top, { suffix: '건' }) : '';
    Charts.donut($('#d2'), reg); $('#l2').innerHTML = reg.length ? Charts.legend(reg, { suffix: '건' }) : '';
    table($('#t'), [
      { key: 'cityName', label: '지자체', sort: (r) => r.cityName },
      { key: 'name', label: '학교명', sort: (r) => r.name },
      { key: 'students', label: '학생수', sort: (r) => r.students, render: (r) => `${r.students}명` },
      { key: 'total', label: '총 사용 건수', sort: (r) => r.agg.total, render: (r) => `${r.agg.total}건` },
      { key: 'points', label: '총 차감 포인트', sort: (r) => r.agg.points, render: (r) => `<b>${num(r.agg.points)}p</b>` },
    ].concat(featCols.map((c) => ({ key: c.key, label: c.label, sort: (r) => r.agg[c.key], render: (r) => `${r.agg[c.key]}건` }))),
    rows.sort((a, b) => b.agg.total - a.agg.total), { search: $('#q'), searchText: (r) => r.name + r.cityName });
  }

  // ---------------------------------------------------------------- 학생별 통계
  const FLAG = { unused: ['미사용(가입만)', 'blue'], inactive14: ['14일 미접속', 'red'], dropout: ['중도포기', 'blue'], low: ['월 3회 이하', 'amber'] };
  function pageStudentStats() {
    const gaps = A.gapStudents();
    const cnt = (f) => gaps.filter((g) => g.flags.includes(f)).length;
    shell('studentstats', '통계', '학생별 통계', `
      <div class="row c-4">
        <div class="card stat"><span class="ic i-1">👤</span><div><small>가입 후 미사용</small><b>${cnt('unused')}<span>명</span></b></div></div>
        <div class="card stat"><span class="ic i-5">⏰</span><div><small>14일 미접속</small><b>${cnt('inactive14')}<span>명</span></b></div></div>
        <div class="card stat"><span class="ic i-3">↺</span><div><small>중도포기</small><b>${cnt('dropout')}<span>명</span></b></div></div>
        <div class="card stat"><span class="ic i-4">▾</span><div><small>월 3회 이하 사용</small><b>${cnt('low')}<span>명</span></b></div></div>
      </div>
      <div class="card"><div class="card-h"><h3>학습공백 자동 탐지 대상</h3><input class="input search" id="q1" placeholder="학생명/학교 검색..."></div><div id="t1"></div></div>
      <div class="card"><div class="card-h"><h3>학생별 AI 기능 사용 통계 (이번 달)</h3><input class="input search" id="q2" placeholder="이름/아이디/학교 검색..."></div><div id="t2"></div></div>`);
    const gradeTxt = (s) => s.grade ? `${s.grade}학년` : '-';
    const detail = (s) => `<a class="btn btn-soft btn-sm" href="#/studentstats/${s.id}">상세</a>`;
    table($('#t1'), [
      { key: 'name', label: '학생명', sort: (g) => g.student.name, render: (g) => esc(g.student.name) },
      { key: 'school', label: '학교', sort: (g) => g.school.name, render: (g) => esc(g.school.name) },
      { key: 'grade', label: '학년', render: (g) => gradeTxt(g.student) },
      { key: 'last', label: '최근 로그인', sort: (g) => g.student.lastLogin, render: (g) => g.student.lastLogin ? fmtDate(g.student.lastLogin) : '<span style="color:var(--text-3)">로그인 이력 없음</span>' },
      { key: 'u14', label: '최근 14일 사용', sort: (g) => g.u14, render: (g) => `${g.u14}건` },
      { key: 'u30', label: '최근 30일 사용', sort: (g) => g.u30, render: (g) => `${g.u30}건` },
      { key: 'flags', label: '상태', render: (g) => g.flags.map((f) => `<span class="badge ${FLAG[f][1]}">${FLAG[f][0]}</span>`).join(' ') },
      { key: 'd', label: '', render: (g) => detail(g.student) },
    ], gaps, { search: $('#q1'), searchText: (g) => g.student.name + g.school.name, empty: '학습공백 대상 학생이 없어요. 👍' });
    table($('#t2'), [
      { key: 'name', label: '학생명', sort: (r) => r.student.name, render: (r) => `${esc(r.student.name)} <small style="color:var(--text-3)">(${esc(r.student.loginId)})</small>` },
      { key: 'school', label: '학교', sort: (r) => r.school.name, render: (r) => esc(r.school.name) },
      { key: 'grade', label: '학년', render: (r) => gradeTxt(r.student) },
      { key: 'total', label: '총 사용 건수', sort: (r) => r.total, render: (r) => `${r.total}건` },
      { key: 'points', label: '총 차감 포인트', sort: (r) => r.points, render: (r) => `<b>${num(r.points)}p</b>` },
    ].concat(featCols.filter((c) => c.key !== 'homework' && c.key !== 'diagnosis'), [{ key: 'd', label: '', render: (r) => detail(r.student) }]), A.studentRows(), { search: $('#q2'), searchText: (r) => r.student.name + r.student.loginId + r.school.name });
  }

  function pageStudentDetail(p) {
    const st = Store.student(p.id);
    if (!st) return go('studentstats');
    const d = A.studentDetail(st.id);
    const delta = (cur, prev) => {
      if (cur === prev) return '<small style="color:var(--text-3)">변화 없음</small>';
      if (!prev) return '<small style="color:#0ab39c">▲ 신규</small>';
      const pct = Math.round(Math.abs(cur - prev) / prev * 100);
      return cur > prev ? `<small style="color:#0ab39c">▲ ${pct}%</small>` : `<small style="color:#f06548">▼ ${pct}%</small>`;
    };
    const box = (label, cur, prev, prevLabel, fmt) => `<div class="card stat" style="display:block"><small>${label}</small><b>${fmt(cur)}</b> ${delta(cur, prev)}<br><small>${prevLabel} ${fmt(prev)}</small></div>`;
    const items = Object.entries(d.dist).map(([k, v]) => ({ label: SUBJ[k], value: v }));
    shell('studentstats/' + st.id, '통계', '학생별 통계', `
      <div style="margin-bottom:16px"><a class="btn btn-outline btn-sm" href="#/studentstats">← 목록으로</a></div>
      <div class="card"><div class="card-b" style="display:flex;gap:30px;flex-wrap:wrap;align-items:center">
        <div><h3 style="font-size:18px">${esc(st.name)} <small style="color:var(--text-2);font-weight:400">${esc(st.loginId)}</small></h3><small style="color:var(--text-2)">${esc(d.school.name)} · ${st.grade ? st.grade + '학년' : '학년 미입력'}</small></div>
        <div><small style="color:var(--text-2)">최근 로그인</small><br><b>${st.lastLogin ? fmtDateTime(st.lastLogin).replace(/\./g, '-').replace(/-(\d\d) /, '-$1 ') : '로그인 이력 없음'}</b></div>
        <div><small style="color:var(--text-2)">가입일</small><br><b>${fmtDate(st.joinedAt)}</b></div>
        <button class="btn btn-danger btn-sm" type="button" id="del" style="margin-left:auto">계정 삭제</button>
      </div></div>
      <div class="row c-2">
        ${box('이번 주 질문 수', d.weekQ, d.prevWeekQ, '지난주', (v) => `${v}건`)}
        ${box('이번 달 질문 수', d.monthQ, d.prevMonthQ, '지난달', (v) => `${v}건`)}
      </div>
      <div class="row c-4-8">
        <div class="card"><div class="card-h"><h3>과목별 학습 분포 (이번 달)</h3></div><div class="card-b"><div id="dn"></div><div id="lg"></div></div></div>
        <div class="card"><div class="card-h"><h3>이번 달 학습 기록</h3></div><div id="t"></div></div>
      </div>`);
    $('#del').onclick = async (e) => {
      const b = e.currentTarget;
      if (!await UI.confirmBox(`${esc(st.name)} (${esc(st.loginId)}) 삭제`, `${esc(d.school.name)} 학생이에요. 계정과 풀이 기록, 대화, 사진, 오답노트가 모두 지워지고 <b>되돌릴 수 없어요.</b>`, '삭제', true)) return;
      busy(b, async () => { await A.deleteStudent(st.id); toast('학생 계정을 삭제했어요.'); go('studentstats'); });
    };
    Charts.donut($('#dn'), items, { empty: '이번 달 학습 기록이 없습니다.' });
    $('#lg').innerHTML = items.length ? Charts.legend(items, { suffix: '건' }) : '';
    table($('#t'), [
      { key: 'at', label: '일시', render: (r) => fmtDateTime(r.createdAt) },
      { key: 's', label: '과목', render: (r) => SUBJ[r.subject] },
      { key: 'q', label: '질문', cls: 'wrap', render: (r) => esc(MathText.text(r.question).slice(0, 80)) },
    ], d.records, { empty: '이번 달 학습 기록이 없습니다.' });
  }

  // ---------------------------------------------------------------- 학습 통계
  function pageLearningStats() {
    const s = A.subjectShare();
    const colors = { math: '#405189', english: '#0ab39c', science: '#299cdb', etc: '#f7b84b' };
    const items = Object.keys(SUBJ).filter((k) => s.counts[k]).map((k) => ({ label: SUBJ[k], value: s.counts[k], color: colors[k], key: k }));
    shell('learningstats', '통계', '학습 통계', `
      <div class="row c-2">
        <div class="card"><div class="card-h"><h3>학생들의 과목질문 <small>(자동 집계 · 이번 달)</small></h3></div><div class="card-b"><div id="dn"></div><div id="lg"></div></div></div>
      </div>`);
    Charts.donut($('#dn'), items);
    $('#lg').innerHTML = items.length ? Charts.legend(items, { suffix: '건' }) : '';
  }

  // ---------------------------------------------------------------- 실적 보고서
  const cityTitle = (c) => c.sido ? `${c.sido.replace(/\(.*\)/, '')} ${c.sigungu === '전체' ? '' : c.sigungu}`.trim() : c.name;
  function pageCityReport() {
    const cities = A.cities(), today = new Date(), y = today.getFullYear(), mo = today.getMonth(), D = (...a) => fmtDate(new Date(...a));
    const now = fmtDate(today), RANGES = { year: ['올해', D(y, 0, 1), now], month: ['이번 달', D(y, mo, 1), now], last: ['지난달', D(y, mo - 1, 1), D(y, mo, 0)] };
    shell('cityreport', '통계', '실적 보고서', `
      <form class="card" id="f" novalidate style="max-width:560px"><div class="card-h"><h3>실적 보고서</h3></div><div class="card-b">
        <div class="field"><label for="c">지자체</label><select class="select" id="c">${cities.map((c) => `<option value="${esc(c.code)}">${esc(cityTitle(c))}</option>`).join('')}</select></div>
        <div class="field"><label>기간</label><div class="pill-tabs" id="r" style="margin-bottom:8px">${Object.entries(RANGES).map(([k, v]) => `<button type="button" data-r="${k}">${v[0]}</button>`).join('')}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><input class="input" type="date" id="from" aria-label="시작일" style="min-width:0"><input class="input" type="date" id="to" aria-label="종료일" style="min-width:0"></div></div>
        <div class="field"><label for="n">우리 회사 이름</label><input class="input" id="n" maxlength="40" placeholder="보고서에 표시돼요 (선택)" value="${esc(localStorage.getItem('aistudy_company') || '')}"></div>
        <div id="sum" style="margin:4px 0 14px;font-weight:600" aria-live="polite"></div>
        <div class="err" id="e"></div><button class="btn btn-primary btn-block" type="submit">PDF 저장</button></div></form>`);
    let data = null, seq = 0;
    const read = async () => {
      const my = ++seq, from = $('#from').value, to = $('#to').value;
      data = null; $('#sum').textContent = ''; $('#e').textContent = '';
      $$('#r button').forEach((b) => { const v = RANGES[b.dataset.r]; b.classList.toggle('on', v[1] === from && v[2] === to); });
      if (!cities.length) return ($('#e').textContent = '먼저 지자체를 추가하세요.');
      if (!from || !to || from > to) return ($('#e').textContent = '기간을 확인해 주세요.');
      try {
        const o = { from, to, city: cityTitle(Store.city($('#c').value)), data: await A.cityReport($('#c').value, from, to) };
        if (my !== seq || !$('#sum')) return;
        data = o; $('#sum').textContent = o.data.total ? `이용 학생 ${num(o.data.active)}명 · ${num(o.data.total)}건 · ${num(o.data.points)}p` : '이 기간에는 이용 내역이 없어요.';
      } catch (e) { if (my === seq && $('#e')) $('#e').textContent = e.message; }
    };
    const pick = (k) => { $('#from').value = RANGES[k][1]; $('#to').value = RANGES[k][2]; return read(); };
    $$('#r button').forEach((b) => b.onclick = () => pick(b.dataset.r));
    ['c', 'from', 'to'].forEach((id) => { $('#' + id).onchange = read; });
    $('#f').onsubmit = (e) => {
      e.preventDefault();
      busy($('#f .btn-primary'), async () => {
        await read(); if (!data) return;
        const company = $('#n').value.trim(); localStorage.setItem('aistudy_company', company);
        await Report.save(Object.assign({ company }, data)); toast('PDF를 저장했어요.');
      }, (msg) => { $('#e').textContent = msg; });
    };
    pick('year');
  }

  // ---------------------------------------------------------------- AI 포인트 단가
  function pagePrices() {
    const s = A.settings();
    shell('systemsettings', '시스템 설정', 'AI 포인트 단가', `
      <form class="card" id="f" novalidate><div class="card-h"><h3>기능별 포인트 단가</h3></div><div class="card-b">
        <div class="price-grid">${Object.entries(FEAT).map(([k, v]) => `
          <div class="price-item"><span class="label">${v}</span><div class="unit"><input class="input" type="number" min="0" step="1" name="${k}" value="${s.prices[k]}"><b>p</b></div><small class="hint">1회당</small></div>`).join('')}</div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px"><button type="button" class="btn btn-outline" id="rs">기본값으로</button><button class="btn btn-primary">저장</button></div>
      </div></form>
      <div class="card"><div class="card-h"><h3>단가 적용 시뮬레이션 <small>이번 달 사용량 기준</small></h3></div><div id="t"></div></div>`);
    const sim = () => {
      const f = $('#f'); const pr = {}; Object.keys(FEAT).forEach((k) => pr[k] = Number(f.elements[k].value) || 0);
      const rows = A.cityStats().map((r) => ({ name: r.city.name, cur: r.points, next: Object.keys(FEAT).reduce((a, k) => a + r[k] * pr[k], 0), bal: r.city.balance }));
      table($('#t'), [
        { key: 'name', label: '지자체' },
        { key: 'cur', label: '현재 단가 기준 소진', render: (r) => `${num(r.cur)}p` },
        { key: 'next', label: '변경 단가 기준 소진', render: (r) => `<b>${num(r.next)}p</b> ${r.next !== r.cur ? `<small style="color:${r.next > r.cur ? '#f06548' : '#0ab39c'}">(${r.next > r.cur ? '+' : ''}${num(r.next - r.cur)}p)</small>` : ''}` },
        { key: 'bal', label: '현재 잔액', render: (r) => `${num(r.bal)}p` },
      ], rows);
    };
    $$('#f input').forEach((i) => i.oninput = sim);
    $('#rs').onclick = () => { $$('#f input').forEach((i) => i.value = ['homework', 'diagnosis'].includes(i.name) ? 100 : 20); sim(); };
    $('#f').onsubmit = (e) => { e.preventDefault(); const p = {};
      for (const i of $$('#f input')) { const v = Number(i.value); if (i.value === '' || !Number.isInteger(v) || v < 0 || v > 100000) return toast('단가는 0~100000 사이의 정수로 입력하세요.', true); p[i.name] = { price: v }; }
      busy($('#f .btn-primary'), async () => { await A.saveFeatures(p); toast('단가를 저장했어요. 이후 사용분부터 적용돼요.'); }); };
    sim();
  }

  // ---------------------------------------------------------------- AI 모델 관리
  const won = (v) => `${v < 10 ? v.toFixed(1) : num(Math.round(v))}원`;
  const UNIT = { solve: '1문제', similar: '1문제', chat: '질문 1번', recommend: '3문제', homework: '1회 (3~10문제)', diagnosis: '10문제' };
  function pageModels() {
    const { models: cur, prices } = A.settings();
    shell('aimodelsetting', '시스템 설정', 'AI 모델 관리', `
      <form class="card" id="f"><div class="card-h"><h3>기능별 사용 모델과 예상 비용</h3></div><div class="card-b">
        <div class="model-grid" id="g"><p class="hint">비용을 불러오는 중…</p></div>
        <div style="display:flex;justify-content:flex-end;margin-top:18px"><button class="btn btn-primary" disabled>저장</button></div>
      </div></form>
      <div class="card"><div class="card-h"><h3>자동으로 정해지는 기능</h3></div><div id="t1"></div></div>
      <div class="card"><div class="card-h"><h3>모델 단가 <small>토큰 100만 개당 · 1달러 ${num(Store.KRW_PER_USD)}원 기준</small></h3></div><div id="t2"></div></div>`);
    const short = (id) => Store.MODELS.find((m) => m.id === id);
    const usd = (v) => `$${v.toFixed(2)} <small style="color:var(--text-3)">(${num(Math.round(v * Store.KRW_PER_USD))}원)</small>`;
    table($('#t2'), [
      { key: 'name', label: '모델', render: (m) => `<b>${esc(m.name)}</b>` },
      { key: 'in', label: '입력', render: (m) => usd(m.usd[0]) }, { key: 'out', label: '출력', render: (m) => usd(m.usd[1]) },
    ], Store.MODELS);
    A.aiCosts().then((cost) => {
      if (!$('#g')) return; // 불러오는 동안 다른 메뉴로 옮겼다
      const basis = (c) => (c.calls ? `최근 ${num(c.calls)}건 평균` : '예상치 (사용 기록 없음)');
      $('#g').innerHTML = Object.entries(FEAT).map(([k, v]) => `
        <fieldset class="model-item"><legend>${v}</legend><p class="model-sub">${UNIT[k]} 기준 · 차감 ${num(prices[k])}p</p>
          ${Store.MODELS.map((m) => { const c = cost(k, m.id); return `
          <label class="model-row"><input type="radio" name="${k}" value="${m.id}" ${cur[k] === m.id ? 'checked' : ''}>
            <span class="model-name"><b>${esc(m.name)}</b> <small>${esc(m.label)}</small></span><span class="model-cost">약 ${won(c.krw)}</span>
            <small class="model-more">1,000건 약 ${num(Math.round(c.krw * 1000))}원${c.ms ? ` · 약 ${Math.max(1, Math.round(c.ms / 1000))}초` : ''}<br>입력 ${num(c.input)} · 출력 ${num(c.output)} 토큰<br>${basis(c)}</small></label>`; }).join('')}
        </fieldset>`).join('');
      $('#f .btn-primary').disabled = false;
      const redo = cur.solve.includes('haiku') ? 'claude-sonnet-5-6' : cur.solve;
      table($('#t1'), [
        { key: 'name', label: '기능' }, { key: 'model', label: '모델', render: (r) => esc(short(r.id).name) },
        { key: 'krw', label: '1건 비용', render: (r) => `약 ${won(r.c.krw)}` }, { key: 'price', label: '차감', render: () => '0p' },
        { key: 'basis', label: '근거', render: (r) => basis(r.c) },
      ], [
        { name: '채점', id: 'claude-haiku-5-5', c: cost('grade', 'claude-haiku-5-5') },
        { name: '풀이 다시 만들기', id: redo, c: cost('redo', redo) },
      ]);
    }).catch((e) => { if ($('#g')) $('#g').innerHTML = `<p class="hint">${esc(e.message)}</p>`; });
    $('#f').onsubmit = (e) => {
      e.preventDefault();
      const p = {}; $$('#f input:checked').forEach((s) => { p[s.name] = { model: s.value }; });
      busy($('#f .btn-primary'), async () => { await A.saveFeatures(p); toast('저장했어요.'); pageModels(); });
    };
  }

  // ---------------------------------------------------------------- 학교 초대 코드
  const prettyCode = (c) => `${c.slice(0, 5)}-${c.slice(5)}`;
  function pageInvites() {
    shell('invites', '계정 발급', '학교 초대 코드', `
      <div class="card"><div class="card-h"><h3>학교 초대 코드</h3></div>${schoolFilterBar()}<div id="t"></div></div>`);
    const draw = table($('#t'), [
      { key: 'name', label: '학교', sort: (r) => r.school.name, render: (r) => `${esc(r.school.name)} <small style="color:var(--text-3)">${esc(r.school.region)}</small>` },
      { key: 'code', label: '초대 코드', render: (r) => `<b style="font-family:Consolas,monospace;letter-spacing:.5px">${prettyCode(r.code)}</b>` },
      { key: 'teachers', label: '선생님', sort: (r) => r.teachers, render: (r) => `${r.teachers} / ${r.teacherLimit}명` },
      { key: 'active', label: '상태', render: (r) => !r.contractOk ? '<span class="badge red">계약 없음</span>' : r.active ? '<span class="badge green">등록 가능</span>' : '<span class="badge gray">등록 닫힘</span>' },
      { key: 'act', label: '', render: (r) => `<button class="btn btn-soft btn-sm" data-cp="${r.schoolId}">안내문 복사</button> <button class="btn btn-outline btn-sm" data-ed="${r.schoolId}">관리</button>` },
    ], A.inviteRows(), {
      search: $('#q'), searchText: (r) => r.cityName + r.school.name + r.school.region,
      group: cityGroup((l) => `학교 ${num(l.length)}곳 · 선생님 ${sum(l, 'teachers')}명`),
      filter: schoolFilter((r) => r.school, (r) => r.teachers > 0), empty: '조건에 맞는 학교가 없습니다.',
      onDraw: (el, n) => {
        $('#cnt').textContent = `${num(n)}곳`;
        $$('[data-cp]', el).forEach((b) => b.onclick = () => copyInvite(Number(b.dataset.cp)));
        $$('[data-ed]', el).forEach((b) => b.onclick = () => openInvite(Number(b.dataset.ed)));
      },
    });
    bindSchoolFilter(draw);
  }
  const inviteOf = (id) => A.inviteRows().find((r) => r.schoolId === id);
  async function copyInvite(id) {
    const r = inviteOf(id);
    const url = new URL('teacher.html#/join', location.href).href;
    const text = `[${r.school.name}] AI 학습 지원 선생님 등록 안내\n\n1. ${url} 에 접속합니다.\n2. 초대 코드 ${prettyCode(r.code)} 를 입력하고 등록합니다.\n3. 학생 추가를 눌러 우리 반 학생 이름을 넣으면 아이디가 만들어집니다.\n\n초대 코드는 선생님께만 전달해 주세요.`;
    if (await UI.copyText(text)) toast('안내문을 복사했어요. 학교에 보내 주세요.');
  }
  function openInvite(id) {
    const r = inviteOf(id);
    const m = modal(`<div class="modal-h"><h3>${esc(r.school.name)}</h3><button class="btn-icon" data-close>✕</button></div>
      <form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="field"><label>초대 코드</label><div style="display:flex;gap:8px"><input class="input" value="${prettyCode(r.code)}" readonly><button class="btn btn-outline" type="button" data-new style="white-space:nowrap">새 코드</button></div></div>
        <div class="field"><label>등록할 수 있는 선생님 수</label><input class="input" type="number" min="1" max="1000" step="1" name="n" value="${r.teacherLimit}"></div>
        <label style="display:flex;gap:8px;align-items:center;font-size:13.5px"><input type="checkbox" name="on" ${r.active ? 'checked' : ''}> 새 선생님 등록 받기</label>
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-outline" type="button" data-close>취소</button><button class="btn btn-primary" type="submit">저장</button></div></form>`);
    $('[data-new]', m.el).onclick = async (e) => {
      const b = e.currentTarget;
      if (!await confirmBox('새 코드로 바꾸기', '이전 코드로는 더 이상 등록할 수 없어요. 이미 등록한 선생님은 그대로 쓸 수 있어요.', '바꾸기')) return;
      busy(b, async () => { await A.renewInvite(id); m.close(); toast('새 코드로 바꿨어요.'); pageInvites(); });
    };
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault(); const f = e.target, n = Number(f.n.value);
      if (!Number.isInteger(n) || n < 1 || n > 1000) return ($('[data-e]', m.el).textContent = '선생님 수는 1~1000 사이로 입력하세요.');
      busy($('[type=submit]', f), async () => { await A.saveInvite(id, { teacherLimit: n, active: f.on.checked }); m.close(); toast('저장했어요.'); pageInvites(); });
    };
  }

  // ---------------------------------------------------------------- 선생님
  function pageTeachers() {
    shell('teachers', '계정 발급', '선생님', `
      <div class="card"><div class="card-h"><h3>등록된 선생님</h3><input class="input search" id="q" placeholder="이름/학교 검색"></div><div id="t"></div></div>`);
    const draw = () => table($('#t'), [
      { key: 'name', label: '이름', sort: (t) => t.name, render: (t) => `${esc(t.name)} <small style="color:var(--text-3)">(${esc(t.loginId)})</small>` },
      { key: 'school', label: '학교', sort: (t) => t.school.name, render: (t) => esc(t.school.name) },
      { key: 'cls', label: '반', render: (t) => `${t.grade}학년 ${esc(t.className)}반` },
      { key: 'students', label: '학생', sort: (t) => t.students, render: (t) => `${t.students}명` },
      { key: 'joined', label: '등록일', sort: (t) => t.joinedAt, render: (t) => fmtDate(t.joinedAt) },
      { key: 'active', label: '상태', render: (t) => t.active ? '<span class="badge green">사용 중</span>' : '<span class="badge red">정지</span>' },
      { key: 'act', label: '', render: (t) => `<button class="btn btn-outline btn-sm" data-pw="${t.id}">비밀번호 초기화</button> <button class="btn btn-outline btn-sm" data-tg="${t.id}">${t.active ? '정지' : '정지 해제'}</button>` },
    ], A.teacherRows(), {
      search: $('#q'), searchText: (t) => t.name + t.loginId + t.school.name, empty: '아직 등록한 선생님이 없습니다.',
      onDraw: (el) => {
        $$('[data-tg]', el).forEach((b) => b.onclick = async () => {
          const t = A.teacherRows().find((x) => x.id === b.dataset.tg);
          if (t.active && !await confirmBox('선생님 정지', `${esc(t.name)} 선생님과 그 반 학생 ${t.students}명이 AI를 쓸 수 없게 돼요.`, '정지', true)) return;
          busy(b, async () => { await A.setTeacherActive(t.id, !t.active); toast(t.active ? '정지했어요.' : '정지를 풀었어요.'); draw(); });
        });
        $$('[data-pw]', el).forEach((b) => b.onclick = async () => {
          if (!await confirmBox('비밀번호 초기화', '지금 비밀번호는 쓸 수 없게 되고 임시 비밀번호가 만들어져요.', '초기화')) return;
          busy(b, async () => {
            const r = await A.resetPassword(b.dataset.pw);
            modal(`<div class="modal-h"><h3>${esc(r.name)} 선생님</h3></div><div class="modal-b"><p style="margin-bottom:12px">임시 비밀번호는 지금만 볼 수 있어요.</p>
              <div class="field"><label>아이디</label><input class="input" value="${esc(r.loginId)}" readonly></div><div class="field"><label>임시 비밀번호</label><input class="input" value="${esc(r.pw)}" readonly></div></div>
              <div class="modal-f"><button class="btn btn-primary" data-close>닫기</button></div>`, { locked: true });
          });
        });
      },
    });
    draw();
  }

  // ---------------------------------------------------------------- 이용 한도
  function pageLimits() {
    const l = A.limits();
    shell('limits', '계정 발급', '이용 한도', `
      <form class="card" id="f" novalidate style="max-width:520px"><div class="card-h"><h3>이용 한도</h3></div><div class="card-b">
        <div class="field"><label for="d">학생 한 명이 하루에 쓸 수 있는 AI 횟수</label><input class="input" id="d" type="number" min="1" max="10000" step="1" value="${l.daily}"></div>
        <div class="field"><label for="p">선생님 한 명이 등록할 수 있는 학생 수</label><input class="input" id="p" type="number" min="1" max="500" step="1" value="${l.perTeacher}"></div>
        <div class="err" id="e"></div><button class="btn btn-primary btn-block" type="submit">저장</button></div></form>`);
    $('#f').onsubmit = (e) => {
      e.preventDefault();
      const daily = Number($('#d').value), perTeacher = Number($('#p').value), ok = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
      $('#e').textContent = !ok(daily, 10000) ? '하루 횟수는 1~10000 사이로 입력하세요.' : !ok(perTeacher, 500) ? '학생 수는 1~500 사이로 입력하세요.' : '';
      if ($('#e').textContent) return;
      busy($('#f .btn-primary'), async () => { await A.saveLimits({ daily, perTeacher }); toast('저장했어요.'); }, (msg) => { $('#e').textContent = msg; });
    };
  }

  // ---------------------------------------------------------------- 라우팅
  const guard = (fn) => (p) => { if (!A.me()) return go('login'); fn(p); };
  const route0 = UI.router({
    login: pageLogin,
    dashboard: guard(pageDashboard),
    schooloverview: guard(pageSchools),
    cityadmin: guard(pageCityAdmin),
    citycontract: guard(pageContract),
    citystats: guard(pageCityStats),
    schoolstats: guard(pageSchoolStats),
    studentstats: guard(pageStudentStats),
    'studentstats/:id': guard(pageStudentDetail),
    learningstats: guard(pageLearningStats),
    cityreport: guard(pageCityReport),
    systemsettings: guard(pagePrices),
    aimodelsetting: guard(pageModels),
    invites: guard(pageInvites),
    teachers: guard(pageTeachers),
    limits: guard(pageLimits),
  }, () => go(A.me() ? 'dashboard' : 'login'), () => Store.sync());
  route0();
})();
