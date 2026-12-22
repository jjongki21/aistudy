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
    const sc = Store.school(me.schoolId), list = T.students(), free = T.unassigned(), hws = T.homeworks(), dr = draft().get(), tests = T.tests(), td = draft('test').get();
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
          ${dr ? `<button class="ritem" type="button" id="draft"><span class="rtxt"><b>${SUBJ[dr.v.subject]} · ${esc(dr.v.topic)}</b><small>아직 학생에게 보내지 않았어요</small></span><span class="badge amber">확인 중</span></button>` : ''}
          ${hws.map((h, i) => `<button class="ritem" type="button" data-hw="${h.id}" ${i > 2 ? 'hidden' : ''}><span class="rtxt"><b>${SUBJ[h.subject]} · ${esc(h.topic)}</b><small>${dueText(h.dueOn)} · ${h.total}문제</small></span><span class="badge ${h.done >= list.length ? 'green' : 'blue'}">${h.done}/${list.length}명 완료</span></button>`).join('') || (dr ? '' : '<p class="empty" style="padding:14px 0">아직 낸 숙제가 없어요.</p>')}
          ${hws.length > 3 ? `<button class="btn btn-soft btn-sm btn-block" type="button" id="more" style="margin:8px 0">지난 숙제 ${hws.length - 3}개 더 보기</button>` : ''}</div>
        <div class="card" style="padding:8px 16px;margin-bottom:14px"><div class="card-h" style="margin:8px 0"><h3>진단 평가</h3><button class="btn btn-soft btn-sm" type="button" id="test">평가 만들기</button></div>
          ${td ? `<button class="ritem" type="button" id="tdraft"><span class="rtxt"><b>${SUBJ[td.v.subject]} · ${esc(td.v.topic)}</b><small>${STAGE[td.v.kind]} 평가 · 아직 학생에게 보내지 않았어요</small></span><span class="badge amber">확인 중</span></button>` : ''}
          ${tests.map((h) => { const c = h.post || h; return `<button class="ritem" type="button" data-test="${h.id}"><span class="rtxt"><b>${SUBJ[h.subject]} · ${esc(h.topic)}</b><small>${STAGE[c.kind]} 평가 · ${dueText(c.dueOn)}</small></span><span class="badge ${c.done >= list.length ? 'green' : 'blue'}">${c.done}/${list.length}명 완료</span></button>`; }).join('') || (td ? '' : '<p class="empty" style="padding:14px 0">학기 초와 학기 말에 한 번씩 보면<br>얼마나 늘었는지 알 수 있어요.</p>')}</div>` : ''}
        <div class="card" style="padding:12px">${list.length ? `<div class="tiles">${list.map((s) => `
          <button class="tile" type="button" data-st="${s.id}"><b>${esc(s.name)}${s.active ? '' : ' <span class="badge red">정지</span>'}</b><small>${esc(s.loginId)} · ${s.lastLogin ? `${s.monthCount}회` : '미접속'}</small></button>`).join('')}</div>`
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
    if ($('#hw')) $('#hw').onclick = () => (dr ? openPreview(dr) : openMake());
    if ($('#draft')) $('#draft').onclick = () => openPreview(dr);
    if ($('#test')) $('#test').onclick = () => (td ? openPreview(td) : openMakeTest());
    if ($('#tdraft')) $('#tdraft').onclick = () => openPreview(td);
    $$('[data-test]').forEach((b) => b.onclick = () => busy(b, async () => {
      const h = tests.find((x) => x.id === b.dataset.test), [pre, post] = await Promise.all([T.homework(h.id), h.post && T.homework(h.post.id)]);
      openTest(pre, post);
    }));
    if ($('#more')) $('#more').onclick = (e) => { e.currentTarget.remove(); $$('[data-hw]').forEach((b) => { b.hidden = false; }); };
    $$('[data-hw]').forEach((b) => b.onclick = () => busy(b, async () => openResult(await T.homework(b.dataset.hw))));
    $$('[data-st]').forEach((b) => b.onclick = () => openStudent(list.find((s) => s.id === b.dataset.st)));
  }
  document.addEventListener('click', () => { const d = $('#me'); if (d) d.classList.remove('open'); });

  const head = (t) => `<div class="modal-h"><h3>${t}</h3><button class="btn-icon" type="button" data-close aria-label="닫기">✕</button></div>`;

  // ---------------------------------------------------------------- 숙제
  const SUBJ = Store.SUBJECTS;
  // 만든 문제는 보내기 전까지 이 브라우저에 둔다. 창을 닫아도 이어서 확인할 수 있다
  const draft = (type) => ({
    key: () => `aistudy_${type || 'hw'}_draft_${T.me().id}`,
    get() { try { return JSON.parse(localStorage.getItem(this.key())); } catch (e) { return null; } },
    set(d) { try { localStorage.setItem(this.key(), JSON.stringify(d)); } catch (e) { /* 저장 공간이 없으면 이어 하기만 안 된다 */ } },
    clear() { localStorage.removeItem(this.key()); },
  });
  const STAGE = { pre: '학기 초', post: '학기 말' };
  const dueText = (d) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일까지`;
  const steps = (p) => `<div class="steps" style="margin-top:8px">${p.steps.map((s, i) => `<div class="step"><span class="no">${i + 1}</span><p>${MathText.html(s)}</p></div>`).join('')}</div>`;
  const answerBox = (p) => `<details><summary>정답과 풀이</summary><p style="margin-top:8px"><b>정답 ${MathText.html(p.answer)}</b></p>${steps(p)}</details>`;

  function openMake(old) {
    const d = Object.assign({ subject: 'math', topic: '', count: 5, difficulty: 'normal' }, old);
    const opts = (list, v) => list.map(([k, l]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${l}</option>`).join('');
    const m = modal(`${head('숙제 내기')}<form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="field"><label for="hs">과목</label><select class="select" id="hs">${opts(['math', 'english', 'science'].map((k) => [k, SUBJ[k]]), d.subject)}</select></div>
        <div class="field"><label for="ht">숙제 내용</label><input class="input" id="ht" maxlength="60" autocomplete="off" placeholder="예) 분수의 덧셈" value="${esc(d.topic)}"></div>
        <div class="two"><div class="field"><label for="hc">문제 수</label><select class="select" id="hc">${opts([[3, '3문제'], [5, '5문제'], [10, '10문제']], d.count)}</select></div>
          <div class="field"><label for="hd">난이도</label><select class="select" id="hd">${opts([['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']], d.difficulty)}</select></div></div>
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="submit">AI로 문제 만들기</button></div></form>`);
    const err = (msg) => { $('[data-e]', m.el).textContent = msg; }, btn = $('[type=submit]', m.el);
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault(); err('');
      const v = { subject: $('#hs', m.el).value, topic: $('#ht', m.el).value.trim(), count: Number($('#hc', m.el).value), difficulty: $('#hd', m.el).value };
      if (!v.topic) return err('숙제 내용을 입력하세요.');
      btn.textContent = '만드는 중...';
      busy(btn, async () => {
        const dr = { v, dueOn: Store.util.fmtDate(new Date(Date.now() + 2 * Store.DAY)), list: await T.makeHomework(v) };
        draft().set(dr); m.close(); openPreview(dr);
      }, (msg) => { btn.textContent = 'AI로 문제 만들기'; err(msg); });
    };
  }

  /** 선생님이 문제를 하나씩 확인하고(p.ok), 최종 확인을 눌러야 학생에게 보낸다 */
  function openPreview(dr) {
    const { v, list } = dr, test = STAGE[v.kind], store = draft(test && 'test'), today = Store.util.fmtDate(new Date());
    if (dr.dueOn < today) dr.dueOn = today;
    const m = modal(`${head(`${test ? `${test} 평가 · ` : ''}${SUBJ[v.subject]} · ${esc(v.topic)}`)}<div class="modal-b">
        <div class="field"><label for="hu">마감일</label><input class="input" type="date" id="hu" min="${today}" value="${dr.dueOn}"></div><div data-l></div></div>
      <div class="modal-f"><button class="btn btn-outline" type="button" data-re>모두 버리기</button><button class="btn btn-primary" type="button" data-ok></button></div>`, { size: 'lg', locked: true, keeps: true, onClose: pageClass });
    const box = $('[data-l]', m.el), okBtn = $('[data-ok]', m.el), due = $('#hu', m.el);
    const save = () => { if (m.el.isConnected || store.get()) store.set(dr); };
    const foot = () => { const n = list.filter((p) => p.ok).length; okBtn.disabled = n < list.length; okBtn.textContent = n < list.length ? `확인 ${n}/${list.length}` : '최종 확인'; };
    due.onchange = () => { dr.dueOn = due.value; save(); };
    const number = () => $$('[data-n]', box).forEach((e, i) => { e.textContent = `${i + 1}. `; });
    const card = (p) => {
      const el = document.createElement('div');
      el.className = 'sim-card';
      const draw = () => {
        el.innerHTML = `${p.area ? `<small class="hint">${esc(p.area)}</small>` : ''}<div class="hw-q"><p><span data-n></span>${MathText.html(p.question)}</p>${list.length > 1 ? '<button class="btn-icon" type="button" data-rm aria-label="이 문제 빼기">✕</button>' : ''}</div>
          ${p.ok ? '<button class="btn btn-soft btn-sm" type="button" data-un style="margin-top:8px">✓ 확인함 · 다시 보기</button>' : `<p style="margin-top:8px"><b>정답 ${MathText.html(p.answer)}</b></p>${steps(p)}
          <div class="hw-act"><button class="btn btn-outline btn-sm" type="button" data-do="new">문제 바꾸기</button><button class="btn btn-outline btn-sm" type="button" data-do="steps">풀이 바꾸기</button><button class="btn btn-outline btn-sm" type="button" data-edit>직접 고치기</button></div>
          <button class="btn btn-primary btn-sm btn-block" type="button" data-yes>이 문제 확인</button>`}`;
        number(); foot();
        const on = (s, f) => { const b = $(s, el); if (b) b.onclick = () => f(b); };
        const set = (x) => { Object.assign(p, x); save(); draw(); };
        on('[data-rm]', () => { list.splice(list.indexOf(p), 1); el.remove(); save(); all(); });
        on('[data-un]', () => set({ ok: false }));
        on('[data-yes]', () => set({ ok: true }));
        on('[data-edit]', () => openFix(p, (x) => set(Object.assign(x, { ok: false }))));
        $$('[data-do]', el).forEach((b) => b.onclick = async () => {
          const label = b.textContent, btns = $$('button', el);
          btns.forEach((x) => { x.disabled = true; }); b.textContent = '만드는 중...';
          try {
            set(Object.assign(await T.redoHomework({ subject: v.subject, topic: v.topic, difficulty: v.difficulty, mode: test && b.dataset.do === 'new' ? 'twin' : b.dataset.do, question: p.question, answer: p.answer, avoid: list.map((x) => x.question) }), { ok: false }));
          } catch (e) { btns.forEach((x) => { x.disabled = false; }); b.textContent = label; toast(e.message, true); }
        });
      };
      box.appendChild(el); draw();
    };
    const all = () => { box.innerHTML = ''; list.forEach(card); };
    all();
    $('[data-re]', m.el).onclick = async () => {
      if (!await confirmBox('모두 버리기', '만든 문제가 모두 사라져요. 다시 만들면 포인트가 또 차감돼요.', '버리기', true)) return;
      store.clear(); m.close(); if (v.kind === 'pre') openMakeTest(v); else if (!test) openMake(v);
    };
    okBtn.onclick = async () => {
      if (!due.value || due.value < today) return toast('마감일은 오늘이나 그 뒤로 정해 주세요.', true);
      if (!await confirmBox('학생들에게 보내기', `우리 반 ${T.students().length}명에게 ${list.length}문제를 보내요.<br>${dueText(due.value)} 풀 수 있고, 보낸 뒤에는 문제를 고칠 수 없어요.`, '보내기')) return;
      busy(okBtn, async () => { await T.giveHomework(Object.assign({}, v, { dueOn: due.value, problems: list })); store.clear(); m.close(); toast(`학생들에게 ${test ? '평가를' : '숙제를'} 보냈어요.`); });
    };
  }

  /** 문제·정답·풀이를 직접 고친다. 손대지 않은 칸은 원래 수식을 그대로 둔다 */
  function openFix(p, done) {
    const old = { q: MathText.text(p.question), a: MathText.text(p.answer), s: p.steps.map((x) => MathText.text(x).replace(/\s*\n\s*/g, ' ')).join('\n') };
    const m = modal(`${head('직접 고치기')}<form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="field"><label for="fq">문제</label><textarea class="textarea" id="fq" rows="4" maxlength="2000">${esc(old.q)}</textarea></div>
        <div class="field"><label for="fa">정답</label><input class="input" id="fa" maxlength="200" autocomplete="off" value="${esc(old.a)}"></div>
        <div class="field"><label for="fs">풀이 (한 줄에 한 단계)</label><textarea class="textarea" id="fs" rows="6">${esc(old.s)}</textarea></div>
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="submit">저장</button></div></form>`, { locked: true });
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault();
      const q = $('#fq', m.el).value.trim(), a = $('#fa', m.el).value.trim(), st = $('#fs', m.el).value.split('\n').map((x) => x.trim()).filter(Boolean);
      const bad = !q || !a ? '문제와 정답을 입력하세요.' : st.length > 10 ? '풀이는 10줄까지 쓸 수 있어요.' : st.some((x) => x.length > 1000) ? '풀이 한 줄은 1000자까지 쓸 수 있어요.' : '';
      if (bad) { $('[data-e]', m.el).textContent = bad; return; }
      m.close();
      done({ question: q === old.q.trim() ? p.question : q, answer: a === old.a.trim() ? p.answer : a, steps: st.join('\n') === old.s.trim() ? p.steps : st });
    };
  }

  // ---------------------------------------------------------------- 진단 평가
  const makeTest = async (v) => { const dr = { v: Object.assign({ difficulty: 'normal' }, v), dueOn: Store.util.fmtDate(new Date(Date.now() + 7 * Store.DAY)), list: await T.makeTest(v) }; draft('test').set(dr); return dr; };
  function openMakeTest(old) {
    const d = Object.assign({ subject: 'math', topic: '' }, old);
    const m = modal(`${head('학기 초 평가 만들기')}<form data-f novalidate style="display:contents"><div class="modal-b">
        <div class="field"><label for="es">과목</label><select class="select" id="es">${['math', 'english', 'science'].map((k) => `<option value="${k}" ${k === d.subject ? 'selected' : ''}>${SUBJ[k]}</option>`).join('')}</select></div>
        <div class="field"><label for="et">평가 범위 (이번 학기에 배울 내용)</label><input class="input" id="et" maxlength="60" autocomplete="off" placeholder="예) 일차부등식, 연립방정식, 일차함수" value="${esc(d.topic)}"></div>
        <div class="err" data-e></div></div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="submit">AI로 10문제 만들기</button></div></form>`);
    const err = (msg) => { $('[data-e]', m.el).textContent = msg; }, btn = $('[type=submit]', m.el);
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault(); err('');
      const v = { kind: 'pre', subject: $('#es', m.el).value, topic: $('#et', m.el).value.trim() };
      if (!v.topic) return err('평가 범위를 입력하세요.');
      btn.textContent = '만드는 중...';
      busy(btn, async () => { const dr = await makeTest(v); m.close(); openPreview(dr); }, (msg) => { btn.textContent = 'AI로 10문제 만들기'; err(msg); });
    };
  }

  /** 평가 결과. post 가 있으면 학기 초와 비교한다 */
  function openTest(pre, post) {
    const list = T.students(), nm = namer(list), cur = post || pre;
    const of = (h, s) => { const a = h ? h.answers.filter((x) => x.studentId === s.id) : []; return a.length ? { a, score: UI.score(a.filter((x) => x.correct).length, h.problems.length) } : null; };
    const rows = list.map((s) => ({ s, x: of(pre, s), y: of(post, s) })), avg = (v) => Math.round(v.reduce((a, b) => a + b, 0) / v.length);
    const did = rows.filter((r) => r.x || r.y), none = rows.filter((r) => !(post ? r.y : r.x)), both = rows.filter((r) => r.x && r.y), one = rows.filter((r) => (post ? r.y : r.x));
    const items = (h, who, key) => who.flatMap((r) => r[key].a.map((x) => ({ area: (h.problems[x.no - 1] || {}).area, correct: x.correct })));
    const top = both.length ? `<div class="score"><b>${avg(both.map((r) => r.x.score))}점 → ${avg(both.map((r) => r.y.score))}점</b><p>두 평가를 모두 본 ${both.length}명의 평균</p></div>`
      : one.length ? `<div class="score"><b>${avg(one.map((r) => (post ? r.y : r.x).score))}점</b><p>${STAGE[cur.kind]} 평가를 본 ${one.length}명의 평균</p></div>` : '';
    const label = (r) => (post ? `${r.x ? `${r.x.score}점` : '-'} → ${r.y ? `<span class="${r.x && r.y.score > r.x.score ? 'ok' : ''}">${r.y.score}점</span>` : '-'}` : `${r.x.score}점`);
    const views = [
      () => `${none.length ? `<h4>${STAGE[cur.kind]} 평가를 아직 안 본 학생 ${none.length}명</h4><p class="names">${none.map((r) => `<span>${esc(nm(r.s))}</span>`).join('')}</p>` : ''}
        ${did.length ? `<h4>평가를 본 학생 ${did.length}명</h4><div class="tiles">${did.map((r) => `<button class="tile" type="button" data-s="${r.s.id}"><b>${esc(nm(r.s))}</b><small>${label(r)}</small></button>`).join('')}</div>` : ''}`,
      () => (both.length ? UI.areaScores([{ label: '학기 초', items: items(pre, both, 'x') }, { label: '학기 말', items: items(post, both, 'y') }])
        : UI.areaScores([{ label: '', items: items(cur, one, post ? 'y' : 'x') }])) || '<p class="empty">아직 평가를 본 학생이 없어요.</p>',
      () => problemCards(cur, one.map((r) => ({ s: r.s, a: (post ? r.y : r.x).a })), nm) + (post ? `<h4 style="margin:18px 0 10px">학기 초 평가 문제</h4>${problemCards(pre, rows.filter((r) => r.x).map((r) => ({ s: r.s, a: r.x.a })), nm)}` : ''),
    ];
    const m = modal(`${head(`${SUBJ[pre.subject]} · ${esc(pre.topic)}`)}<div class="modal-b">${top}
        ${post ? '' : '<button class="btn btn-soft btn-block" type="button" data-post style="margin-bottom:14px">학기 말 평가 만들기</button>'}
        <div class="two three" style="margin-bottom:14px">${['학생별', '영역별', '문제별'].map((t) => `<button class="btn btn-sm" type="button" data-t>${t}</button>`).join('')}</div><div data-l></div></div>
      <div class="modal-f"><button class="btn btn-danger" type="button" data-del>평가 지우기</button><button class="btn btn-outline" type="button" data-close>닫기</button></div>`, { size: 'lg' });
    const show = (t) => {
      $$('[data-t]', m.el).forEach((b, i) => { b.className = `btn btn-sm ${i === t ? 'btn-primary' : 'btn-outline'}`; b.onclick = () => show(i); });
      $('[data-l]', m.el).innerHTML = views[t]();
      $$('[data-s]', m.el).forEach((b) => b.onclick = () => {
        const r = did.find((x) => x.s.id === b.dataset.s);
        const part = (h, v) => (v ? `<h4 style="margin:4px 0 10px">${STAGE[h.kind]} ${v.score}점</h4>${answerCards(h, v.a)}` : '');
        modal(`${head(esc(nm(r.s)))}<div class="modal-b">${post ? part(post, r.y) : ''}${part(pre, r.x)}</div>`);
      });
    };
    show(0);
    if (!post) $('[data-post]', m.el).onclick = async (e) => {
      const b = e.currentTarget;
      if (draft('test').get()) return toast('확인 중인 평가를 먼저 보내거나 버려 주세요.', true);
      if (!await confirmBox('학기 말 평가 만들기', '학기 초와 같은 수준의 새 문제를 만들어요. 배운 내용을 다 마친 뒤에 만드세요.', '만들기')) return;
      b.textContent = '만드는 중...';
      busy(b, async () => { const dr = await makeTest({ kind: 'post', preId: pre.id, subject: pre.subject, topic: pre.topic }); m.close(); openPreview(dr); }, (msg) => { b.textContent = '학기 말 평가 만들기'; toast(msg, true); });
    };
    $('[data-del]', m.el).onclick = async (e) => {
      const b = e.currentTarget;
      if (!await confirmBox('평가 지우기', `${post ? '학기 초와 학기 말 평가가' : '평가가'} 학생들의 점수와 함께 지워지고 되돌릴 수 없어요.`, '지우기', true)) return;
      busy(b, async () => {
        await T.deleteHomework(pre.id);
        const d = draft('test').get(); if (d && d.v.preId === pre.id) draft('test').clear();
        m.close(); toast('평가를 지웠어요.'); pageClass();
      });
    };
  }

  // ---------------------------------------------------------------- 결과 보기
  /** 같은 이름은 아이디 끝자리로 구별 */
  const namer = (list) => (s) => (list.filter((x) => x.name === s.name).length > 1 ? `${s.name}(${s.loginId.slice(-3)})` : s.name);
  /** 문제마다 몇 명이 맞았는지, 틀린 답은 무엇인지. did: [{ s, a }] */
  const problemCards = (h, did, nm) => h.problems.map((p, i) => {
      const a = did.map((r) => ({ name: nm(r.s), x: r.a.find((x) => x.no === i + 1) })).filter((r) => r.x), w = a.filter((r) => !r.x.correct);
      const groups = {}; w.forEach((r) => { (groups[`=${r.x.answer}`] = groups[`=${r.x.answer}`] || []).push(r.name); });
      return `<div class="sim-card"><p style="font-weight:600;white-space:pre-wrap">${i + 1}. ${MathText.html(p.question)}</p>
        <div class="res ${w.length ? 'no' : a.length ? 'ok' : ''}">${a.length ? `${a.length}명 중 ${a.length - w.length}명 맞음` : '아직 푼 학생이 없어요'}</div>
        ${w.length ? `<details><summary>틀린 답 보기</summary>${Object.entries(groups).sort((x, y) => y[1].length - x[1].length).map(([k, n]) => `<p style="margin-top:6px"><b>${esc(k.slice(1)) || '안 씀'}</b> · ${n.length}명 (${esc(n.join(', '))})</p>`).join('')}</details>` : ''}${answerBox(p)}</div>`;
    }).join('');
  /** 한 학생이 문제마다 낸 답 */
  const answerCards = (h, a) => h.problems.map((p, i) => { const x = a.find((y) => y.no === i + 1); return `<div class="sim-card"><p style="font-weight:600;white-space:pre-wrap">${i + 1}. ${MathText.html(p.question)}</p>
          <div class="res ${x ? (x.correct ? 'ok' : 'no') : ''}">${!x ? '아직 안 풀었어요' : x.correct ? `맞음 · ${esc(x.answer)}` : `틀림 · ${x.answer ? `낸 답 ${esc(x.answer)}` : '안 씀'} · 정답 ${MathText.html(p.answer)}`}</div></div>`; }).join('');

  function openResult(h) {
    const list = T.students(), total = h.problems.length;
    const nm = namer(list);
    const rows = list.map((s) => { const a = h.answers.filter((x) => x.studentId === s.id); return { s, a, right: a.filter((x) => x.correct).length }; });
    const none = rows.filter((r) => !r.a.length), did = rows.filter((r) => r.a.length).sort((x, y) => x.right - y.right);
    const byStudent = () => `
      ${none.length ? `<h4>아직 안 한 학생 ${none.length}명</h4><p class="names">${none.map((r) => `<span>${esc(nm(r.s))}</span>`).join('')}</p>` : ''}
      ${did.length ? `<h4>푼 학생 ${did.length}명</h4><div class="tiles">${did.map((r) => `<button class="tile" type="button" data-s="${r.s.id}"><b>${esc(nm(r.s))}</b><small>${r.a.length < total ? `${r.a.length}문제 풂 · ` : ''}<span class="${r.right === total ? 'ok' : 'no'}">${r.right}/${total} 맞음</span></small></button>`).join('')}</div>` : ''}`;
    const byProblem = () => problemCards(h, did, nm);
    const m = modal(`${head(`${SUBJ[h.subject]} · ${esc(h.topic)}`)}<div class="modal-b">
        <div class="two" style="margin-bottom:14px"><button class="btn btn-sm" type="button" data-t="0">학생별</button><button class="btn btn-sm" type="button" data-t="1">문제별</button></div><div data-l></div></div>
      <div class="modal-f"><button class="btn btn-danger" type="button" data-del>숙제 지우기</button><button class="btn btn-outline" type="button" data-close>닫기</button></div>`, { size: 'lg' });
    const show = (t) => {
      $$('[data-t]', m.el).forEach((b, i) => { b.className = `btn btn-sm ${i === t ? 'btn-primary' : 'btn-outline'}`; b.onclick = () => show(i); });
      $('[data-l]', m.el).innerHTML = t ? byProblem() : byStudent();
      $$('[data-s]', m.el).forEach((b) => b.onclick = () => {
        const r = did.find((x) => x.s.id === b.dataset.s);
        modal(`${head(`${esc(nm(r.s))} · ${r.right}/${total} 맞음`)}<div class="modal-b">${answerCards(h, r.a)}</div>`);
      });
    };
    show(0);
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
        const bad = [], show = (n) => { b.textContent = `만드는 중... ${n}/${none.length}`; };
        show(0);
        let n = 0;
        for (let i = 0; i < none.length; i += 5) await Promise.all(none.slice(i, i + 5).map(async (s) => { try { s.pw = (await T.resetPassword(s.id)).pw; } catch (x) { bad.push(s.name); } show(++n); }));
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
      <p style="color:var(--text-2)">아이디 <b>${esc(s.loginId)}</b><br>이번 달 ${s.monthCount}회 사용 · ${s.lastLogin ? daysAgo(s.lastLogin) + ' 접속' : '아직 접속 안 함'}</p>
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
    const free = T.unassigned();
    const m = modal(`${head('우리 반으로 데려오기')}<div class="modal-b">
        <div class="field"><label for="cq">이름으로 찾기 (명단을 붙여넣어도 돼요)</label><textarea class="textarea" id="cq" rows="2" placeholder="김하늘 이바다 박나무"></textarea></div>
        <label class="ritem"><input type="checkbox" data-all><span class="rtxt"><b data-c></b></span></label>
        ${free.map((s) => `<label class="ritem" data-row><input type="checkbox" value="${s.id}"><span class="rtxt"><b>${esc(s.name)}</b><small>${esc(s.loginId)}${s.grade ? ` · ${s.grade}학년` : ''}</small></span></label>`).join('')}</div>
      <div class="modal-f"><button class="btn btn-primary btn-block" type="button" data-ok></button></div>`);
    const rows = $$('[data-row]', m.el), all = $('[data-all]', m.el), ok = $('[data-ok]', m.el);
    const shown = () => rows.filter((r) => !r.hidden), picked = () => rows.map((r) => $('input', r)).filter((i) => i.checked);
    const count = () => {
      const v = shown(), n = picked().length;
      $('[data-c]', m.el).textContent = `보이는 학생 ${v.length}명 모두 선택`;
      all.checked = v.length > 0 && v.every((r) => $('input', r).checked);
      ok.textContent = n ? `${n}명 데려오기` : '데려오기';
    };
    $('#cq', m.el).oninput = (e) => {
      const q = e.target.value.split(/[\s,]+/).filter((w) => w && !/^\d+[.)]?$/.test(w));
      rows.forEach((r, i) => { r.hidden = q.length > 0 && !q.some((w) => free[i].name.includes(w)); });
      count();
    };
    all.onchange = () => { shown().forEach((r) => { $('input', r).checked = all.checked; }); count(); };
    rows.forEach((r) => { $('input', r).onchange = count; });
    count();
    ok.onclick = () => {
      const ids = picked().map((i) => i.value);
      if (!ids.length) return toast('학생을 선택하세요.', true);
      busy(ok, async () => { const n = await T.claim(ids); m.close(); toast(`${n}명을 데려왔어요.`); pageClass(); });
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
