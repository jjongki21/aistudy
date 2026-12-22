/* =========================================================================
 * member.js — 학생(멤버) 화면
 * 라우트: #/login #/first #/main #/study #/subject/:code #/report #/wrongnote #/profile
 * ========================================================================= */
(function () {
  'use strict';
  const { $, $$, toast, modal, confirmBox, go, busy } = UI;
  const M = Store.Member;
  const { esc, fmtDateTime, daysAgo, num, DAY: _ } = Object.assign({}, Store.util, { DAY: Store.DAY });
  const SUBJ = Store.SUBJECTS;
  const app = document.getElementById('app');

  const SUBJ_ICON = { math: 'x²', english: 'A', science: '⚗', etc: '•' };
  const subjIcon = (s) => `<span class="rico s-${s}">${SUBJ_ICON[s] || '•'}</span>`;

  // ---------------------------------------------------------------- 공통 셸
  function requireLogin() {
    const me = M.me();
    if (M.isTeacher()) { location.replace('teacher.html'); return null; }
    if (!me) { go('login'); return null; }
    if (me.mustChange || !me.agreed) { go('first'); return null; }
    return me;
  }

  function shell(active, inner) {
    const me = M.me();
    const sc = Store.school(me.schoolId);
    const city = Store.city(sc.cityCode);
    const navItems = [
      ['main', '홈'], ['study', 'AI 학습실'], ['homework', '숙제'], ['subject', '과목별 학습방'], ['report', '학습 리포트'], ['wrongnote', '오답노트'],
    ];
    app.innerHTML = `
      <header class="topbar">
        <div class="topbar-in">
          <a class="tb-brand" href="#/main">${UI.brandLogo(city)}<span><b>${esc(city.name)} AI 학습</b><small>지원 시스템</small></span></a>
          <span class="tb-school">${esc(sc.name)}</span>
          <nav class="nav">
            <a href="#/main" class="${active === 'main' ? 'on' : ''}">홈</a>
            <a href="#/study" class="${active === 'study' ? 'on' : ''}">AI 학습실</a>
            <a href="#/homework" class="${active === 'homework' ? 'on' : ''}">숙제</a>
            <div class="dd ${active === 'subject' ? 'on' : ''}" data-dd>
              <button type="button">과목별 학습방 ▾</button>
              <div class="dd-menu">
                <a href="#/subject/all">전체</a><a href="#/subject/math">수학</a><a href="#/subject/english">영어</a><a href="#/subject/science">과학</a>
              </div>
            </div>
            <a href="#/report" class="${active === 'report' ? 'on' : ''}">학습 리포트</a>
            <a href="#/wrongnote" class="${active === 'wrongnote' ? 'on' : ''}">오답노트</a>
          </nav>
          <div class="dd" data-dd>
            <button class="me-btn" type="button"><span class="avatar">${esc(me.name.slice(0, 1))}</span>${esc(me.name)}님 ▾</button>
            <div class="dd-menu right">
              <a href="#/profile">내 정보</a>
              <button type="button" data-act="pw">비밀번호 변경</button>
              <button type="button" data-act="logout">로그아웃</button>
            </div>
          </div>
          <button class="btn-icon hamburger" type="button" aria-label="메뉴" data-act="menu">☰</button>
        </div>
        <div class="mobile-nav" hidden>
          ${navItems.map(([k, l]) => `<a href="#/${k === 'subject' ? 'subject/all' : k}" class="${active === k ? 'on' : ''}">${l}</a>`).join('')}
        </div>
      </header>
      <main class="page">${inner}</main>
      <footer class="footer"><span>${esc(sc.name)} AI 학습 지원 시스템</span>${UI.COPYRIGHT}</footer>`;

    $$('[data-dd]').forEach((dd) => {
      $('button', dd).addEventListener('click', (e) => { e.stopPropagation(); const o = dd.classList.contains('open'); closeMenus(); if (!o) dd.classList.add('open'); });
    });
    $('[data-act="pw"]').onclick = () => UI.passwordModal(M.changePassword, true);
    $('[data-act="logout"]').onclick = async () => { await M.logout(); go('login'); };
    $('[data-act="menu"]').onclick = (e) => { e.stopPropagation(); const n = $('.mobile-nav'), show = n.hidden; closeMenus(); n.hidden = !show; };
  }
  function closeMenus() {
    $$('[data-dd]').forEach((x) => x.classList.remove('open'));
    const n = $('.mobile-nav'); if (n) n.hidden = true;
  }
  document.addEventListener('click', closeMenus);

  function recordItem(r, showDate) {
    return `<button class="ritem" data-rec="${r.id}">${subjIcon(r.subject)}
      <span class="rtxt"><b>${esc(MathText.text(r.question))}</b><small>${fmtDateTime(r.createdAt)}${showDate ? ' · ' + daysAgo(r.createdAt) : ''}${recMark(r)}</small></span>
      ${showDate ? '' : `<span class="ago">${daysAgo(r.createdAt)}</span>`}</button>`;
  }
  function bindRecords(root) {
    $$('[data-rec]', root).forEach((b) => {
      b.onclick = (e) => { if (!e.target.closest('.star')) openSolution(M.record(b.dataset.rec)); };
      if (!b.matches('button')) b.onkeydown = (e) => { if (e.target === b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openSolution(M.record(b.dataset.rec)); } };
    });
  }

  // ---------------------------------------------------------------- 로그인
  function pageLogin() {
    if (M.me() || M.isTeacher()) return go('main');
    app.innerHTML = `
      <div class="auth"><form class="auth-card" id="f" novalidate>
        <div class="brand"><span class="logo">🤖</span>AI 학습 지원</div>
        <h1>다시 만나서 반가워요</h1>
        <p class="sub">아이디와 비밀번호를 입력해 로그인하세요</p>
        <div class="field"><label for="id">아이디</label><input class="input" id="id" placeholder="아이디를 입력하세요" autocomplete="username"></div>
        <div class="field"><label for="pw">비밀번호</label><input class="input" id="pw" type="password" placeholder="비밀번호를 입력하세요" autocomplete="current-password"></div>
        <div class="err" id="e"></div>
        <button class="btn btn-grad btn-block" type="submit">로그인</button>
        <p class="foot" style="margin-top:18px">아이디와 비밀번호는 담임선생님이 나눠 드려요</p>
        <p class="foot" style="margin-top:6px"><a href="teacher.html#/join">선생님 등록하기</a></p>
      </form>${UI.COPYRIGHT}</div>`;
    $('#f').onsubmit = (e) => {
      e.preventDefault();
      $('#e').textContent = '';
      busy($('#f button[type=submit]'), async () => { await M.login($('#id').value.trim(), $('#pw').value); go('main'); }, (msg) => { $('#e').textContent = msg; });
    };
  }

  // ---------------------------------------------------------------- 홈
  function pageMain() {
    const me = requireLogin(); if (!me) return;
    const ms = M.monthStats(me.id);
    const recent = M.records(me.id).slice(0, 5);
    const wk = M.weekActivity(me.id), due = M.dueNotes(me.id), hw = M.homeworks().filter((h) => h.left);
    const now = new Date();
    const todayIdx = (now.getDay() + 6) % 7;
    shell('main', `
      <section class="hero">
        <span class="tag">✦ AI가 함께하는 똑똑한 학습 환경</span>
        <h1>${esc(me.name)}님, 안녕하세요!<br>오늘은 어떤 문제를 풀어볼까요?</h1>
        <p>문제를 올리거나 직접 입력하면 AI가 <b>단계별 풀이</b>로 도와드려요.</p>
        <div class="hero-actions">
          <button class="hero-btn white" data-act="photo"><span class="ic">📷</span><span><b>사진으로 문제 올리기</b><small>찍어서 바로 풀이 받기</small></span></button>
          <button class="hero-btn" data-act="input"><span class="ic">✎</span><span><b>직접 입력하기</b><small>텍스트·수식으로 질문</small></span></button>
        </div>
        <div class="hero-flow">
          <div><span>01</span>사진 한 장</div><div class="arrow">↓</div>
          <div><span>02</span>즉시 AI 분석</div><div class="arrow">↓</div>
          <div><span>03</span>완벽한 이해</div>
          <div class="note">● 정답이 아니라 과정을 보여줘요</div>
        </div>
      </section>

      ${hw.length ? `<div class="card due"><span class="ic">📝</span><div><b>${hw.every((h) => h.kind === 'homework') ? '숙제' : hw.every((h) => h.kind !== 'homework') ? '진단 평가' : '숙제와 평가'} ${hw.length}개</b><small>${esc(hw[0].topic)} · ${dueText(hw[0].dueOn)}</small></div><button class="btn btn-primary" type="button" data-hw>시작하기</button></div>` : ''}
      ${due.length ? `<div class="card due"><span class="ic">🔁</span><div><b>오늘 다시 풀 문제 ${due.length}개</b><small>오답노트에 저장한 문제예요.</small></div><button class="btn btn-primary" type="button" data-due>다시 풀기</button></div>` : ''}

      <div class="card-h" style="margin:26px 0 12px"><h3>이번 달 학습 현황</h3><small style="color:var(--text-3)">${now.getFullYear()}년 ${now.getMonth() + 1}월</small></div>
      <div class="grid g-3">
        <div class="card kpi"><span class="ic ic-blue">📄</span><div><small>풀이한 문제 수</small><b>${ms.solved}<span>개</span></b></div></div>
        <div class="card kpi"><span class="ic ic-purple">?</span><div><small>유사문제 풀이 횟수</small><b>${ms.similar}<span>회</span></b></div></div>
        <div class="card kpi"><span class="ic ic-green">✓</span><div><small>유사문제 정답률</small><b>${ms.rate == null ? '-' : `${ms.rate}<span>%</span>`}</b></div></div>
      </div>

      <div class="grid g-main" style="margin-top:22px">
        <div class="grid" style="align-content:start">
          <div>
            <div class="card-h"><h3>과목별 학습방</h3></div>
            <div class="grid g-3">
              <a class="subj" href="#/subject/math"><span class="sic s-math">x²</span><b>수학</b><small>수식, 도형, 계산<br>문제 풀이</small></a>
              <a class="subj" href="#/subject/english"><span class="sic s-english">A</span><b>영어</b><small>문법, 독해, 단어<br>학습 지원</small></a>
              <a class="subj" href="#/subject/science"><span class="sic s-science">⚗</span><b>과학</b><small>물리, 화학, 생명과학<br>개념 이해</small></a>
            </div>
          </div>
          <div class="cta"><div><b>AI 풀이를 바로 시작해 보세요</b><small>복잡한 문제도 AI가 단계별로 쉽고 빠르게 설명해드려요.</small></div><a class="btn btn-sm" href="#/study">AI 풀이 시작하기 →</a></div>
          <div class="card">
            <div class="card-h"><h3>✦ AI 추천 학습</h3></div>
            <div class="rec-list">
              <button class="rec-btn" data-rec-subj="math">+ 수학 AI 추천 문제 만들기</button>
              <button class="rec-btn" data-rec-subj="english">+ 영어 AI 추천 문제 만들기</button>
              <button class="rec-btn" data-rec-subj="science">+ 과학 AI 추천 문제 만들기</button>
            </div>
          </div>
        </div>
        <div class="grid" style="align-content:start">
          <div class="card">
            <div class="card-h"><h3>최근 학습 기록</h3><a class="more" href="#/subject/all">전체 보기 ›</a></div>
            <div class="rlist" id="recent">${recent.length ? recent.map((r) => recordItem(r)).join('') : '<p class="empty">아직 학습 기록이 없어요.</p>'}</div>
          </div>
          <div class="card">
            <div class="card-h"><h3>이번 주 학습</h3><small style="color:var(--primary);font-weight:700">${wk.done.filter(Boolean).length}일 완료</small></div>
            <div class="week">${['월', '화', '수', '목', '금', '토', '일'].map((d, i) => `<div class="${wk.done[i] ? 'done' : ''} ${i === todayIdx ? 'today' : ''}"><i>${wk.done[i] ? '✓' : ''}</i>${i === todayIdx ? '오늘' : d}</div>`).join('')}</div>
            <div class="streak">⚡ ${wk.streak ? `${wk.streak}일 연속 학습 중!${wk.done[todayIdx] ? '' : ' 오늘도 이어 가요.'}` : '오늘 한 문제부터 시작해 볼까요?'}</div>
          </div>
        </div>
      </div>`);
    $('[data-act="photo"]').onclick = () => openPhoto();
    if (hw.length) $('[data-hw]').onclick = () => (hw.length === 1 ? openHomework(hw[0].id) : go('homework'));
    if (due.length) $('[data-due]').onclick = () => openSolution(due[0].record, 'retry');
    $('[data-act="input"]').onclick = () => openInput();
    $$('[data-rec-subj]').forEach((b) => b.onclick = () => openRecommend(b.dataset.recSubj));
    bindRecords(app);
  }

  // ---------------------------------------------------------------- AI 학습실
  function pageStudy() {
    const me = requireLogin(); if (!me) return;
    const ws = Store.util.startOfWeek();
    const recs = M.records(me.id);
    const weekRecs = recs.filter((r) => r.createdAt >= ws);
    const sims = weekRecs.flatMap((r) => r.similar).concat(recs.flatMap((r) => r.similar).filter((s) => s.createdAt >= ws && !weekRecs.some((w) => w.similar.includes(s))));
    const graded = sims.filter((s) => s.correct != null);
    const rate = graded.length ? Math.round(graded.filter((s) => s.correct).length / graded.length * 100) + '%' : '-';
    shell('study', `
      <section class="hero small">
        <span class="tag">✦ AI 학습실</span>
        <h1>사진 한 장으로 시작해서,<br>완벽한 이해까지</h1>
        <p>문제를 올리면 AI가 단계별로 풀이하고, 비슷한 문제로 한 번 더 연습할 수 있어요.</p>
      </section>
      <div class="grid g-main" style="margin-top:20px">
        <div class="card" id="composer"></div>
        <div class="grid" style="align-content:start">
          <div class="card"><div class="card-h"><h3>이번 주 학습실 활동</h3></div>
            <div class="mini-kpi"><div><b>${weekRecs.length}</b><small>푼 문제</small></div><div><b>${sims.length}</b><small>유사문제 연습</small></div><div><b>${rate}</b><small>정답률</small></div></div>
          </div>
          <div class="card"><div class="card-h"><h3>최근 학습실 풀이</h3><a class="more" href="#/wrongnote">오답노트 보기</a></div>
            <div class="rlist">${recs.slice(0, 5).map((r) => recordItem(r, true)).join('') || '<p class="empty">아직 풀이 기록이 없어요.</p>'}</div>
          </div>
        </div>
      </div>`);
    renderComposer($('#composer'), composing.mode);
    bindRecords(app);
  }

  // 쓰던 문제. 탭을 바꾸거나 창을 닫거나 풀이에 실패해도 남아 있고, 풀이가 되면 비운다
  const composing = { mode: 'photo', q: '', math: '', subject: 'auto' };
  /** 사진/직접입력 작성기 (학습실 본문 & 모달에서 공용) */
  function renderComposer(root, mode, onDone) {
    if (!onDone) composing.mode = mode;
    root.innerHTML = `
      <div class="tabs2"><button type="button" data-m="photo" class="${mode === 'photo' ? 'on' : ''}">📷 사진으로 올리기</button><button type="button" data-m="input" class="${mode === 'input' ? 'on' : ''}">✎ 직접 입력하기</button></div>
      <div data-body></div>`;
    $$('[data-m]', root).forEach((b) => b.onclick = () => renderComposer(root, b.dataset.m, onDone));
    const body = $('[data-body]', root);
    if (mode === 'photo') {
      body.innerHTML = `
        <button class="drop" type="button" data-drop><span class="dic">📷</span><b>눌러서 사진 고르기</b><br><small>JPG, PNG · 최대 10MB</small></button>
        <input type="file" accept="image/png,image/jpeg" hidden data-file aria-label="사진 파일">
        <input type="file" accept="image/*" capture="environment" hidden data-cam aria-label="카메라">
        <div class="row-btns" style="grid-template-columns:1fr"><button class="btn btn-primary" type="button" data-shoot>카메라로 촬영</button></div>`;
      const drop = $('[data-drop]', body);
      const handle = async (file) => {
        if (!file) return;
        if (!/^image\/(png|jpe?g)$/.test(file.type)) return toast('JPG, PNG 파일만 올릴 수 있어요.', true);
        if (file.size > 10 * 1024 * 1024) return toast('10MB 이하 사진만 올릴 수 있어요.', true);
        try { openPhotoPreview(await UI.shrinkImage(await UI.readFileAsDataURL(file), 1568), onDone); } catch (e) { toast(e.message, true); }
      };
      drop.onclick = () => $('[data-file]', body).click();
      $('[data-shoot]', body).onclick = () => $('[data-cam]', body).click();
      $('[data-file]', body).onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; handle(f); }; // 같은 사진을 다시 골라도 열리게 비운다
      $('[data-cam]', body).onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; handle(f); }; // 같은 사진을 다시 골라도 열리게 비운다
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); handle(e.dataTransfer.files[0]); };
    } else {
      body.innerHTML = `
        <p class="hint" style="margin-bottom:8px">수식은 아래 칸에 쓰고 "삽입"을 누르세요.</p>
        <textarea class="textarea" data-q aria-label="문제" placeholder="예) 3x + 5 = 11 일 때 x의 값을 구하시오.">${esc(composing.q)}</textarea>
        <div class="chips">${['auto', 'math', 'english', 'science'].map((s) => `<button type="button" class="chip ${s === composing.subject ? 'on' : ''}" data-s="${s}">${SUBJ[s] || '과목 자동'}</button>`).join('')}</div>
        <span class="label">수식 작성</span>
        <div class="mathbar" style="margin-top:6px"><input class="input" data-math aria-label="수식 작성" placeholder="예) x^2 + 3x - 4" value="${esc(composing.math)}"><button type="button" class="btn btn-primary btn-sm" data-ins>＋ 삽입</button></div>
        <div class="sym">${['x²', 'xⁿ', '√', 'a/b', 'π', 'θ', 'α', 'β', '±', '≤', '≥', '≠', '×', '÷', '∞', '∑', '∫', '°'].map((s) => `<button type="button" data-sym="${s}">${s}</button>`).join('')}</div>
        <button type="button" class="linkish" data-clear>수식칸 지우기</button>
        <button type="button" class="btn btn-grad btn-block" style="margin-top:14px" data-go>✦ AI 풀이 시작하기</button>`;
      const q = $('[data-q]', body), mi = $('[data-math]', body), keep = () => { composing.q = q.value; composing.math = mi.value; };
      q.oninput = keep; mi.oninput = keep;
      $$('[data-s]', body).forEach((b) => b.onclick = () => { composing.subject = b.dataset.s; $$('[data-s]', body).forEach((x) => x.classList.toggle('on', x === b)); });
      const SYM = { 'x²': '^2', 'xⁿ': '^', 'a/b': '/', '√': '√(' };
      $$('[data-sym]', body).forEach((b) => b.onclick = () => {
        const v = SYM[b.dataset.sym] || b.dataset.sym;
        const p = mi.selectionStart ?? mi.value.length;
        mi.value = mi.value.slice(0, p) + v + mi.value.slice(p); mi.focus(); mi.selectionStart = mi.selectionEnd = p + v.length; keep();
      });
      $('[data-ins]', body).onclick = () => {
        if (!mi.value.trim()) { mi.focus(); return toast('수식 작성 칸에 먼저 써 주세요.', true); }
        const p = q.selectionStart ?? q.value.length;
        const ins = ' ' + mi.value.trim() + ' ';
        q.value = q.value.slice(0, p) + ins + q.value.slice(p); mi.value = ''; q.focus(); keep();
      };
      $('[data-clear]', body).onclick = () => { mi.value = ''; mi.focus(); keep(); };
      $('[data-go]', body).onclick = () => {
        const text = q.value.trim();
        if (text.length < 2) return toast('문제를 입력해 주세요.', true);
        if (text.length > 2000) return toast(`문제는 2000자까지 쓸 수 있어요. (지금 ${text.length}자)`, true);
        if (solving) return toast('앞 문제를 풀고 있어요. 잠시만 기다려 주세요.', true);
        if (onDone) onDone();
        startSolve({ text, subject: composing.subject });
      };
    }
  }

  // ---------------------------------------------------------------- 사진/입력 모달
  function openPhoto() {
    const m = modal(`<div class="modal-h"><h3>사진으로 문제 올리기</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b"><div data-c></div></div>`, { keeps: true, onClose: refresh });
    renderComposer($('[data-c]', m.el), 'photo', m.close);
  }
  function openInput() {
    const m = modal(`<div class="modal-h"><h3>직접 입력하기</h3><button class="btn-icon" data-close>✕</button></div><div class="modal-b"><div data-c></div></div>`, { size: 'lg', keeps: true, onClose: refresh });
    renderComposer($('[data-c]', m.el), 'input', m.close);
  }
  function openPhotoPreview(url, onDone) {
    const m = modal(`<div class="modal-h"><h3>이 사진이 맞나요?</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b">
        <img class="preview-img" src="${url}" alt="업로드한 문제 사진">
        <div class="field" style="margin-top:14px"><label>문제 텍스트 (선택)</label><input class="input" data-t maxlength="500" placeholder="예) 3번 문제만 풀어 주세요"></div>
      </div>
      <div class="modal-f"><button class="btn btn-outline" data-close>다시 올리기</button><button class="btn btn-primary" data-go>이 사진으로 풀이하기</button></div>`);
    $('[data-go]', m.el).onclick = () => { if (solving) return toast('앞 문제를 풀고 있어요. 잠시만 기다려 주세요.', true); const text = $('[data-t]', m.el).value.trim(); m.close(); if (onDone) onDone(); startSolve({ image: url, text, subject: 'auto' }); };
  }

  // ---------------------------------------------------------------- 풀이 모달
  let solving = false;
  function startSolve(payload) {
    let closed = false;
    const m = modal(`<div class="modal-h"><span class="avatar" style="border-radius:9px">✦</span><h3>AI 단계별 풀이</h3><button class="btn-icon" type="button" data-close aria-label="닫기">✕</button></div>
      <div class="modal-b"></div><div class="modal-f" hidden><button class="btn btn-outline" type="button" data-close>닫기</button><button class="btn btn-primary" type="button" data-again>다시 시도</button></div>`, { size: 'lg', locked: true, onClose: () => { closed = true; refresh(); } });
    const b = $('.modal-b', m.el), f = $('.modal-f', m.el);
    const go = async () => {
      solving = true; f.hidden = true;
      b.innerHTML = '<div class="loading"><div class="spinner"></div><p>AI가 문제를 분석하고 있어요...</p></div>';
      try {
        const r = await M.solve(M.me().id, payload);
        if (!payload.image) composing.q = '';
        if (closed) { toast('풀이가 끝났어요. 최근 기록에서 볼 수 있어요.'); return refresh(); } // 다른 일을 하고 있으면 끼어들지 않는다
        m.close(); openSolution(r);
      } catch (e) {
        if (closed) return toast(`풀지 못했어요. ${e.message}`, true);
        b.innerHTML = `<div class="empty">${esc(e.message)}</div>`; f.hidden = false;
      } finally { solving = false; }
    };
    $('[data-again]', m.el).onclick = go;
    go();
  }

  /** 오답을 언제 다시 풀지 */
  function reviewLabel(n) {
    if (!n) return '';
    if (!n.reviewOn) return '다 익혔어요 ✓';
    const d = Math.round((new Date(n.reviewOn) - new Date(Store.util.fmtDate(new Date()))) / Store.DAY);
    return d <= 0 ? '오늘 다시 풀 문제' : d === 1 ? '내일 다시 풀어요' : `${d}일 뒤에 다시 풀어요`;
  }

  /** 문제 끝에 있는 보기 "1) ... 2) ..." 를 떼어 낸다. 객관식이 아니거나 여러 개를 고르는 문제면 null */
  function splitChoices(question) {
    const lines = String(question).trim().split('\n');
    while (lines.length > 1 && (!lines[lines.length - 1].trim() || /^(?!\s*[1-9①-⑨]\)?).{0,20}번호.{0,12}(쓰|써|적|고르|입력|선택)/.test(lines[lines.length - 1]))) lines.pop(); // 보기 뒤에 붙은 "번호를 쓰시오"
    const one = lines[lines.length - 1].match(/^(.*\S)\s+(1\)\s+\S.*\s2\)\s+\S.*)$/);
    if (one && one[1].split('(').length === one[1].split(')').length) lines.splice(-1, 1, one[1], one[2]); // 질문과 보기를 한 줄에 쓴 경우
    if (/^\s*1\).+\s2\)\s*\S/.test(lines[lines.length - 1])) lines.push(...lines.pop().split(/\s+(?=[2-9]\)\s*\S)/)); // 한 줄에 이어 쓴 보기
    const opts = [];
    while (lines.length) {
      if (!lines[lines.length - 1].trim()) { lines.pop(); continue; }
      const m = lines[lines.length - 1].match(/^\s*(?:([1-9])\)|([①-⑨]))\s*(\S.*)$/);
      if (!m) break;
      const no = m[1] ? Number(m[1]) : '①②③④⑤⑥⑦⑧⑨'.indexOf(m[2]) + 1;
      if (opts.length && no !== opts[0].no - 1) return null;
      opts.unshift({ no, text: m[3] }); lines.pop();
      if (no === 1) break;
    }
    const stem = lines.join('\n').trim();
    return opts.length > 1 && opts[0].no === 1 && stem && !/(모두|전부)\s*(고르|골라|찾으|찾아|쓰|써|선택하)/.test(stem) ? { stem, opts } : null;
  }
  let pickNo = 0;
  /** 객관식이면 입력칸 대신 보기를 눌러 고른다. 고른 번호는 원래 입력칸에 들어가서 저장과 채점은 똑같이 된다 */
  function pickable(input, question, qEl, before) {
    const c = splitChoices(question); if (!c) return;
    qEl.innerHTML = (before || '') + MathText.html(c.stem);
    const box = document.createElement('div'), bar = input.closest('.mathbar'), name = `pick${++pickNo}`;
    box.className = 'opts'; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', '보기');
    const mine = (input.value.match(/^\s*([1-9])\s*(?:번|\)|$)/) || [])[1];
    box.innerHTML = c.opts.map((o) => `<label class="opt"><input type="radio" name="${name}" value="${o.no}" ${mine === String(o.no) ? 'checked' : ''}><b>${o.no}</b><span>${MathText.html(o.text)}</span></label>`).join('');
    (bar || input).before(box);
    input.style.display = 'none'; input.dataset.pick = 1;
    if (bar) bar.classList.add('only-btn');
    const lock = () => $$('input', box).forEach((i) => { i.disabled = input.readOnly; });
    box.onchange = (e) => { input.value = e.target.value; input.dispatchEvent(new Event('input')); };
    new MutationObserver(lock).observe(input, { attributes: true, attributeFilter: ['readonly'] });
    lock();
  }
  const askAnswer = (input) => toast(input.dataset.pick ? '보기에서 번호를 골라 주세요.' : '답을 입력해 주세요.', true);

  /** 목록에서 추천 문제를 알아보게 */
  const recMark = (r) => (r.recommended ? ` · 추천 문제 ${r.correct ? '정답' : '오답'}` : '');

  function openSolution(r, view) {
    const me = M.me();
    const m = modal(`<div class="modal-h"><span class="avatar" style="border-radius:9px">✦</span><h3>AI 단계별 풀이</h3><button class="btn-icon" data-close>✕</button></div><div class="modal-b" data-b></div>`, { size: 'lg', onClose: refresh });
    const b = $('[data-b]', m.el);
    const qbox = () => `<div class="q-box"><span class="label">${r.recommended ? '추천 문제' : '질문'} · ${SUBJ[r.subject]}</span>${r.image ? `<img src="${r.image}" alt="업로드한 문제 사진">` : ''}<p>${MathText.html(r.question)}</p></div>`;

    // 정답을 아직 안 봤거나 다시 푸는 중이면 힌트부터 보여준다
    const retry = view === 'retry';
    let open = r.revealed && !retry, hints = 0, draft = '';
    const home = () => (open ? solution() : tryView());
    function tryView() {
      const max = r.steps.length - 1;
      const step = (i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(r.steps[i])}</p></div>`;
      b.innerHTML = `${qbox()}
        <div class="field"><label>먼저 풀어 볼까요?</label><div class="mathbar"><input class="input" data-ans maxlength="200" autocomplete="off" placeholder="답을 입력하세요" value="${esc(draft)}"><button class="btn btn-primary" type="button" data-chk>채점하기</button></div></div>
        <p class="try-res" data-res role="status"></p>
        <div class="steps" data-steps>${r.steps.slice(0, hints).map((_, i) => step(i)).join('')}</div>
        <div class="sol-actions">
          <button class="btn btn-soft" type="button" data-hint></button>
          <button class="btn btn-outline" type="button" data-all>정답과 풀이 보기</button>
        </div>
        <button class="linkish" style="margin-top:10px" type="button" data-chat>💬 이 문제로 대화하기</button>`;
      const inp = $('[data-ans]', b), hb = $('[data-hint]', b);
      if (/^\s*[(]?[1-9①-⑨]\s*(번|\)|$)/.test(r.answer)) pickable(inp, r.question, $('.q-box p', b));
      const label = () => { hb.hidden = max < 1; hb.disabled = hints >= max; hb.textContent = hints >= max ? '힌트를 다 봤어요' : `💡 힌트 보기 (${hints}/${max})`; };
      label();
      hb.onclick = () => { $('[data-steps]', b).insertAdjacentHTML('beforeend', step(hints++)); label(); };
      inp.oninput = () => { draft = inp.value; };
      inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('[data-chk]', b).click(); };
      $('[data-chk]', b).onclick = async (e) => {
        const v = inp.value.trim(); if (!v) return askAnswer(inp);
        let ok;
        if (!await busy(e.currentTarget, async () => { ok = await M.tryAnswer(r.id, v); })) return;
        if (ok) { open = true; return solution(true); }
        $('[data-res]', b).textContent = hints < max ? '아쉬워요. 힌트를 보고 다시 풀어 볼까요?' : '아쉬워요. 다시 한 번 풀어 볼까요?';
      };
      $('[data-all]', b).onclick = (e) => busy(e.currentTarget, async () => { await (retry ? M.tryAnswer(r.id, null) : M.reveal(r.id)); open = true; solution(); });
      $('[data-chat]', b).onclick = chat;
    }

    function solution(solved, note) {
      b.innerHTML = `${note ? `<div class="solved" role="status">${note}</div>` : ''}${solved === true ? `<div class="solved">정답이에요! 🎉${retry ? `<small>${reviewLabel(M.wrongNotes(me.id).find((n) => n.recordId === r.id))}</small>` : ''}</div>` : ''}${qbox()}
        <div class="steps">${r.steps.map((s, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(s)}</p></div>`).join('')}</div>
        <div class="answer"><small>정답</small><b>${MathText.html(r.answer)}</b>${r.userAnswer == null ? '' : `<small style="margin:6px 0 0">내 답: ${MathText.html(r.userAnswer)} · ${r.correct ? '맞았어요' : '틀렸어요'}</small>`}</div>
        ${r.redoLeft > 0 ? `<button class="linkish" type="button" data-a="redo">🔄 풀이가 이상하면 다시 만들기 (${r.redoLeft}번 남음)</button>` : ''}
        <div class="sol-actions">
          <button class="btn btn-outline" data-a="note">📒 오답노트에 저장</button>
          <button class="btn btn-outline" data-a="chat">💬 이 문제로 대화하기</button>
          <button class="btn btn-outline" data-a="more">＋ 다른 문제 질문하기</button>
          <button class="btn btn-primary" data-a="sim">✦ 유사문제로 연습하기</button>
        </div>
        ${r.similar.length ? `<button class="linkish" style="margin-top:10px" data-a="simlog">유사문제 연습 기록 (${r.similar.length})</button>` : ''}`;
      if ($('[data-a="redo"]', b)) $('[data-a="redo"]', b).onclick = redo;
      $('[data-a="note"]', b).onclick = () => openSaveNote(r);
      $('[data-a="chat"]', b).onclick = chat;
      $('[data-a="more"]', b).onclick = () => openFollowUp(m);
      $('[data-a="sim"]', b).onclick = similar;
      if ($('[data-a="simlog"]', b)) $('[data-a="simlog"]', b).onclick = simLog;
    }

    async function redo() {
      if (!await confirmBox('풀이 다시 만들기', '지금 풀이가 새 풀이로 바뀌어요.', '다시 만들기')) return;
      const old = MathText.text(r.answer);
      b.innerHTML = '<div class="loading"><div class="spinner"></div><p>AI가 처음부터 다시 풀고 있어요...</p></div>';
      try {
        await M.redoSolution(r.id);
        const now = MathText.text(r.answer);
        if (!m.el.isConnected) { toast('새 풀이가 준비됐어요.'); return refresh(); }
        solution(false, now === old ? '새 풀이예요. 정답은 그대로예요.' : `새 풀이예요. 정답이 바뀌었어요.<small>${esc(old)} → ${esc(now)}</small>`);
      } catch (e) { toast(e.message, true); if (m.el.isConnected) solution(); }
    }
    async function chat() {
      b.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      let hist;
      try { hist = await M.chatHistory(r.id); } catch (e) { toast(e.message, true); return home(); }
      b.innerHTML = `${qbox()}
        <div class="chat" data-chat>${hist.length ? hist.map(bubble).join('') : '<div class="bubble ai">이 문제에 대해 물어보세요. 예) "2단계가 이해가 안 돼요"</div>'}</div>
        <div class="chat-in"><textarea class="textarea" data-in maxlength="1000" aria-label="질문" placeholder="궁금한 점을 입력해 주세요"></textarea><button class="btn btn-primary" data-send>전송</button></div>
        <button class="linkish" data-back>← 풀이로 돌아가기</button>`;
      const box = $('[data-chat]', b), inp = $('[data-in]', b);
      box.scrollTop = box.scrollHeight;
      $('[data-back]', b).onclick = home;
      let sending = false;
      const send = async () => {
        const t = inp.value.trim(); if (sending) return;
        if (!t) { inp.focus(); return toast('궁금한 점을 입력해 주세요.', true); }
        sending = true;
        inp.value = ''; box.insertAdjacentHTML('beforeend', bubble({ role: 'user', text: t }) + '<div class="bubble ai" data-typing>…</div>'); box.scrollTop = box.scrollHeight;
        try { hist = hist.concat(await M.sendChat(r.id, t)); box.innerHTML = hist.map(bubble).join(''); }
        catch (e) { $('[data-typing]', box).previousElementSibling.remove(); $('[data-typing]', box).remove(); inp.value = t; toast(e.message, true); }
        sending = false;
        box.scrollTop = box.scrollHeight;
      };
      $('[data-send]', b).onclick = send;
      inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } };
      inp.focus();
    }
    const bubble = (x) => `<div class="bubble ${x.role}">${MathText.html(x.text)}</div>`;

    async function similar() {
      b.innerHTML = `<div class="loading"><div class="spinner"></div><p><b>AI가 유사문제를 만들고 있어요...</b><br><small>조금 시간이 걸릴 수 있어요. 잠시만 기다려 주세요.</small></p></div>`;
      try {
        const s = await M.generateSimilar(me.id, r.id);
        simView(s);
      } catch (e) { toast(e.message, true); solution(); }
    }
    function simView(s) {
      b.innerHTML = `<div class="q-box"><span class="label">유사문제</span><p>${MathText.html(s.question)}</p></div>
        <div class="field"><label>내 답</label><div class="mathbar"><input class="input" data-ans autocomplete="off" maxlength="200" placeholder="답을 입력하세요" value="${esc(s.userAnswer || '')}"><button class="btn btn-primary" data-chk>채점하기</button></div></div>
        <div data-res></div>
        <div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-outline" data-back>← 풀이로 돌아가기</button><button class="btn btn-soft" data-again>다른 유사문제</button></div>`;
      $('[data-back]', b).onclick = () => solution();
      $('[data-again]', b).onclick = similar;
      pickable($('[data-ans]', b), s.question, $('.q-box p', b));
      const showRes = (x) => {
        $('[data-res]', b).innerHTML = `<div class="answer" style="background:${x.correct ? '#ecfdf5' : '#fef2f2'};border-color:${x.correct ? '#a7f3d0' : '#fecaca'}">
          <small style="color:${x.correct ? '#16a34a' : '#dc2626'}">${x.correct ? '정답이에요! 🎉' : '아쉬워요, 다시 확인해 볼까요?'}</small>
          <b>정답: ${MathText.html(x.answer)}</b></div>
          <div class="steps" style="margin-top:10px">${(x.steps || []).map((t, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(t)}</p></div>`).join('')}</div>`;
      };
      const lock = () => { $('[data-chk]', b).disabled = true; $('[data-ans]', b).readOnly = true; };
      if (s.correct != null) { showRes(s); lock(); }
      $('[data-chk]', b).onclick = async (e) => {
        const v = $('[data-ans]', b).value.trim(); if (!v) return askAnswer($('[data-ans]', b));
        let res;
        if (await busy(e.currentTarget, async () => { res = await M.checkSimilar(r.id, s.id, v); })) { showRes(res); lock(); }
      };
      $('[data-ans]', b).onkeydown = (e) => { if (e.key === 'Enter') $('[data-chk]', b).click(); };
    }
    function simLog() {
      b.innerHTML = `<h4 style="margin-bottom:12px">유사문제 연습 기록</h4>${r.similar.slice().reverse().map((s) => `
        <div class="sim-card"><p style="font-weight:600">${MathText.html(s.question)}</p>
          <div class="res ${s.correct ? 'ok' : s.correct === false ? 'no' : ''}">${s.correct == null ? '미채점' : (s.correct ? '정답' : '오답')} · 내 답: ${MathText.html(s.userAnswer || '-')} · 정답: ${s.correct == null ? '채점 후 공개' : MathText.html(s.answer)}</div>
          <small style="color:var(--text-3)">${fmtDateTime(s.createdAt)}</small></div>`).join('')}
        <button class="linkish" data-back>← 풀이로 돌아가기</button>`;
      $('[data-back]', b).onclick = () => solution();
    }

    if (view === 'chat') chat(); else home();
  }

  function openFollowUp(parent) {
    const m = modal(`<div class="modal-h"><h3>어떻게 질문할까요?</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b">
      <div class="row-btns" style="margin:0"><button class="btn btn-outline" data-p>📷 사진으로 올리기</button><button class="btn btn-primary" data-i>✎ 직접 입력하기</button></div></div>`);
    $('[data-p]', m.el).onclick = () => { m.close(); parent.close(); openPhoto(); };
    $('[data-i]', m.el).onclick = () => { m.close(); parent.close(); openInput(); };
  }

  function openSaveNote(r) {
    const me = M.me();
    const fs = M.folders(me.id);
    const m = modal(`<div class="modal-h"><h3>오답노트에 저장</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b"><div class="field"><label>폴더</label><select class="select" data-f>${fs.map((f) => `<option>${esc(f)}</option>`).join('')}<option value="__new">+ 새 폴더 만들기</option></select></div>
      <div class="field" data-nf hidden><label>새 폴더 이름</label><input class="input" data-nn maxlength="20"></div></div>
      <div class="modal-f"><button class="btn btn-outline" data-close>취소</button><button class="btn btn-primary" data-ok>저장</button></div>`);
    $('[data-f]', m.el).onchange = (e) => { $('[data-nf]', m.el).hidden = e.target.value !== '__new'; };
    $('[data-ok]', m.el).onclick = (e) => {
      let f = $('[data-f]', m.el).value;
      if (f === '__new') { f = $('[data-nn]', m.el).value.trim(); if (!f) return toast('폴더 이름을 입력하세요.', true); }
      busy(e.currentTarget, async () => { await M.saveWrongNote(me.id, r.id, f); m.close(); toast('오답노트에 저장했어요.'); });
    };
  }

  // ---------------------------------------------------------------- AI 추천 학습
  async function openRecommend(subject) {
    const m = modal(`<div class="modal-h"><h3>✦ ${SUBJ[subject]} AI 추천 문제</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b" data-b><div class="loading"><div class="spinner"></div><p>학년에 맞는 문제를 만들고 있어요...</p></div></div>`, { size: 'lg', onClose: refresh });
    const b = $('[data-b]', m.el);
    try {
      const list = await M.recommend(subject);
      b.innerHTML = list.map((p, i) => `
        <div class="sim-card" data-i="${i}"><p style="font-weight:600;white-space:pre-wrap">${i + 1}. ${MathText.html(p.question)}</p>
          <div class="mathbar" style="margin-top:10px"><input class="input" aria-label="${i + 1}번 답" autocomplete="off" maxlength="200" placeholder="답을 입력하세요"><button class="btn btn-primary btn-sm">채점</button></div>
          <div class="res"></div></div>`).join('');
      $$('[data-i]', b).forEach((card) => {
        const p = list[card.dataset.i];
        const inp = $('input', card), res = $('.res', card);
        const btn = $('button', card);
        pickable(inp, p.question, $('p', card), `${Number(card.dataset.i) + 1}. `);
        btn.onclick = async () => {
          const v = inp.value.trim();
          if (inp.readOnly) return;
          if (!v) return askAnswer(inp);
          let r;
          if (!await busy(btn, async () => { r = await M.checkRecommended(p.id, v); })) return;
          inp.readOnly = true; btn.disabled = true; inp.value = r.userAnswer;
          res.className = 'res ' + (r.correct ? 'ok' : 'no');
          res.innerHTML = r.correct ? '정답이에요! 🎉' : `아쉬워요. 정답: ${MathText.html(r.answer)}`;
          res.insertAdjacentHTML('afterend', `<details ${r.correct ? '' : 'open'}><summary>풀이 보기</summary><div class="steps" style="margin-top:8px">${r.steps.map((t, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(t)}</p></div>`).join('')}</div></details>`);
        };
        inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) btn.click(); };
      });
    } catch (e) { b.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }

  // ---------------------------------------------------------------- 과목별 학습방
  let kept = { shown: 12, folder: '전체' }; // 팝업을 닫고 돌아와도 보던 목록 그대로
  function pageSubject(p, keep) {
    const me = requireLogin(); if (!me) return;
    const code = p.code;
    if (!['all', 'math', 'english', 'science'].includes(code)) return go('subject/all');
    let shown = kept.shown = keep ? kept.shown : 12;
    const allRecs = M.records(me.id, code);

    if (code === 'all') {
      shell('subject', `
        <div class="page-h"><div class="grow"><h1>전체 학습 기록</h1></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
        <div class="chips" style="margin:0 0 16px">
          <a class="chip" href="#/subject/math">수학 학습방</a><a class="chip" href="#/subject/english">영어 학습방</a><a class="chip" href="#/subject/science">과학 학습방</a></div>
        <div class="rgrid" data-grid></div><div style="text-align:center;margin-top:18px" data-morebox></div>`);
    } else {
      shell('subject', `
        <div class="page-h"><div class="grow"><h1>${SUBJ[code]} 학습방</h1></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
        <div class="rgrid" data-grid></div><div style="text-align:center;margin-top:18px" data-morebox></div>`);
    }
    function draw() {
      const list = allRecs;
      const grid = $('[data-grid]');
      grid.innerHTML = list.slice(0, shown).map((r) => `
        <div class="rcard" data-rec="${r.id}" role="button" tabindex="0">
          <button class="star ${r.star ? 'on' : ''}" data-star="${r.id}" aria-label="즐겨찾기">★</button>
          ${r.image ? `<div class="thumb" style="background-image:url('${r.image}')"></div>` : ''}
          <div class="meta"><span>${fmtDateTime(r.createdAt)}</span><span>${daysAgo(r.createdAt)}</span></div>
          <p>${esc(MathText.text(r.question))}</p><span class="badge gray" style="align-self:flex-start">${SUBJ[r.subject]}${recMark(r)}</span>
        </div>`).join('') || '<p class="empty" style="grid-column:1/-1">아직 이 학습방의 기록이 없어요. AI 학습실에서 문제를 풀어보세요!</p>';
      $('[data-morebox]').innerHTML = list.length > shown ? '<button class="btn btn-outline" data-more>더 보기</button>' : '';
      if ($('[data-more]')) $('[data-more]').onclick = () => { shown = kept.shown += 12; draw(); };
      $$('[data-star]').forEach((s) => s.onclick = (e) => { e.stopPropagation(); busy(s, async () => { s.classList.toggle('on', await M.toggleStar(s.dataset.star)); }); });
      bindRecords(grid);
    }
    draw();
  }

  // ---------------------------------------------------------------- 학습 리포트
  function pageReport() {
    const me = requireLogin(); if (!me) return;
    let period = 'month';
    shell('report', `
      <div class="page-h"><div class="grow"><h1>학습 리포트</h1></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
      <div class="ftabs" data-per><button data-p="day">일간</button><button data-p="week">주간</button><button data-p="month" class="on">월간</button></div>
      <div class="grid g-3" data-kpi></div>
      <div class="grid g-2" style="margin-top:18px">
        <div class="card"><div class="card-h"><h3>과목별 학습 비중</h3></div><div data-donut></div><div data-legend></div></div>
        <div class="card"><div class="card-h"><h3>최근 7일 푼 문제 수</h3></div><div data-bar style="height:280px"></div></div>
      </div>`);
    function draw() {
      const now = new Date(); const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
      const from = period === 'day' ? t0.getTime() : period === 'week' ? Store.util.startOfWeek() : Store.util.startOfMonth();
      const s = M.monthStats(me.id, from);
      $('[data-kpi]').innerHTML = `
        <div class="card kpi"><span class="ic ic-blue">📄</span><div><small>풀이한 문제 수</small><b>${s.solved}<span>개</span></b></div></div>
        <div class="card kpi"><span class="ic ic-purple">?</span><div><small>유사문제 풀이 횟수</small><b>${s.similar}<span>회</span></b></div></div>
        <div class="card kpi"><span class="ic ic-green">✓</span><div><small>유사문제 정답률</small><b>${s.rate == null ? '-' : `${s.rate}<span>%</span>`}</b></div></div>`;
      const cnt = {}; s.records.forEach((r) => { cnt[r.subject] = (cnt[r.subject] || 0) + 1; });
      const colors = { math: '#3b6cf6', english: '#f59e0b', science: '#10b981', etc: '#94a3b8' };
      const items = Object.keys(SUBJ).filter((k) => cnt[k]).map((k) => ({ label: SUBJ[k], value: cnt[k], color: colors[k] }));
      Charts.donut($('[data-donut]'), items, { empty: '이 기간의 학습 기록이 없어요.' });
      $('[data-legend]').innerHTML = items.length ? Charts.legend(items) : '';
      const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(t0.getTime() - (6 - i) * Store.DAY); return d; });
      const recs = M.records(me.id);
      Charts.bar($('[data-bar]'), days.map((d) => ({
        label: '일월화수목금토'[d.getDay()],
        value: recs.filter((r) => r.createdAt >= d.getTime() && r.createdAt < d.getTime() + Store.DAY).length,
      })), { height: 280, unit: '개' });
    }
    $$('[data-p]').forEach((b) => b.onclick = () => { period = b.dataset.p; $$('[data-p]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    draw();
  }

  // ---------------------------------------------------------------- 숙제
  function dueText(d) {
    const n = Math.round((new Date(d) - new Date(Store.util.fmtDate(new Date()))) / Store.DAY);
    return n < 0 ? '마감이 지났어요' : n === 0 ? '오늘까지' : n === 1 ? '내일까지' : `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일까지`;
  }
  function pageHomework() {
    const me = requireLogin(); if (!me) return;
    const list = M.homeworks();
    shell('homework', `
      <div class="page-h"><div class="grow"><h1>숙제</h1></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
      <div class="card">${list.map((h) => `<button class="ritem" type="button" data-hw="${h.id}">${subjIcon(h.subject)}<span class="rtxt"><b>${h.kind === 'homework' ? '' : `${testName(h)} · `}${esc(h.topic)}</b><small>${h.left ? `${dueText(h.dueOn)} · ` : ''}${h.problems.length}문제</small></span>
        ${h.kind !== 'homework' ? (h.left ? '<span class="badge blue">시작하기</span>' : `<span class="badge green">${testScore(h)}점</span>`) : h.left ? `<span class="badge ${h.left < h.problems.length ? 'amber' : 'blue'}">${h.left}문제 남음</span>` : `<span class="badge green">${h.problems.filter((p) => p.correct).length}/${h.problems.length} 맞음</span>`}</button>`).join('') || '<p class="empty">아직 숙제가 없어요.</p>'}</div>`);
    $$('[data-hw]').forEach((b) => b.onclick = () => openHomework(b.dataset.hw));
  }
  /** 쓰던 답은 낼 때까지 이 기기에 둔다 */
  function answers(id) {
    const key = `aistudy_test_${M.me().id}_${id}`;
    let v = {}; try { v = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { /* 처음부터 쓴다 */ }
    return {
      get: (no) => v[no] || '',
      set(no, t) { if (t) v[no] = t; else delete v[no]; try { if (Object.keys(v).length) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch (e) { /* 저장하지 못해도 풀 수 있다 */ } },
      clear() { localStorage.removeItem(key); },
    };
  }
  function openHomework(id) {
    const h = M.homeworks().find((x) => x.id === id);
    if (h.kind !== 'homework') return h.left ? openTest(h) : openTestResult(h);
    const m = modal(`<div class="modal-h"><h3>${SUBJ[h.subject]} · ${esc(h.topic)}</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b"><p class="hint" style="margin-bottom:10px">답은 한 번만 낼 수 있어요.</p>${h.problems.map((p) => `<div class="sim-card" data-no="${p.no}"></div>`).join('')}</div>`, { size: 'lg', onClose: refresh });
    const mem = answers(h.id);
    const draw = (p) => {
      const card = $(`[data-no="${p.no}"]`, m.el), q = `<p style="font-weight:600;white-space:pre-wrap">${p.no}. ${MathText.html(p.question)}</p>`;
      if (p.correct != null) {
        card.innerHTML = `${q}<div class="res ${p.correct ? 'ok' : 'no'}">${p.correct ? '정답이에요! 🎉' : `아쉬워요. 내 답: ${MathText.html(p.userAnswer)} · 정답: ${MathText.html(p.answer)}`}</div>
          <details ${p.correct ? '' : 'open'}><summary>풀이 보기</summary><div class="steps" style="margin-top:8px">${(p.steps || []).map((t, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(t)}</p></div>`).join('')}</div></details>`;
        return;
      }
      card.innerHTML = `${q}<div class="mathbar" style="margin-top:10px"><input class="input" maxlength="200" autocomplete="off" placeholder="답을 입력하세요" aria-label="${p.no}번 답" value="${esc(mem.get(p.no))}"><button class="btn btn-primary btn-sm" type="button">내기</button></div>`;
      const inp = $('input', card), btn = $('button', card);
      pickable(inp, p.question, $('p', card), `${p.no}. `);
      inp.oninput = () => mem.set(p.no, inp.value);
      btn.onclick = () => {
        const v = inp.value.trim(); if (!v) return askAnswer(inp);
        busy(btn, async () => {
          const r = await M.answerHomework(h.id, p.no, v); mem.set(p.no, ''); draw(r);
          const now = M.homeworks().find((x) => x.id === h.id);
          if (!now.left) toast(`숙제를 다 했어요! ${now.problems.length}문제 중 ${now.problems.filter((x) => x.correct).length}개 맞았어요.`);
        });
      };
      inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) btn.click(); };
    };
    h.problems.forEach(draw);
  }

  // ---------------------------------------------------------------- 진단 평가
  const testName = (h) => (h.kind === 'pre' ? '학기 초 평가' : '학기 말 평가');
  const testScore = (h) => UI.score(h.problems.filter((p) => p.correct).length, h.problems.length);
  function openTest(h) {
    const mem = answers(h.id);
    const m = modal(`<div class="modal-h"><h3>${testName(h)} · ${esc(h.topic)}</h3><button class="btn-icon" data-close aria-label="닫기">✕</button></div>
      <div class="modal-b"><p class="hint" style="margin-bottom:10px">모르는 문제는 비워 두세요.</p>${h.problems.map((p) => `<div class="sim-card"><p style="font-weight:600;white-space:pre-wrap">${p.no}. ${MathText.html(p.question)}</p>
        <input class="input" style="margin-top:10px" data-a="${p.no}" maxlength="200" autocomplete="off" placeholder="답을 입력하세요" aria-label="${p.no}번 답" value="${esc(mem.get(p.no))}"></div>`).join('')}</div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="button" data-ok>제출하기</button></div>`, { size: 'lg', locked: true, onClose: refresh });
    const inputs = $$('[data-a]', m.el);
    inputs.forEach((i) => { const p = h.problems.find((x) => String(x.no) === i.dataset.a); pickable(i, p.question, $('p', i.parentElement), `${p.no}. `); i.oninput = () => mem.set(i.dataset.a, i.value); });
    const btn = $('[data-ok]', m.el);
    btn.onclick = async () => {
      const answers = inputs.map((i) => i.value.trim()), blank = answers.filter((a) => !a).length;
      if (!await confirmBox('평가 제출', `${blank ? `아직 안 쓴 문제가 ${blank}개 있어요.<br>` : ''}제출하면 답을 고칠 수 없어요.`, '제출하기')) return;
      btn.textContent = '채점하는 중...';
      busy(btn, async () => { await M.submitTest(h.id, answers); mem.clear(); m.close(); openTestResult(M.homeworks().find((x) => x.id === h.id)); },
        (msg) => { btn.textContent = '제출하기'; toast(msg, true); });
    };
  }
  function openTestResult(h) {
    const n = testScore(h), up = h.preScore == null ? null : n - h.preScore, open = h.problems.some((p) => p.answer);
    modal(`<div class="modal-h"><h3>${testName(h)} · ${esc(h.topic)}</h3><button class="btn-icon" data-close aria-label="닫기">✕</button></div>
      <div class="modal-b"><div class="score"><b>${n}점</b><p>${h.problems.length}문제 중 ${h.problems.filter((p) => p.correct).length}개 맞았어요</p>
        ${up == null ? '' : `<p>학기 초 ${h.preScore}점 → 학기 말 ${n}점${up > 0 ? ` <strong>${up}점 올랐어요! 🎉</strong>` : ''}</p>`}</div>
        ${UI.areaScores([{ label: '', items: h.problems }])}
        ${open ? h.problems.map((p) => `<div class="sim-card"><p style="font-weight:600;white-space:pre-wrap">${p.no}. ${MathText.html(p.question)}</p>
          <div class="res ${p.correct ? 'ok' : 'no'}">${p.correct ? '맞았어요' : `내 답: ${p.userAnswer ? MathText.html(p.userAnswer) : '안 씀'} · 정답: ${MathText.html(p.answer)}`}</div>
          <details><summary>풀이 보기</summary><div class="steps" style="margin-top:8px">${(p.steps || []).map((t, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(t)}</p></div>`).join('')}</div></details></div>`).join('')
          : `<p class="hint" style="margin-top:14px">정답과 풀이는 마감일(${dueText(h.dueOn).replace('까지', '')})이 지나면 볼 수 있어요.</p>`}</div>`, { size: 'lg', onClose: refresh });
  }

  // ---------------------------------------------------------------- 오답노트
  function pageWrongNote(p, keep) {
    const me = requireLogin(); if (!me) return;
    let folder = keep && M.folders(me.id).includes(kept.folder) ? kept.folder : '전체';
    shell('wrongnote', `
      <div class="page-h"><div class="grow"><h1>오답노트</h1></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
      <div class="ftabs" data-tabs></div><div class="grid g-2" data-list></div>`);
    function draw() {
      kept.folder = folder;
      const notes = M.wrongNotes(me.id);
      const fs = M.folders(me.id);
      $('[data-tabs]').innerHTML = `<button data-f="전체" class="${folder === '전체' ? 'on' : ''}">전체</button>` +
        fs.map((f) => `<button data-f="${esc(f)}" class="${folder === f ? 'on' : ''}">${esc(f)} (${notes.filter((n) => n.folder === f).length})</button>`).join('') +
        '<button data-newf>+ 폴더</button>';
      const list = notes.filter((n) => folder === '전체' || n.folder === folder);
      $('[data-list]').innerHTML = list.map((n) => `
        <div class="wcard">
          <div class="top">${subjIcon(n.record.subject)}<div class="t"><b>${SUBJ[n.record.subject]}</b><small>${esc(n.folder)} · ${daysAgo(n.createdAt)}</small></div>
            <select class="select" data-mv="${n.id}" aria-label="폴더 옮기기">${fs.map((f) => `<option ${f === n.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>
            <button class="btn-icon" data-del="${n.id}" aria-label="삭제">✕</button></div>
          <button class="q" type="button" data-open="${n.record.id}">${esc(MathText.text(n.record.question))}</button>
          <div class="rv"><span class="ans">${reviewLabel(n)}</span><button class="btn btn-soft btn-sm" type="button" data-retry="${n.record.id}">다시 풀기</button></div>
        </div>`).join('') || '<p class="empty" style="grid-column:1/-1">저장한 문제가 없어요. 풀이 화면에서 "오답노트에 저장"을 눌러보세요.</p>';
      $$('[data-f]').forEach((b) => b.onclick = () => { folder = b.dataset.f; draw(); });
      $('[data-newf]').onclick = () => {
        const m = modal(`<div class="modal-h"><h3>새 폴더 만들기</h3><button class="btn-icon" data-close>✕</button></div>
          <form data-ff novalidate><div class="modal-b"><div class="field"><label>폴더 이름</label><input class="input" name="n" maxlength="20" autocomplete="off"></div></div>
          <div class="modal-f"><button class="btn btn-outline" type="button" data-close>취소</button><button class="btn btn-primary" type="submit">만들기</button></div></form>`);
        $('input', m.el).focus();
        $('[data-ff]', m.el).onsubmit = (e) => {
          e.preventDefault();
          const name = $('input', m.el).value.trim(); if (!name) return toast('폴더 이름을 입력하세요.', true);
          busy($('button[type=submit]', m.el), async () => { await M.addFolder(me.id, name); m.close(); folder = name; draw(); });
        };
      };
      $$('[data-mv]').forEach((s) => s.onchange = async () => { if (await busy(s, () => M.moveWrongNote(s.dataset.mv, s.value))) toast('폴더를 옮겼어요.'); draw(); });
      $$('[data-del]').forEach((b) => b.onclick = async () => { if (await confirmBox('오답노트에서 삭제', '이 문제를 오답노트에서 삭제할까요? 학습 기록은 남아 있어요.', '삭제', true)) busy(b, async () => { await M.deleteWrongNote(b.dataset.del); draw(); }); });
      $$('[data-retry]').forEach((x) => x.onclick = () => openSolution(M.record(x.dataset.retry), 'retry'));
      $$('[data-open]').forEach((p) => p.onclick = () => openSolution(M.record(p.dataset.open)));
    }
    draw();
  }

  // ---------------------------------------------------------------- 내 정보 (소속은 선생님이 관리하므로 보기만 한다)
  function pageProfile() {
    const me = requireLogin(); if (!me) return;
    const row = (k, v) => `<div class="field"><label>${k}</label><input class="input" value="${esc(v)}" readonly></div>`;
    shell('', `
      <div class="page-h"><div class="grow"><h1>내 정보</h1></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
      <div class="card" style="max-width:500px;margin:0 auto">
        ${row('아이디', me.loginId)}${row('이름', me.name)}${row('학교', Store.school(me.schoolId).name)}${row('학년', me.grade ? me.grade + '학년' : '-')}
        <p class="hint" style="margin-bottom:14px">잘못된 정보가 있으면 담임선생님에게 말씀해 주세요.</p>
        <button class="btn btn-grad btn-block" type="button" id="pw">비밀번호 변경</button>
      </div>`);
    $('#pw').onclick = () => UI.passwordModal(M.changePassword, true);
  }

  // ---------------------------------------------------------------- 라우팅
  const run = UI.router({
    login: pageLogin,
    first: () => { const me = M.me(); if (!me || !(me.mustChange || !me.agreed)) return go('main'); UI.firstLogin(esc(me.name), me, M, () => go('main'), async () => { await M.logout(); go('login'); }, true); },
    main: pageMain,
    study: pageStudy,
    'subject/:code': pageSubject,
    homework: pageHomework,
    report: pageReport,
    wrongnote: pageWrongNote,
    profile: pageProfile,
  }, () => go(M.me() ? 'main' : 'login'), () => Store.sync());
  /** 모달 닫힌 뒤 현재 페이지 갱신(새 기록 반영) — 입력 중인 폼이 있는 페이지는 제외 */
  function refresh() { if (!document.querySelector('.modal-back') && /#\/(main|study|homework|subject|wrongnote|report)/.test(location.hash)) run(true); }
  run();
})();
