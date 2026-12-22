/* =========================================================================
 * teacher.js — 담임선생님 화면 (로그인은 학생과 같은 index.html에서 한다)
 * 라우트: #/join(초대 코드로 등록) #/first(첫 비밀번호) #/class(우리 반)
 * ========================================================================= */
(function () {
  'use strict';
  const { $, $$, toast, modal, confirmBox, go, busy } = UI;
  const T = Store.Teacher;
  const { esc, daysAgo } = Store.util;
  const app = document.getElementById('app');
  const toLogin = () => location.replace('index.html#/login');
  const maxGrade = (level) => (level === 'elementary' ? 6 : 3);
  const gradeOptions = (level, cur) => Array.from({ length: maxGrade(level) }, (_, i) => `<option value="${i + 1}" ${cur === i + 1 ? 'selected' : ''}>${i + 1}학년</option>`).join('');

  // ---------------------------------------------------------------- 선생님 등록
  function pageJoin() {
    if (T.me()) return go('class');
    const card = (inner) => { app.innerHTML = `<div class="auth"><form class="auth-card" id="f" novalidate><div class="brand"><span class="logo">🤖</span>AI 학습 지원</div>${inner}<p class="foot" style="margin-top:16px"><a href="index.html#/login">로그인으로 돌아가기</a></p></form>${UI.COPYRIGHT}</div>`; };
    const err = (msg) => { $('#e').textContent = msg; };
    const stepCode = () => {
      card(`<h1>선생님 등록</h1><p class="sub">학교에서 받은 초대 코드를 입력하세요</p>
        <div class="field"><label for="code">초대 코드</label><input class="input" id="code" autocomplete="off" autocapitalize="characters" maxlength="14"></div>
        <div class="err" id="e"></div><button class="btn btn-grad btn-block" type="submit">다음</button>`);
      $('#f').onsubmit = (e) => {
        e.preventDefault(); err('');
        const code = $('#code').value.trim();
        if (!code) return err('초대 코드를 입력하세요.');
        busy($('#f button'), async () => stepForm(code, await T.checkCode(code)), err);
      };
    };
    const stepForm = (code, s) => {
      card(`<h1>${esc(s.school)}</h1><p class="sub">${esc(s.city)}</p>
        <div class="field"><label for="name">선생님 이름</label><input class="input" id="name" maxlength="30" autocomplete="name"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="field"><label for="grade">담임 학년</label><select class="select" id="grade"><option value="">선택</option>${gradeOptions(s.level)}</select></div>
          <div class="field"><label for="cls">반</label><input class="input" id="cls" maxlength="10" placeholder="예) 3"></div></div>
        <div class="field"><label for="id">아이디</label><input class="input" id="id" placeholder="영문 소문자/숫자 3~20자" autocomplete="username" autocapitalize="none"></div>
        <div class="field"><label for="pw">비밀번호</label><input class="input" id="pw" type="password" placeholder="영문과 숫자를 섞어 8자 이상" autocomplete="new-password"></div>
        <div class="field"><label for="pw2">비밀번호 한 번 더</label><input class="input" id="pw2" type="password" autocomplete="new-password"></div>
        ${UI.AGREE}
        <div class="err" id="e"></div><button class="btn btn-grad btn-block" type="submit">등록하고 시작하기</button>`);
      $('#f').onsubmit = (e) => {
        e.preventDefault(); err('');
        const v = (id) => $('#' + id).value.trim(), pw = $('#pw').value;
        const d = { code, name: v('name'), grade: Number(v('grade')), className: v('cls').replace(/반$/, '').trim(), loginId: v('id').toLowerCase(), pw };
        if (!d.name) return err('이름을 입력하세요.');
        if (!d.grade || !d.className) return err('학년과 반을 입력하세요.');
        if (!/^[a-z0-9]{3,20}$/.test(d.loginId)) return err('아이디는 영문 소문자/숫자 3~20자로 입력하세요.');
        const bad = UI.checkPw(pw) || (pw !== $('#pw2').value ? '두 비밀번호가 서로 달라요.' : '');
        if (bad) return err(bad);
        if (!$('#agree').checked) return err('이용약관과 개인정보처리방침에 동의해 주세요.');
        busy($('#f button'), async () => { await T.signup(d); go('class'); }, err);
      };
    };
    stepCode();
  }

  // ---------------------------------------------------------------- 우리 반
  function pageClass() {
    const me = T.me();
    if (!me) return toLogin();
    if (me.mustChange || !me.agreed) return go('first');
    const sc = Store.school(me.schoolId), list = T.students(), free = T.unassigned();
    app.innerHTML = `
      <header class="topbar"><div class="topbar-in" style="justify-content:space-between">
        <span class="tb-brand">${UI.brandLogo(Store.city(sc.cityCode))}<span><b>${esc(sc.name)}</b><small>AI 학습 지원</small></span></span>
        <div class="dd" id="me"><button class="me-btn" type="button">${esc(me.name)} 선생님 ▾</button>
          <div class="dd-menu right"><button type="button" data-act="edit">학년·반 변경</button><button type="button" data-act="pw">비밀번호 변경</button><button type="button" data-act="out">로그아웃</button></div></div>
      </div></header>
      <main class="page" style="max-width:760px">
        <div class="page-h"><div class="grow"><h1>${me.grade}학년 ${esc(me.className)}반</h1><p>학생 ${list.length}명</p></div>
          <button class="btn btn-primary" type="button" id="add">학생 추가</button></div>
        ${free.length ? `<button class="btn btn-outline btn-block" type="button" id="claim" style="margin-bottom:14px">담임이 없는 우리 학교 학생 ${free.length}명 데려오기</button>` : ''}
        ${list.length ? '<button class="btn btn-outline btn-block" type="button" id="slips" style="margin-bottom:14px">우리 반 아이디·비밀번호 보기</button>' : ''}
        ${list.length ? `<div class="card" style="padding:8px 16px;margin-bottom:14px"><div class="card-h" style="margin:8px 0"><h3>숙제</h3><button class="btn btn-soft btn-sm" type="button" id="hw">숙제 내기</button></div>
          ${T.homeworks().map((h) => { const n = list.filter((s) => doneCount(h, s.id) === h.problems.length).length; return `<button class="ritem" type="button" data-hw="${h.id}"><span class="rtxt"><b>${SUBJ[h.subject]} · ${esc(h.topic)}</b><small>${dueText(h.dueOn)} · ${h.problems.length}문제</small></span><span class="badge ${n === list.length ? 'green' : 'blue'}">${n}/${list.length}명 완료</span></button>`; }).join('') || '<p class="empty" style="padding:14px 0">아직 낸 숙제가 없어요.</p>'}</div>` : ''}
        <div class="card" style="padding:8px 16px">${list.length ? list.map((s) => `
          <button class="ritem" type="button" data-st="${s.id}"><span class="rtxt"><b>${esc(s.name)}</b><small>${esc(s.loginId)} · ${s.lastLogin ? daysAgo(s.lastLogin) + ' 접속' : '아직 접속 안 함'}</small></span>
            ${s.active ? '' : '<span class="badge red">정지</span>'}<span class="ago">이번 달 ${s.monthCount}회</span></button>`).join('')
          : '<div class="empty">학생 추가를 눌러 이름을 넣으면<br>아이디와 비밀번호가 만들어져요.</div>'}</div>
      </main>
      <footer class="footer" style="max-width:760px">${UI.COPYRIGHT}</footer>`;
    const dd = $('#me');
    $('button', dd).onclick = (e) => { e.stopPropagation(); dd.classList.toggle('open'); };
    $('[data-act="edit"]').onclick = openEdit;
    $('[data-act="pw"]').onclick = () => UI.passwordModal(T.changePassword);
    $('[data-act="out"]').onclick = async () => { await T.logout(); toLogin(); };
    $('#add').onclick = openAdd;
    if ($('#slips')) $('#slips').onclick = (e) => busy(e.currentTarget, async () => openSlips(await T.passwords()));
    if ($('#claim')) $('#claim').onclick = openClaim;
    if ($('#hw')) $('#hw').onclick = () => openMake();
    $$('[data-hw]').forEach((b) => b.onclick = () => openResult(T.homeworks().find((h) => h.id === b.dataset.hw)));
    $$('[data-st]').forEach((b) => b.onclick = () => openStudent(list.find((s) => s.id === b.dataset.st)));
  }
  document.addEventListener('click', () => { const d = $('#me'); if (d) d.classList.remove('open'); });

  const head = (t) => `<div class="modal-h"><h3>${t}</h3><button class="btn-icon" type="button" data-close aria-label="닫기">✕</button></div>`;

  // ---------------------------------------------------------------- 숙제
  const SUBJ = Store.SUBJECTS;
  const doneCount = (h, id) => h.answers.filter((a) => a.studentId === id).length;
  const dueText = (d) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일까지`;
  const steps = (p) => `<div class="steps" style="margin-top:8px">${p.steps.map((s, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(s)}</p></div>`).join('')}</div>`;
  const answerBox = (p) => `<details><summary>정답과 풀이</summary><p style="margin-top:8px"><b>정답 ${MathText.html(p.answer)}</b></p>${steps(p)}</details>`;

  function openMake(old) {
    const today = Store.util.fmtDate(new Date()), d = Object.assign({ subject: 'math', topic: '', count: 5, difficulty: 'normal', dueOn: Store.util.fmtDate(new Date(Date.now() + 2 * Store.DAY)) }, old);
    const opts = (list, v) => list.map(([k, l]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${l}</option>`).join('');
    const m = modal(`${head('숙제 내기')}<form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="field"><label for="hs">과목</label><select class="select" id="hs">${opts(['math', 'english', 'science'].map((k) => [k, SUBJ[k]]), d.subject)}</select></div>
        <div class="field"><label for="ht">숙제 내용</label><input class="input" id="ht" maxlength="60" autocomplete="off" placeholder="예) 분수의 덧셈" value="${esc(d.topic)}"></div>
        <div class="two"><div class="field"><label for="hc">문제 수</label><select class="select" id="hc">${opts([[3, '3문제'], [5, '5문제'], [10, '10문제']], d.count)}</select></div>
          <div class="field"><label for="hd">난이도</label><select class="select" id="hd">${opts([['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']], d.difficulty)}</select></div></div>
        <div class="field"><label for="hu">마감일</label><input class="input" type="date" id="hu" min="${today}" value="${d.dueOn}"></div>
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="submit">AI로 문제 만들기</button></div></form>`);
    const err = (msg) => { $('[data-e]', m.el).textContent = msg; }, btn = $('[type=submit]', m.el);
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault(); err('');
      const v = { subject: $('#hs', m.el).value, topic: $('#ht', m.el).value.trim(), count: Number($('#hc', m.el).value), difficulty: $('#hd', m.el).value, dueOn: $('#hu', m.el).value };
      if (!v.topic) return err('숙제 내용을 입력하세요.');
      if (!v.dueOn || v.dueOn < today) return err('마감일은 오늘이나 그 뒤로 정해 주세요.');
      btn.textContent = '만드는 중... 1분쯤 걸려요';
      busy(btn, async () => { const list = await T.makeHomework(v); m.close(); openPreview(v, list); }, (msg) => { btn.textContent = 'AI로 문제 만들기'; err(msg); });
    };
  }

  /** 만든 문제를 선생님이 확인하고, 마음에 안 드는 것은 빼고 낸다 */
  function openPreview(v, list) {
    const m = modal(`${head(`${SUBJ[v.subject]} · ${esc(v.topic)}`)}<div class="modal-b" data-l></div>
      <div class="modal-f"><button class="btn btn-outline" type="button" data-re>다시 만들기</button><button class="btn btn-primary" type="button" data-ok></button></div>`, { size: 'lg', locked: true });
    const draw = () => {
      $('[data-l]', m.el).innerHTML = list.map((p, i) => `<div class="sim-card"><div class="hw-q"><p>${i + 1}. ${MathText.html(p.question)}</p>${list.length > 1 ? `<button class="btn-icon" type="button" data-rm="${i}" aria-label="${i + 1}번 빼기">✕</button>` : ''}</div>${answerBox(p)}</div>`).join('');
      $('[data-ok]', m.el).textContent = `${list.length}문제 내기`;
      $$('[data-rm]', m.el).forEach((b) => b.onclick = () => { list.splice(Number(b.dataset.rm), 1); draw(); });
    };
    draw();
    $('[data-re]', m.el).onclick = () => { m.close(); openMake(v); };
    $('[data-ok]', m.el).onclick = (e) => busy(e.currentTarget, async () => { await T.giveHomework(Object.assign({}, v, { problems: list })); m.close(); toast('숙제를 냈어요.'); pageClass(); });
  }

  function openResult(h) {
    const list = T.students(), total = h.problems.length;
    const m = modal(`${head(`${SUBJ[h.subject]} · ${esc(h.topic)}`)}<div class="modal-b">
        <h4>학생별</h4>
        <div style="margin-bottom:18px">${list.map((s) => { const a = h.answers.filter((x) => x.studentId === s.id); const wrong = a.filter((x) => !x.correct).map((x) => x.no); return `
          <div class="ritem"><span class="rtxt"><b>${esc(s.name)}</b><small>${!a.length ? '아직 안 했어요' : (a.length < total ? `${a.length}/${total}문제 풀었어요` : '다 했어요') + (wrong.length ? ` · 틀린 문제 ${wrong.join(', ')}번` : '')}</small></span>
            ${a.length ? `<span class="badge ${a.length === total ? 'green' : 'amber'}">${a.length - wrong.length}/${total} 맞음</span>` : '<span class="badge gray">미제출</span>'}</div>`; }).join('')}</div>
        <h4>문제별</h4>
        ${h.problems.map((p, i) => { const a = h.answers.filter((x) => x.no === i + 1 && list.some((s) => s.id === x.studentId)); const w = a.filter((x) => !x.correct); return `<div class="sim-card"><p style="font-weight:600;white-space:pre-wrap">${i + 1}. ${MathText.html(p.question)}</p>
          <div class="res ${w.length ? 'no' : a.length ? 'ok' : ''}">${a.length ? `${a.length}명 중 ${a.length - w.length}명 맞음` : '아직 푼 학생이 없어요'}</div>
          ${w.length ? `<p style="font-size:13px;margin-top:4px">틀린 답: ${w.map((x) => `${esc(list.find((s) => s.id === x.studentId).name)} (${esc(x.answer)})`).join(', ')}</p>` : ''}${answerBox(p)}</div>`; }).join('')}</div>
      <div class="modal-f"><button class="btn btn-danger" type="button" data-del>숙제 지우기</button><button class="btn btn-outline" type="button" data-close>닫기</button></div>`, { size: 'lg' });
    $('[data-del]', m.el).onclick = async (e) => {
      const b = e.currentTarget;
      if (!await confirmBox('숙제 지우기', '학생들이 낸 답도 함께 지워지고 되돌릴 수 없어요.', '지우기', true)) return;
      busy(b, async () => { await T.deleteHomework(h.id); m.close(); toast('숙제를 지웠어요.'); pageClass(); });
    };
  }

  function openAdd() {
    const m = modal(`${head('학생 추가')}<form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="field"><label for="names">학생 이름 (한 줄에 한 명)</label><textarea class="textarea" id="names" rows="8" placeholder="김하늘&#10;이바다&#10;박나무"></textarea></div>
        <label style="display:flex;gap:8px;align-items:center;font-size:13.5px"><input type="checkbox" id="consent"> 보호자 동의서를 받았어요</label>
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="submit">아이디 만들기</button></div></form>`);
    const btn = $('[type=submit]', m.el), box = $('#names', m.el), err = (msg) => { $('[data-e]', m.el).textContent = msg; };
    const names = () => box.value.split(/[\n,\t]+/).map((s) => s.replace(/^\s*\d+[.)]?\s*/, '').trim()).filter(Boolean); // 명단의 앞 번호는 뺀다
    box.oninput = () => { const n = names().length; btn.textContent = n ? `${n}명 아이디 만들기` : '아이디 만들기'; };
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault(); err('');
      const list = names();
      if (!list.length) return err('학생 이름을 입력하세요.');
      if (list.length > 50) return err('한 번에 50명까지 추가할 수 있어요.');
      if (!$('#consent', m.el).checked) return err('보호자 동의서를 받은 뒤에 추가할 수 있어요.');
      const label = btn.textContent;
      btn.textContent = '만드는 중...';
      busy(btn, async () => {
        const r = await T.addStudents(list, true);
        m.close(); pageClass(); openSlips(r.created, r.failed, r.reason);
      }, (msg) => { btn.textContent = label; err(msg); });
    };
  }

  /** 아이디 쪽지. pw 가 없으면 보관된 비밀번호가 없는 학생이다 */
  function openSlips(list, failed, reason) {
    const site = location.origin + location.pathname.replace(/teacher\.html$/, '');
    const slips = list.map((s) => `<div class="slip"><b>${esc(s.name)}</b><span>아이디 <strong>${esc(s.loginId)}</strong></span><span>비밀번호 ${s.pw ? `<strong>${esc(s.pw)}</strong>` : '없음'}</span><small>${esc(site)}</small></div>`).join('');
    const none = list.filter((s) => !s.pw);
    const m = modal(`<div class="modal-h"><h3>${list.length > 1 ? `${list.length}명의 아이디와 비밀번호` : '아이디와 비밀번호'}</h3><button class="btn-icon" type="button" data-close aria-label="닫기">✕</button></div>
      <div class="modal-b">${failed && failed.length ? `<p class="err" style="margin-bottom:12px">만들지 못한 학생: ${esc(failed.join(', '))}${reason ? `<br>${esc(reason)}` : ''}</p>` : ''}
        ${none.length ? `<button class="btn btn-primary btn-block" type="button" data-make style="margin-bottom:12px">비밀번호 없는 학생 ${none.length}명 비밀번호 만들기</button>` : ''}
        <div class="slips">${slips}</div></div>
      <div class="modal-f"><button class="btn btn-outline" type="button" data-close>닫기</button><button class="btn btn-outline" type="button" data-copy>복사</button><button class="btn btn-primary" type="button" data-print>인쇄</button></div>`,
    { size: 'lg' });
    if (none.length) $('[data-make]', m.el).onclick = async (e) => {
      const b = e.currentTarget, used = none.filter((s) => (T.students().find((x) => x.id === s.id) || {}).lastLogin);
      if (used.length && !await confirmBox('비밀번호 만들기', `${esc(used.map((s) => s.name).join(', '))} 학생이 지금 쓰는 비밀번호는 쓸 수 없게 돼요.`, '만들기')) return;
      busy(b, async () => {
        b.textContent = '만드는 중...';
        const bad = [];
        for (const s of none) { try { s.pw = (await T.resetPassword(s.id)).pw; } catch (x) { bad.push(s.name); } }
        m.close(); openSlips(list, bad, bad.length ? '잠시 후 다시 시도해 주세요.' : '');
      });
    };
    $('[data-copy]', m.el).onclick = async () => {
      const text = `${site}\n` + list.map((s) => `${s.name}\t${s.loginId}\t${s.pw || '-'}`).join('\n');
      if (await UI.copyText(text)) toast('복사했어요.');
    };
    $('[data-print]', m.el).onclick = () => {
      const p = document.createElement('div');
      p.id = 'print'; p.className = 'slips'; p.innerHTML = slips;
      document.body.appendChild(p);
      window.addEventListener('afterprint', () => p.remove(), { once: true });
      window.print();
    };
  }

  function openStudent(s) {
    const m = modal(`${head(esc(s.name))}<div class="modal-b" style="display:grid;gap:10px">
      <p style="color:var(--text-2)">아이디 <b>${esc(s.loginId)}</b> · 이번 달 ${s.monthCount}회 사용</p>
      <button class="btn btn-primary" type="button" data-see>비밀번호 보기</button>
      <button class="btn btn-outline" type="button" data-pw>비밀번호 새로 만들기</button>
      <button class="btn btn-outline" type="button" data-on>${s.active ? '사용 정지' : '다시 사용하게 하기'}</button>
      <button class="btn btn-danger" type="button" data-out>우리 반에서 내보내기</button></div>`);
    $('[data-see]', m.el).onclick = (e) => busy(e.currentTarget, async () => { const r = (await T.passwords()).filter((x) => x.id === s.id); m.close(); openSlips(r); });
    $('[data-pw]', m.el).onclick = async (e) => {
      const b = e.currentTarget;
      if (!await confirmBox('비밀번호 새로 만들기', `${esc(s.name)} 학생의 지금 비밀번호는 쓸 수 없게 돼요.`, '새로 만들기')) return;
      busy(b, async () => { const r = await T.resetPassword(s.id); m.close(); openSlips([r]); });
    };
    $('[data-on]', m.el).onclick = (e) => busy(e.currentTarget, async () => { await T.setActive(s.id, !s.active); m.close(); toast(s.active ? '다시 사용할 수 있어요.' : '사용을 정지했어요.'); pageClass(); });
    $('[data-out]', m.el).onclick = async (e) => {
      const b = e.currentTarget;
      if (!await confirmBox('우리 반에서 내보내기', `${esc(s.name)} 학생의 아이디와 기록은 그대로 남고, 새 담임선생님이 데려갈 수 있어요.`, '내보내기')) return;
      busy(b, async () => { await T.release([s.id]); m.close(); toast('내보냈어요.'); pageClass(); });
    };
  }

  function openClaim() {
    const m = modal(`${head('우리 반으로 데려오기')}<div class="modal-b">${T.unassigned().map((s) => `
        <label class="ritem"><input type="checkbox" value="${s.id}"><span class="rtxt"><b>${esc(s.name)}</b><small>${esc(s.loginId)}${s.grade ? ` · ${s.grade}학년` : ''}</small></span></label>`).join('')}</div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="button" data-ok>데려오기</button></div>`);
    $('[data-ok]', m.el).onclick = (e) => {
      const ids = $$('input:checked', m.el).map((i) => i.value);
      if (!ids.length) return toast('학생을 선택하세요.', true);
      busy(e.currentTarget, async () => { const n = await T.claim(ids); m.close(); toast(`${n}명을 데려왔어요.`); pageClass(); });
    };
  }

  function openEdit() {
    const me = T.me(), list = T.students();
    const m = modal(`${head('학년·반 변경')}<form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="field"><label for="g">학년</label><select class="select" id="g">${gradeOptions(Store.school(me.schoolId).level, me.grade)}</select></div>
        <div class="field"><label for="c">반</label><input class="input" id="c" maxlength="10" value="${esc(me.className)}"></div>
        ${list.length ? `<button class="btn btn-danger btn-block" type="button" data-all>지금 학생 ${list.length}명 모두 내보내기</button>` : ''}
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="submit">저장</button></div></form>`);
    const err = (msg) => { $('[data-e]', m.el).textContent = msg; };
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault();
      const c = $('#c', m.el).value.replace(/반\s*$/, '').trim();
      if (!c) return err('반을 입력하세요.');
      busy($('[type=submit]', m.el), async () => { await T.updateClass(Number($('#g', m.el).value), c); m.close(); toast('저장했어요.'); pageClass(); }, err);
    };
    if (list.length) $('[data-all]', m.el).onclick = async (e) => {
      const b = e.currentTarget;
      if (!await confirmBox('모두 내보내기', '학생들의 아이디와 기록은 그대로 남고, 새 담임선생님이 데려갈 수 있어요.', '모두 내보내기', true)) return;
      busy(b, async () => { await T.release(list.map((s) => s.id)); m.close(); toast('모두 내보냈어요.'); pageClass(); }, err);
    };
  }

  // ---------------------------------------------------------------- 라우팅
  UI.router({
    join: pageJoin,
    first: () => { const me = T.me(); if (!me) return toLogin(); if (!me.mustChange && me.agreed) return go('class'); UI.firstLogin(esc(me.name) + ' 선생', me, T, () => go('class'), async () => { await T.logout(); toLogin(); }); },
    class: pageClass,
  }, () => (T.me() ? go('class') : toLogin()), () => Store.sync())();
})();
