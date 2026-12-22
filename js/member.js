/* =========================================================================
 * member.js — 학생(멤버) 화면
 * 라우트: #/login #/signup #/main #/study #/subject/:code #/report #/wrongnote #/profile
 * ========================================================================= */
(function () {
  'use strict';
  const { $, $$, toast, modal, confirmBox, go, busy } = UI;
  const M = Store.Member;
  const { esc, fmtDateTime, daysAgo, minutesLabel, num, DAY: _ } = Object.assign({}, Store.util, { DAY: Store.DAY });
  const SUBJ = Store.SUBJECTS;
  const app = document.getElementById('app');

  const SUBJ_ICON = { math: 'x²', english: 'A', science: '⚗', etc: '•' };
  const subjIcon = (s) => `<span class="rico s-${s}">${SUBJ_ICON[s] || '•'}</span>`;

  // ---------------------------------------------------------------- 공통 셸
  function requireLogin() {
    const me = M.me();
    if (!me) { go('login'); return null; }
    return me;
  }

  function shell(active, inner) {
    const me = M.me();
    const sc = Store.school(me.schoolId);
    const city = Store.city(sc.cityCode);
    const navItems = [
      ['main', '홈'], ['study', 'AI 학습실'], ['subject', '과목별 학습방'], ['report', '학습 리포트'], ['wrongnote', '오답노트'],
    ];
    app.innerHTML = `
      <header class="topbar">
        <div class="topbar-in">
          <a class="tb-brand" href="#/main"><span class="logo">${city.logo ? `<img src="${esc(city.logo)}" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:inherit">` : '🤖'}</span><span><b>${esc(city.name)} AI 학습</b><small>지원 시스템</small></span></a>
          <span class="tb-school">${esc(sc.name)}</span>
          <nav class="nav">
            <a href="#/main" class="${active === 'main' ? 'on' : ''}">홈</a>
            <a href="#/study" class="${active === 'study' ? 'on' : ''}">AI 학습실</a>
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
              <a href="#/profile">개인정보 변경</a>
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
      <footer class="footer"><span>${esc(sc.name)} AI 학습 지원 시스템 · 초·중·고 학생 자기주도 학습 플랫폼</span><span>안전한 학습 환경 · 개인 맞춤형 AI 풀이 · 버전 ${UI.VERSION}</span></footer>`;

    $$('[data-dd]').forEach((dd) => {
      $('button', dd).addEventListener('click', (e) => { e.stopPropagation(); const o = dd.classList.contains('open'); closeMenus(); if (!o) dd.classList.add('open'); });
    });
    $('[data-act="pw"]').onclick = () => UI.passwordModal(M.changePassword);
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
      <span class="rtxt"><b>${esc(MathText.text(r.question))}</b><small>${fmtDateTime(r.createdAt)}${showDate ? ' · ' + daysAgo(r.createdAt) : ''}</small></span>
      ${showDate ? '' : `<span class="ago">${daysAgo(r.createdAt)}</span>`}</button>`;
  }
  function bindRecords(root) {
    $$('[data-rec]', root).forEach((b) => b.addEventListener('click', (e) => {
      if (e.target.closest('.star')) return;
      openSolution(M.record(b.dataset.rec));
    }));
  }

  // ---------------------------------------------------------------- 로그인
  function pageLogin() {
    if (M.me()) return go('main');
    app.innerHTML = `
      <div class="auth"><form class="auth-card" id="f" novalidate>
        <div class="brand"><span class="logo">🤖</span>AI 학습 지원</div>
        <h1>다시 만나서 반가워요</h1>
        <p class="sub">아이디와 비밀번호를 입력해 로그인하세요</p>
        <div class="field"><label for="id">아이디</label><input class="input" id="id" placeholder="아이디를 입력하세요" autocomplete="username"></div>
        <div class="field"><label for="pw">비밀번호</label><input class="input" id="pw" type="password" placeholder="비밀번호를 입력하세요" autocomplete="current-password"></div>
        <div class="err" id="e"></div>
        <button class="btn btn-grad btn-block" type="submit">로그인</button>
        <div class="or">또는</div>
        <p class="foot">아직 계정이 없으신가요? <a href="#/signup">회원가입</a></p>
        <p class="foot"><small>버전 ${UI.VERSION}</small></p>
      </form></div>`;
    $('#f').onsubmit = (e) => {
      e.preventDefault();
      $('#e').textContent = '';
      busy($('#f button[type=submit]'), async () => { await M.login($('#id').value.trim(), $('#pw').value); go('main'); }, (msg) => { $('#e').textContent = msg; });
    };
  }

  // ---------------------------------------------------------------- 회원가입 (단계형)
  function pageSignup() {
    const st = { step: 1, data: {} };
    const age = (b) => { const d = new Date(b), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
    const needGuardian = () => st.data.birth && age(st.data.birth) < 14;
    const steps = () => needGuardian() ? ['basic', 'guardian', 'school', 'account'] : ['basic', 'school', 'account'];

    function render() {
      const list = steps(); const key = list[st.step - 1];
      const pct = (st.step / list.length) * 100;
      const d = st.data;
      let body = '';
      if (key === 'basic') {
        body = `
          <div class="field"><label>이름<span class="req">*</span></label><input class="input" name="name" value="${esc(d.name || '')}" placeholder="이름을 입력하세요"></div>
          <div class="field"><label>휴대폰 번호<span class="req">*</span></label><input class="input" name="phone" value="${esc(d.phone || '')}" inputmode="numeric" placeholder="01012345678 (숫자만 입력)"></div>
          <div class="field"><label>생년월일<span class="req">*</span></label><input class="input" type="date" name="birth" value="${esc(d.birth || '')}" max="${Store.util.fmtDate(Date.now())}">
            <span class="hint">만 14세 미만은 법정대리인(학부모) 동의가 추가로 필요해요.</span></div>`;
      } else if (key === 'guardian') {
        body = `
          <p class="hint" style="margin-bottom:14px">만 14세 미만 회원은 개인정보 수집·이용에 법정대리인의 동의가 필요해요.</p>
          <div class="field"><label>법정대리인 이름<span class="req">*</span></label><input class="input" name="gName" value="${esc(d.gName || '')}"></div>
          <div class="field"><label>법정대리인 휴대폰<span class="req">*</span></label><input class="input" name="gPhone" value="${esc(d.gPhone || '')}" inputmode="numeric" placeholder="숫자만 입력"></div>
          <label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;margin-bottom:14px"><input type="checkbox" name="gAgree" ${d.gAgree ? 'checked' : ''}> 법정대리인으로서 자녀의 개인정보 수집·이용에 동의합니다.</label>`;
      } else if (key === 'school') {
        const cities = Store.load().cities.filter((c) => c.status === 'active');
        const schools = Store.load().schools.filter((s) => s.cityCode === d.city && (!d.level || s.level === d.level));
        const maxGrade = d.level === 'elementary' ? 6 : 3;
        body = `
          <div class="field"><label>지역<span class="req">*</span></label><select class="select" name="city"><option value="">지역을 선택하세요</option>${cities.map((c) => `<option value="${c.code}" ${d.city === c.code ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>학교 구분<span class="req">*</span></label><div class="seg" id="lv">${Object.entries(Store.LEVELS).map(([k, v]) => `<button type="button" data-lv="${k}" class="${d.level === k ? 'on' : ''}">${v}</button>`).join('')}</div></div>
          <div class="field"><label>학교명<span class="req">*</span></label><select class="select" name="schoolId" ${d.city ? '' : 'disabled'}><option value="">${d.city ? '학교를 선택하세요' : '지역을 먼저 선택하세요'}</option>${schools.map((s) => `<option value="${s.id}" ${Number(d.schoolId) === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
          <div class="field"><label>학년<span class="req">*</span></label><select class="select" name="grade"><option value="">학년을 선택하세요</option>${Array.from({ length: maxGrade }, (_, i) => `<option value="${i + 1}" ${Number(d.grade) === i + 1 ? 'selected' : ''}>${i + 1}학년</option>`).join('')}</select></div>`;
      } else {
        body = `
          <div class="field"><label>가입 코드<span class="req">*</span></label><input class="input" name="code" value="${esc(d.code || '')}" placeholder="담당자에게 받은 코드를 입력하세요" autocomplete="off" autocapitalize="characters"></div>
          <div class="field"><label>아이디<span class="req">*</span></label><input class="input" name="loginId" value="${esc(d.loginId || '')}" placeholder="영문 소문자/숫자 3~20자" autocomplete="off"></div>
          <div class="field"><label>비밀번호<span class="req">*</span></label><input class="input" type="password" name="pw" placeholder="8자 이상, 영문/숫자/특수문자 중 2종류 이상" autocomplete="new-password"></div>
          <div class="field"><label>비밀번호 확인<span class="req">*</span></label><input class="input" type="password" name="pw2" autocomplete="new-password"></div>
          <label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;margin-bottom:14px"><input type="checkbox" name="agree"> [필수] 이용약관 및 개인정보 수집·이용에 동의합니다.</label>`;
      }
      app.innerHTML = `
        <div class="auth"><form class="auth-card" id="f" novalidate>
          <div class="brand"><span class="logo">🤖</span>AI 학습 지원</div>
          <h1>회원가입</h1>
          <p class="sub">지역을 선택하면 해당 지역 학교 재학생만 가입할 수 있어요</p>
          <div class="progress"><i style="width:${pct}%"></i></div>
          ${body}
          <div class="err" id="e"></div>
          <div style="display:flex;gap:8px">
            ${st.step > 1 ? '<button class="btn btn-outline" type="button" id="prev">이전</button>' : ''}
            <button class="btn btn-grad" style="flex:1" type="submit">${st.step === list.length ? '가입 완료' : '다음'}</button>
          </div>
          <p class="foot" style="margin-top:16px">이미 계정이 있으신가요? <a href="#/login">로그인</a></p>
        </form></div>`;
      const f = $('#f');
      const collect = () => { $$('input,select', f).forEach((i) => { d[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'password' ? i.value : i.value.trim(); }); };
      $$('[data-lv]').forEach((b) => b.onclick = () => { collect(); d.level = b.dataset.lv; d.schoolId = ''; d.grade = ''; render(); });
      const citySel = $('select[name=city]', f);
      if (citySel) citySel.onchange = () => { collect(); d.schoolId = ''; render(); };
      if ($('#prev')) $('#prev').onclick = () => { collect(); st.step--; render(); };
      f.onsubmit = (e) => {
        e.preventDefault(); collect();
        const err = validate(key);
        if (err) { $('#e').textContent = err; return; }
        if (st.step < steps().length) { st.step++; render(); return; }
        busy($('button[type=submit]', f), async () => {
          await M.signup({ code: d.code, loginId: d.loginId, pw: d.pw, name: d.name, phone: d.phone, birth: d.birth, schoolId: d.schoolId, grade: d.grade, guardian: needGuardian() ? { name: d.gName, phone: d.gPhone, agreed: d.gAgree } : null });
          await M.login(d.loginId, d.pw);
          toast('가입을 환영해요! 🎉');
          go('main');
        }, (msg) => { $('#e').textContent = msg; });
      };
    }
    function validate(key) {
      const d = st.data;
      if (key === 'basic') {
        if (!d.name) return '이름을 입력하세요.';
        if (!/^01\d{8,9}$/.test(d.phone)) return '휴대폰 번호를 숫자만 정확히 입력하세요.';
        if (!d.birth) return '생년월일을 입력하세요.';
      }
      if (key === 'guardian') {
        if (!d.gName || !/^01\d{8,9}$/.test(d.gPhone)) return '법정대리인 이름과 휴대폰 번호를 입력하세요.';
        if (!d.gAgree) return '법정대리인 동의가 필요해요.';
      }
      if (key === 'school') {
        if (!d.city) return '지역을 선택하세요.';
        if (!d.level) return '학교 구분을 선택하세요.';
        if (!d.schoolId) return '학교를 선택하세요.';
        if (!d.grade) return '학년을 선택하세요.';
      }
      if (key === 'account') {
        if (!d.code) return '가입 코드를 입력하세요.';
        if (!/^[a-z0-9]{3,20}$/.test(d.loginId)) return '아이디는 영문 소문자/숫자 3~20자로 입력하세요.';
        const pwErr = UI.checkPw(d.pw); if (pwErr) return pwErr;
        if (d.pw !== d.pw2) return '비밀번호 확인이 일치하지 않아요.';
        if (!d.agree) return '필수 약관에 동의해 주세요.';
      }
      return '';
    }
    render();
  }

  // ---------------------------------------------------------------- 홈
  function pageMain() {
    const me = requireLogin(); if (!me) return;
    const ms = M.monthStats(me.id);
    const recent = M.records(me.id).slice(0, 5);
    const wk = M.weekActivity(me.id);
    const now = new Date();
    const todayIdx = (now.getDay() + 6) % 7;
    shell('main', `
      <section class="hero">
        <span class="chip">✦ AI가 함께하는 똑똑한 학습 환경</span>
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

      <div class="card-h" style="margin:26px 0 12px"><h3>이번 달 학습 현황</h3><small style="color:var(--text-3)">${now.getFullYear()}년 ${now.getMonth() + 1}월</small></div>
      <div class="grid g-3">
        <div class="card kpi"><span class="ic ic-blue">📄</span><div><small>풀이한 문제 수</small><b>${ms.solved}<span>개</span></b></div></div>
        <div class="card kpi"><span class="ic ic-purple">?</span><div><small>유사문제 풀이 횟수</small><b>${ms.similar}<span>회</span></b></div></div>
        <div class="card kpi"><span class="ic ic-green">⏱</span><div><small>학습 시간</small><b>${minutesLabel(ms.minutes).replace(/(\d+)/g, '$1<span>').replace(/(시간|분)/g, '$1</span>')}</b></div></div>
      </div>

      <div class="grid g-main" style="margin-top:22px">
        <div class="grid" style="align-content:start">
          <div>
            <div class="card-h"><h3>과목별 학습방</h3><small style="color:var(--text-3)">초·중·고 누구나 이용 가능</small></div>
            <div class="grid g-3">
              <a class="subj" href="#/subject/math"><span class="sic s-math">x²</span><b>수학</b><small>수식, 도형, 계산<br>문제 풀이</small></a>
              <a class="subj" href="#/subject/english"><span class="sic s-english">A</span><b>영어</b><small>문법, 독해, 단어<br>학습 지원</small></a>
              <a class="subj" href="#/subject/science"><span class="sic s-science">⚗</span><b>과학</b><small>물리, 화학, 생명과학<br>개념 이해</small></a>
            </div>
          </div>
          <div class="cta"><div><b>AI 풀이를 바로 시작해 보세요</b><small>복잡한 문제도 AI가 단계별로 쉽고 빠르게 설명해드려요.</small></div><a class="btn btn-sm" href="#/study">AI 풀이 시작하기 →</a></div>
          <div class="card">
            <div class="card-h"><h3>✦ AI 추천 학습</h3><span class="badge blue">오늘 맞춤</span></div>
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
            <div class="streak">⚡ ${wk.streak}일 연속 학습 중! 오늘도 함께해요.</div>
          </div>
        </div>
      </div>`);
    $('[data-act="photo"]').onclick = () => openPhoto();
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
        <span class="chip">✦ AI 학습실</span>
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
    renderComposer($('#composer'), 'photo');
    bindRecords(app);
  }

  /** 사진/직접입력 작성기 (학습실 본문 & 모달에서 공용) */
  function renderComposer(root, mode, onDone) {
    root.innerHTML = `
      <div class="tabs2"><button type="button" data-m="photo" class="${mode === 'photo' ? 'on' : ''}">📷 사진으로 올리기</button><button type="button" data-m="input" class="${mode === 'input' ? 'on' : ''}">✎ 직접 입력하기</button></div>
      <div data-body></div>`;
    $$('[data-m]', root).forEach((b) => b.onclick = () => renderComposer(root, b.dataset.m, onDone));
    const body = $('[data-body]', root);
    if (mode === 'photo') {
      body.innerHTML = `
        <div class="drop" data-drop><div class="dic">📷</div><b>여기로 사진을 끌어다 놓거나</b><br><small>JPG, PNG · 최대 10MB</small></div>
        <input type="file" accept="image/png,image/jpeg" hidden data-file>
        <input type="file" accept="image/*" capture="environment" hidden data-cam>
        <div class="row-btns"><button class="btn btn-outline" type="button" data-pick>사진 선택</button><button class="btn btn-primary" type="button" data-shoot>카메라로 촬영</button></div>`;
      const drop = $('[data-drop]', body);
      const handle = async (file) => {
        if (!file) return;
        if (!/^image\/(png|jpe?g)$/.test(file.type)) return toast('JPG, PNG 파일만 올릴 수 있어요.', true);
        if (file.size > 10 * 1024 * 1024) return toast('10MB 이하 사진만 올릴 수 있어요.', true);
        const url = await UI.shrinkImage(await UI.readFileAsDataURL(file), 1568);
        openPhotoPreview(url, onDone);
      };
      $('[data-pick]', body).onclick = () => $('[data-file]', body).click();
      $('[data-shoot]', body).onclick = () => $('[data-cam]', body).click();
      $('[data-file]', body).onchange = (e) => handle(e.target.files[0]);
      $('[data-cam]', body).onchange = (e) => handle(e.target.files[0]);
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); handle(e.dataTransfer.files[0]); };
    } else {
      let subject = 'math';
      body.innerHTML = `
        <p class="hint" style="margin-bottom:8px">문제를 입력하다가 수식이 필요한 자리에서, 아래 수식칸에 입력 후 "삽입"을 눌러주세요.</p>
        <textarea class="textarea" data-q placeholder="예) 3x + 5 = 11 일 때 x의 값을 구하시오."></textarea>
        <div class="chips">${['math', 'english', 'science'].map((s) => `<button type="button" class="chip ${s === subject ? 'on' : ''}" data-s="${s}">${SUBJ[s]}</button>`).join('')}</div>
        <span class="label">수식 작성</span>
        <div class="mathbar" style="margin-top:6px"><input class="input" data-math placeholder="예) x^2 + 3x - 4"><button type="button" class="btn btn-primary btn-sm" data-ins>＋ 삽입</button></div>
        <div class="sym">${['x²', 'xⁿ', '√', 'a/b', 'π', 'θ', 'α', 'β', '±', '≤', '≥', '≠', '×', '÷', '∞', '∑', '∫', '°'].map((s) => `<button type="button" data-sym="${s}">${s}</button>`).join('')}</div>
        <button type="button" class="linkish" data-clear>수식칸 지우기</button>
        <button type="button" class="btn btn-grad btn-block" style="margin-top:14px" data-go>✦ AI 풀이 시작하기</button>`;
      const q = $('[data-q]', body), mi = $('[data-math]', body);
      $$('[data-s]', body).forEach((b) => b.onclick = () => { subject = b.dataset.s; $$('[data-s]', body).forEach((x) => x.classList.toggle('on', x === b)); });
      const SYM = { 'x²': '^2', 'xⁿ': '^', 'a/b': '/', '√': '√(' };
      $$('[data-sym]', body).forEach((b) => b.onclick = () => {
        const v = SYM[b.dataset.sym] || b.dataset.sym;
        const p = mi.selectionStart ?? mi.value.length;
        mi.value = mi.value.slice(0, p) + v + mi.value.slice(p); mi.focus(); mi.selectionStart = mi.selectionEnd = p + v.length;
      });
      $('[data-ins]', body).onclick = () => {
        if (!mi.value.trim()) return;
        const p = q.selectionStart ?? q.value.length;
        const ins = ' ' + mi.value.trim() + ' ';
        q.value = q.value.slice(0, p) + ins + q.value.slice(p); mi.value = ''; q.focus();
      };
      $('[data-clear]', body).onclick = () => { mi.value = ''; mi.focus(); };
      $('[data-go]', body).onclick = () => {
        const text = q.value.trim();
        if (text.length < 2) return toast('문제를 입력해 주세요.', true);
        if (onDone) onDone();
        startSolve({ text, subject });
      };
    }
  }

  // ---------------------------------------------------------------- 사진/입력 모달
  function openPhoto() {
    const m = modal(`<div class="modal-h"><h3>사진으로 문제 올리기</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b"><p class="hint" style="margin-bottom:12px">문제 사진을 찍거나 업로드하면 AI가 내용을 분석해 풀이를 제공해요.</p><div data-c></div></div>`);
    renderComposer($('[data-c]', m.el), 'photo', m.close);
  }
  function openInput() {
    const m = modal(`<div class="modal-h"><h3>직접 입력하기</h3><button class="btn-icon" data-close>✕</button></div><div class="modal-b"><div data-c></div></div>`, { size: 'lg' });
    renderComposer($('[data-c]', m.el), 'input', m.close);
  }
  function openPhotoPreview(url, onDone) {
    const m = modal(`<div class="modal-h"><h3>이 사진이 맞나요?</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b"><p class="hint" style="margin-bottom:12px">이 사진으로 AI 풀이를 시작할게요. 다른 사진이라면 다시 올려주세요.</p>
        <img class="preview-img" src="${url}" alt="업로드한 문제 사진">
        <div class="field" style="margin-top:14px"><label>문제 텍스트 (선택)</label><input class="input" data-t placeholder="예) 3번 문제만 풀어 주세요"></div>
      </div>
      <div class="modal-f"><button class="btn btn-outline" data-close>다시 올리기</button><button class="btn btn-primary" data-go>이 사진으로 풀이하기</button></div>`);
    $('[data-go]', m.el).onclick = () => { const text = $('[data-t]', m.el).value.trim(); m.close(); if (onDone) onDone(); startSolve({ image: url, text, subject: 'auto' }); };
  }

  // ---------------------------------------------------------------- 풀이 모달
  async function startSolve(payload) {
    const me = M.me();
    const m = modal(`<div class="modal-h"><span class="avatar" style="border-radius:9px">✦</span><h3>AI 단계별 풀이</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b"><div class="loading"><div class="spinner"></div><p>AI가 문제를 분석하고 있어요...</p></div></div>`, { size: 'lg', locked: true });
    try {
      const r = await M.solve(me.id, payload);
      m.close();
      openSolution(r);
      refresh();
    } catch (e) {
      $('.modal-b', m.el).innerHTML = `<div class="empty">풀이 요청에 실패했습니다.<br><small>${esc(e.message)}</small></div>`;
      $('.modal-h', m.el).insertAdjacentHTML('beforeend', '');
      const c = document.createElement('div'); c.className = 'modal-f'; c.innerHTML = '<button class="btn btn-primary">닫기</button>'; m.el.appendChild(c); c.firstChild.onclick = m.close;
    }
  }

  function openSolution(r, view) {
    const me = M.me();
    const m = modal(`<div class="modal-h"><span class="avatar" style="border-radius:9px">✦</span><h3>AI 단계별 풀이</h3><button class="btn-icon" data-close>✕</button></div><div class="modal-b" data-b></div>`, { size: 'lg', onClose: refresh });
    const b = $('[data-b]', m.el);
    const qbox = () => `<div class="q-box"><span class="label">질문 · ${SUBJ[r.subject]}</span>${r.image ? `<img src="${r.image}" alt="업로드한 문제 사진">` : ''}<p>${MathText.html(r.question)}</p></div>`;

    function solution() {
      b.innerHTML = `${qbox()}
        <div class="steps">${r.steps.map((s, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(s)}</p></div>`).join('')}</div>
        <div class="answer"><small>정답</small><b>${MathText.html(r.answer)}</b></div>
        <div class="sol-actions">
          <button class="btn btn-outline" data-a="note">📒 오답노트에 저장</button>
          <button class="btn btn-outline" data-a="chat">💬 이 문제로 대화하기</button>
          <button class="btn btn-outline" data-a="more">＋ 추가로 질문하기</button>
          <button class="btn btn-primary" data-a="sim">✦ 유사문제로 연습하기</button>
        </div>
        ${r.similar.length ? `<button class="linkish" style="margin-top:10px" data-a="simlog">유사문제 연습 기록 (${r.similar.length})</button>` : ''}`;
      $('[data-a="note"]', b).onclick = () => openSaveNote(r);
      $('[data-a="chat"]', b).onclick = chat;
      $('[data-a="more"]', b).onclick = () => openFollowUp(m);
      $('[data-a="sim"]', b).onclick = similar;
      if ($('[data-a="simlog"]', b)) $('[data-a="simlog"]', b).onclick = simLog;
    }

    async function chat() {
      b.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      let hist;
      try { hist = await M.chatHistory(r.id); } catch (e) { toast(e.message, true); return solution(); }
      b.innerHTML = `${qbox()}
        <div class="chat" data-chat>${hist.length ? hist.map(bubble).join('') : '<div class="bubble ai">이 문제에 대해 물어보세요. 예) "2단계가 이해가 안 돼요"</div>'}</div>
        <div class="chat-in"><textarea class="textarea" data-in placeholder="궁금한 점을 입력해 주세요"></textarea><button class="btn btn-primary" data-send>전송</button></div>
        <button class="linkish" data-back>← 풀이로 돌아가기</button>`;
      const box = $('[data-chat]', b), inp = $('[data-in]', b);
      box.scrollTop = box.scrollHeight;
      $('[data-back]', b).onclick = solution;
      let sending = false;
      const send = async () => {
        const t = inp.value.trim(); if (!t || sending) return;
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
        <div class="field"><label>내 답</label><div class="mathbar"><input class="input" data-ans placeholder="답을 입력하세요" value="${esc(s.userAnswer || '')}"><button class="btn btn-primary" data-chk>채점하기</button></div></div>
        <div data-res></div>
        <div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-outline" data-back>← 풀이로 돌아가기</button><button class="btn btn-soft" data-again>다른 유사문제</button></div>`;
      $('[data-back]', b).onclick = solution;
      $('[data-again]', b).onclick = similar;
      const showRes = (x) => {
        $('[data-res]', b).innerHTML = `<div class="answer" style="background:${x.correct ? '#ecfdf5' : '#fef2f2'};border-color:${x.correct ? '#a7f3d0' : '#fecaca'}">
          <small style="color:${x.correct ? '#16a34a' : '#dc2626'}">${x.correct ? '정답이에요! 🎉' : '아쉬워요, 다시 확인해 볼까요?'}</small>
          <b>정답: ${MathText.html(x.answer)}</b></div>
          <div class="steps" style="margin-top:10px">${(x.steps || []).map((t, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(t)}</p></div>`).join('')}</div>`;
      };
      const lock = () => { $('[data-chk]', b).disabled = true; $('[data-ans]', b).readOnly = true; };
      if (s.correct != null) { showRes(s); lock(); }
      $('[data-chk]', b).onclick = async (e) => {
        const v = $('[data-ans]', b).value.trim(); if (!v) return toast('답을 입력해 주세요.', true);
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
      $('[data-back]', b).onclick = solution;
    }

    if (view === 'chat') chat(); else solution();
  }

  function openFollowUp(parent) {
    const m = modal(`<div class="modal-h"><h3>어떻게 질문할까요?</h3><button class="btn-icon" data-close>✕</button></div>
      <div class="modal-b"><p class="hint" style="margin-bottom:14px">새로운 문제를 사진으로 올리거나 직접 입력할 수 있어요.</p>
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
      <div class="modal-b" data-b><div class="loading"><div class="spinner"></div><p>학년에 맞는 문제를 고르고 있어요...</p></div></div>`, { size: 'lg' });
    const b = $('[data-b]', m.el);
    try {
      const list = await M.recommend(subject);
      b.innerHTML = list.map((p, i) => `
        <div class="sim-card" data-i="${i}"><p style="font-weight:600;white-space:pre-wrap">${i + 1}. ${MathText.html(p.question)}</p>
          <div class="mathbar" style="margin-top:10px"><input class="input" placeholder="숫자로 입력하세요 (객관식은 보기 번호)"><button class="btn btn-primary btn-sm">채점</button></div>
          <div class="res"></div></div>`).join('') + '<p class="hint">채점 결과는 이 창에서만 확인돼요. 다시 만들면 새 문제가 나와요.</p>';
      $$('[data-i]', b).forEach((card) => {
        const p = list[card.dataset.i];
        const inp = $('input', card), res = $('.res', card);
        const chk = () => {
          if (!inp.value.trim()) return;
          const ok = Store.util.isSameAnswer(inp.value, p.answer);
          res.className = 'res ' + (ok ? 'ok' : 'no');
          res.innerHTML = ok ? '정답이에요! 🎉' : `오답이에요. 정답: ${MathText.html(p.answer)}`;
        };
        $('button', card).onclick = chk;
        inp.onkeydown = (e) => { if (e.key === 'Enter') chk(); };
      });
    } catch (e) { b.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }

  // ---------------------------------------------------------------- 과목별 학습방
  function pageSubject(p) {
    const me = requireLogin(); if (!me) return;
    const code = p.code;
    if (!['all', 'math', 'english', 'science'].includes(code)) return go('subject/all');
    let shown = 12;
    let unitFilter = null;
    const allRecs = M.records(me.id, code);

    if (code === 'all') {
      shell('subject', `
        <div class="page-h"><div class="grow"><h1>전체 학습 기록</h1><p>지금까지 AI로 학습한 모든 과목의 기록을 최신순으로 모아볼 수 있어요.</p></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
        <div class="card" style="display:flex;align-items:center;gap:10px;padding:14px 18px;margin-bottom:16px"><small style="color:var(--text-2)">개별 학습방으로 이동</small>
          <a class="chip" href="#/subject/math">수학 학습방</a><a class="chip" href="#/subject/english">영어 학습방</a><a class="chip" href="#/subject/science">과학 학습방</a></div>
        <div class="rgrid" data-grid></div><div style="text-align:center;margin-top:18px" data-morebox></div>`);
    } else {
      const units = M.unitsFor(me, code);
      shell('subject', `
        <div class="page-h"><div class="grow"><h1>${SUBJ[code]} 학습방</h1><p>지금까지 AI로 학습한 ${SUBJ[code]} 기록을 단원별로 모아볼 수 있어요.</p></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
        <div class="grid g-units">
          <div class="card" style="padding:12px"><div class="side-units" data-units>
            <button class="on" data-u="">전체 보기</button>
            ${units.length ? units.map((u) => `<button data-u="${u.id}">${esc(u.name)}<small>${u.grade}학년 ${u.semester ? u.semester + '학기' : ''}</small></button>`).join('') : '<p class="hint" style="padding:10px">학년 정보에 맞는 단원 데이터가 아직 없어요.</p>'}
          </div></div>
          <div><p class="label" style="margin-bottom:10px" data-ulabel>전체 보기</p><div class="rgrid r-3" data-grid></div><div style="text-align:center;margin-top:18px" data-morebox></div></div>
        </div>`);
      $$('[data-u]').forEach((b) => b.onclick = () => {
        $$('[data-u]').forEach((x) => x.classList.toggle('on', x === b));
        unitFilter = b.dataset.u ? Store.load().units.find((u) => u.id === Number(b.dataset.u)) : null;
        $('[data-ulabel]').textContent = unitFilter ? unitFilter.name : '전체 보기';
        shown = 12; draw();
      });
    }
    function filtered() {
      if (!unitFilter) return allRecs;
      const keys = unitFilter.concepts.split(',').map((s) => s.trim()).filter((s) => s.length >= 2).concat(unitFilter.name.replace(/^\d+\.\s*/, ''));
      return allRecs.filter((r) => keys.some((k) => r.question.includes(k.slice(0, Math.min(4, k.length)))));
    }
    function draw() {
      const list = filtered();
      const grid = $('[data-grid]');
      grid.innerHTML = list.slice(0, shown).map((r) => `
        <div class="rcard" data-rec="${r.id}" role="button" tabindex="0">
          <button class="star ${r.star ? 'on' : ''}" data-star="${r.id}" aria-label="즐겨찾기">★</button>
          ${r.image ? `<div class="thumb" style="background-image:url('${r.image}')"></div>` : ''}
          <div class="meta"><span>${fmtDateTime(r.createdAt)}</span><span>${daysAgo(r.createdAt)}</span></div>
          <p>${esc(MathText.text(r.question))}</p><span class="badge gray" style="align-self:flex-start">${SUBJ[r.subject]}</span>
        </div>`).join('') || '<p class="empty" style="grid-column:1/-1">아직 이 학습방의 기록이 없어요. AI 학습실에서 문제를 풀어보세요!</p>';
      $('[data-morebox]').innerHTML = list.length > shown ? '<button class="btn btn-outline" data-more>더 보기</button>' : '';
      if ($('[data-more]')) $('[data-more]').onclick = () => { shown += 12; draw(); };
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
      <div class="page-h"><div class="grow"><h1>학습 리포트</h1><p>기간별 학습 현황과 과목별 비중을 한눈에 확인할 수 있어요.</p></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
      <div class="ftabs" data-per><button data-p="day">일간</button><button data-p="week">주간</button><button data-p="month" class="on">월간</button></div>
      <div class="grid g-3" data-kpi></div>
      <div class="grid g-2" style="margin-top:18px">
        <div class="card"><div class="card-h"><h3>과목별 학습 비중</h3></div><div data-donut></div><div data-legend></div></div>
        <div class="card"><div class="card-h"><h3>최근 7일 학습 시간</h3><small style="color:var(--text-3)">단위: 분</small></div><div data-bar style="height:280px"></div></div>
      </div>`);
    function draw() {
      const now = new Date(); const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
      const from = period === 'day' ? t0.getTime() : period === 'week' ? Store.util.startOfWeek() : Store.util.startOfMonth();
      const s = M.monthStats(me.id, from);
      $('[data-kpi]').innerHTML = `
        <div class="card kpi"><span class="ic ic-blue">📄</span><div><small>풀이한 문제 수</small><b>${s.solved}<span>개</span></b></div></div>
        <div class="card kpi"><span class="ic ic-purple">?</span><div><small>유사문제 풀이 횟수</small><b>${s.similar}<span>회</span></b></div></div>
        <div class="card kpi"><span class="ic ic-green">⏱</span><div><small>학습 시간</small><b>${minutesLabel(s.minutes)}</b></div></div>`;
      const cnt = {}; s.records.forEach((r) => { cnt[r.subject] = (cnt[r.subject] || 0) + 1; });
      const colors = { math: '#3b6cf6', english: '#f59e0b', science: '#10b981', etc: '#94a3b8' };
      const items = Object.keys(SUBJ).filter((k) => cnt[k]).map((k) => ({ label: SUBJ[k], value: cnt[k], color: colors[k] }));
      Charts.donut($('[data-donut]'), items, { empty: '이 기간의 학습 기록이 없어요.' });
      $('[data-legend]').innerHTML = items.length ? Charts.legend(items) : '';
      const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(t0.getTime() - (6 - i) * Store.DAY); return d; });
      const recs = M.records(me.id);
      Charts.bar($('[data-bar]'), days.map((d) => ({
        label: '일월화수목금토'[d.getDay()],
        value: recs.filter((r) => r.createdAt >= d.getTime() && r.createdAt < d.getTime() + Store.DAY).reduce((a, r) => a + (r.minutes || 0), 0),
      })), { height: 280, unit: '분' });
    }
    $$('[data-p]').forEach((b) => b.onclick = () => { period = b.dataset.p; $$('[data-p]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    draw();
  }

  // ---------------------------------------------------------------- 오답노트
  function pageWrongNote() {
    const me = requireLogin(); if (!me) return;
    let folder = '전체';
    shell('wrongnote', `
      <div class="page-h"><div class="grow"><h1>오답노트</h1><p>AI 풀이 중 저장한 문제를 폴더별로 모아 복습할 수 있어요.</p></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
      <div class="ftabs" data-tabs></div><div class="grid g-2" data-list></div>`);
    function draw() {
      const notes = M.wrongNotes(me.id);
      const fs = M.folders(me.id);
      $('[data-tabs]').innerHTML = `<button data-f="전체" class="${folder === '전체' ? 'on' : ''}">전체</button>` +
        fs.map((f) => `<button data-f="${esc(f)}" class="${folder === f ? 'on' : ''}">${esc(f)} (${notes.filter((n) => n.folder === f).length})</button>`).join('') +
        '<button data-newf>+ 폴더</button>';
      const list = notes.filter((n) => folder === '전체' || n.folder === folder);
      $('[data-list]').innerHTML = list.map((n) => `
        <div class="wcard">
          <div class="top">${subjIcon(n.record.subject)}<div class="t"><b>${SUBJ[n.record.subject]}</b><small>${esc(n.folder)} · ${daysAgo(n.createdAt)}</small></div>
            <select class="select" style="width:auto;padding:4px 8px;font-size:12px" data-mv="${n.id}" title="폴더 이동">${fs.map((f) => `<option ${f === n.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>
            <button class="btn-icon" data-del="${n.id}" aria-label="삭제">✕</button></div>
          <p data-open="${n.record.id}">${esc(MathText.text(n.record.question))}</p>
          <span class="ans">정답 · ${esc(MathText.text(n.record.answer))}</span>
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
      $$('[data-open]').forEach((p) => p.onclick = () => openSolution(M.record(p.dataset.open)));
    }
    draw();
  }

  // ---------------------------------------------------------------- 개인정보 변경
  function pageProfile() {
    const me = requireLogin(); if (!me) return;
    const sc = Store.school(me.schoolId);
    let level = sc.level;
    shell('', `
      <div class="page-h"><div class="grow"><h1>개인정보 변경</h1><p>가입 시 입력한 정보를 확인하고 수정할 수 있어요.</p></div><a class="btn btn-outline btn-sm" href="#/main">← 대시보드로</a></div>
      <form class="card" style="max-width:500px;margin:0 auto" id="f" novalidate>
        <h3 style="font-size:14px;margin-bottom:14px">기본 정보</h3>
        <div class="field"><label>아이디<span class="req">*</span></label><input class="input" value="${esc(me.loginId)}" readonly><span class="hint">아이디는 변경할 수 없어요.</span></div>
        <div class="field"><label>이름<span class="req">*</span></label><input class="input" name="name" value="${esc(me.name)}"></div>
        <div class="field"><label>휴대폰 번호<span class="req">*</span></label><input class="input" name="phone" value="${esc(me.phone)}" inputmode="numeric"></div>
        <div class="field"><label>생년월일<span class="req">*</span></label><input class="input" type="date" name="birth" value="${esc(me.birth)}"></div>
        <h3 style="font-size:14px;margin:22px 0 14px;padding-top:16px;border-top:1px solid var(--line-2)">학교 정보</h3>
        <div class="field"><label>학교 구분<span class="req">*</span></label><div class="seg">${Object.entries(Store.LEVELS).map(([k, v]) => `<button type="button" data-lv="${k}" class="${level === k ? 'on' : ''}">${v}</button>`).join('')}</div></div>
        <div class="field"><label>학교명<span class="req">*</span></label><select class="select" name="schoolId" data-sc></select><span class="hint">같은 지자체(${esc(Store.city(sc.cityCode).name)}) 학교로만 변경할 수 있어요.</span></div>
        <div class="field"><label>학년<span class="req">*</span></label><select class="select" name="grade" data-gr></select></div>
        <div class="err" id="e"></div>
        <button class="btn btn-grad btn-block" type="submit">변경사항 저장</button>
      </form>`);
    function fill() {
      const list = Store.load().schools.filter((s) => s.cityCode === sc.cityCode && s.level === level);
      $('[data-sc]').innerHTML = '<option value="">학교를 선택하세요</option>' + list.map((s) => `<option value="${s.id}" ${s.id === me.schoolId ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
      const mg = level === 'elementary' ? 6 : 3;
      $('[data-gr]').innerHTML = '<option value="">학년을 선택하세요</option>' + Array.from({ length: mg }, (_, i) => `<option value="${i + 1}" ${me.grade === i + 1 ? 'selected' : ''}>${i + 1}학년</option>`).join('');
    }
    $$('[data-lv]').forEach((b) => b.onclick = () => { level = b.dataset.lv; $$('[data-lv]').forEach((x) => x.classList.toggle('on', x === b)); fill(); });
    fill();
    $('#f').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target; const v = (n) => f.elements[n].value.trim();
      if (!v('name')) return ($('#e').textContent = '이름을 입력하세요.');
      if (!/^01\d{8,9}$/.test(v('phone'))) return ($('#e').textContent = '휴대폰 번호를 숫자만 정확히 입력하세요.');
      if (!v('birth')) return ($('#e').textContent = '생년월일을 입력하세요.');
      if (!v('schoolId')) return ($('#e').textContent = '학교를 선택하세요.');
      if (!v('grade')) return ($('#e').textContent = '학년을 선택하세요.');
      $('#e').textContent = '';
      busy($('button[type=submit]', f), async () => { await M.updateProfile(me.id, { name: v('name'), phone: v('phone'), birth: v('birth'), schoolId: v('schoolId'), grade: v('grade') });
      toast('저장했어요.'); pageProfile(); }, (msg) => { $('#e').textContent = msg; });
    };
  }


  // ---------------------------------------------------------------- 라우팅
  const run = UI.router({
    login: pageLogin,
    signup: pageSignup,
    main: pageMain,
    study: pageStudy,
    'subject/:code': pageSubject,
    report: pageReport,
    wrongnote: pageWrongNote,
    profile: pageProfile,
  }, () => go(M.me() ? 'main' : 'login'), () => Store.sync());
  /** 모달 닫힌 뒤 현재 페이지 갱신(새 기록 반영) — 입력 중인 폼이 있는 페이지는 제외 */
  function refresh() { if (!document.querySelector('.modal-back') && /#\/(main|study|subject|wrongnote|report)/.test(location.hash)) run(); }
  run();
})();
