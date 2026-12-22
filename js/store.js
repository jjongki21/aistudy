/* =========================================================================
 * store.js — Supabase 연동 데이터 계층
 *  - 조회: sync()로 받아 메모리(db)에 두고, 화면은 즉시 읽는다
 *  - 저장·AI 요청: 모두 async. 성공하면 메모리도 같이 갱신한다
 *  - 권한은 DB의 RLS와 서버 함수가 강제한다 (화면 검사는 안내용)
 * ========================================================================= */
(function (global) {
  'use strict';

  const CFG = global.AISTUDY_CONFIG;
  const ROLE = document.documentElement.dataset.role; // 'member' | 'teacher' | 'manager'
  const sb = global.supabase.createClient(CFG.url, CFG.anonKey, { auth: { storageKey: ROLE === 'manager' ? 'aistudy_manager' : 'aistudy_member' } });

  // ---------- 공통 상수 ----------
  const FEATURES = {
    solve: '문제 풀이',
    similar: '유사문제 추천',
    chat: 'AI 채팅 답변',
    recommend: '추천 학습',
    homework: '숙제 만들기',
    diagnosis: '진단 평가 만들기',
  };
  const SUBJECTS = { math: '수학', english: '영어', science: '과학', etc: '기타' };
  const LEVELS = { elementary: '초등학교', middle: '중학교', high: '고등학교' };
  const MODELS = [
    // usd: 100만 토큰당 [입력, 출력] 달러
    { id: 'claude-haiku-5-5', name: 'Haiku 5.5', label: '저렴', usd: [0.1, 0.5] },
    { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6', label: '정확', usd: [2, 10] },
    { id: 'claude-opus-5-6', name: 'Opus 5.6', label: '가장 정확', usd: [4, 20] },
  ];
  const KRW_PER_USD = 1400;
  // 아직 쓴 기록이 없는 조합의 어림값: [입력, Haiku 출력, 그 밖의 모델 출력] 토큰. 2026-12-22 실제 호출을 기준으로 잡았다
  const TOKENS = {
    solve: [2100, 1090, 420], similar: [1500, 950, 510], chat: [1180, 345, 345], recommend: [1400, 1500, 700],
    homework: [1800, 2700, 1410], diagnosis: [2120, 6100, 2860], grade: [770, 40, 40], redo: [2110, 1400, 550],
  };

  // ---------- 유틸 ----------
  const DAY = 86400000;
  // crypto.randomUUID 는 https/localhost 에서만 되므로, 휴대폰에서 http 로 접속해도 되는 방식으로 만든다
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  const pad = (n) => String(n).padStart(2, '0');
  function fmtDate(d) { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function fmtDateTime(d) { d = new Date(d); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function daysAgo(d) {
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(d); b.setHours(0, 0, 0, 0);
    const n = Math.round((a - b) / DAY);
    return n <= 0 ? '오늘' : `${n}일 전`;
  }
  function startOfMonth(d) { d = new Date(d || Date.now()); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
  function startOfWeek(d) { d = new Date(d || Date.now()); d.setHours(0, 0, 0, 0); const wd = (d.getDay() + 6) % 7; return d.getTime() - wd * DAY; }
  function num(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ---------- 서버 호출 ----------
  const DB_ERRORS = {
    DIFFERENT_CITY: '같은 지자체의 학교로만 변경할 수 있어요.',
    FORBIDDEN: '권한이 없어요.',
    INVALID_AMOUNT: '충전량을 1 이상 입력하세요.',
    STUDENT_LIMIT: '한 선생님이 등록할 수 있는 학생 수를 넘었어요.',
    INVALID_GRADE: '학년을 확인해 주세요.',
    REGION_TAKEN: '이미 서비스 중인 지자체예요.',
  };
  /** 쿼리 실행: 실패하면 사용자용 메시지로 예외 */
  async function run(query, messages) {
    const { data, error } = await query;
    if (!error) return data;
    console.error(error);
    if (/fetch|network|load failed/i.test(error.message || '')) throw new Error(OFFLINE);
    throw new Error((messages && messages[error.code]) || DB_ERRORS[error.message] || '서버 요청에 실패했어요. 잠시 후 다시 시도해 주세요.');
  }
  /** 수정 쿼리: 권한 때문에 0건 처리된 경우도 실패로 본다 */
  async function runOne(query, messages) {
    const rows = await run(query.select(), messages);
    if (!rows.length) throw new Error('저장하지 못했어요. 권한을 확인해 주세요.');
    return rows[0];
  }
  /** 서버는 한 번에 최대 1000행만 주므로 끝까지 나눠 받는다. make()는 매번 새 쿼리를 만든다 */
  async function all(make) {
    const out = [];
    for (;;) {
      const rows = await run(make().range(out.length, out.length + 999));
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  }
  const OFFLINE = '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 시도해 주세요.';
  async function callFn(name, body) {
    const { data, error } = await sb.functions.invoke(name, { body }).catch((e) => ({ error: e }));
    if (!error) return data;
    let msg = '';
    try { msg = (await error.context.json()).error; } catch (e) { /* 네트워크 오류 등 */ }
    throw new Error(msg || OFFLINE);
  }
  const ai = async (action, params) => (await callFn('ai', Object.assign({ action }, params))).data;
  const accounts = async (action, params) => (await callFn('accounts', Object.assign({ action }, params))).data;

  // ---------- 행 변환 (DB 열 → 화면에서 쓰는 이름) ----------
  const ts = (v) => (v ? new Date(v).getTime() : 0);
  const toSchool = (s) => ({ id: s.id, cityCode: s.city_code, name: s.name, level: s.level, region: s.region, limit: s.monthly_limit || 0, status: s.is_active ? 'active' : 'inactive' });
  const toCity = (c, a) => ({
    code: c.code, name: c.name, sido: c.sido, sigungu: c.sigungu, logo: c.logo_url || '', status: c.is_active ? 'active' : 'inactive',
    balance: a ? a.balance : 0, monthly: a ? a.monthly_amount : 0, start: (a && a.contract_start) || '', end: (a && a.contract_end) || '', contractActive: !!(a && a.contract_active),
  });
  const toStudent = (s) => ({ id: s.id, loginId: s.login_id, name: s.name, phone: s.phone, birth: s.birth, schoolId: s.school_id, grade: s.grade || 0, teacherId: s.teacher_id, active: s.is_active, mustChange: s.must_change_password, agreed: !!s.terms_agreed_at, joinedAt: ts(s.joined_at), lastLogin: ts(s.last_login_at) });
  const toTeacher = (t) => ({ id: t.user_id, loginId: t.login_id, name: t.name, schoolId: t.school_id, grade: t.grade, className: t.class_name, active: t.is_active, mustChange: t.must_change_password, agreed: !!t.terms_agreed_at, joinedAt: ts(t.joined_at) });
  const toInvite = (i) => ({ schoolId: i.school_id, code: i.code, teacherLimit: i.teacher_limit, active: i.is_active });
  const toRecord = (r) => ({ id: r.id, studentId: r.student_id, subject: r.subject, question: r.question, image: '', imagePath: r.image_path, steps: r.steps || [], answer: r.answer, createdAt: ts(r.created_at), revealed: r.is_revealed, star: r.is_starred, redoLeft: 2 - (r.redo_count || 0), recommended: r.source === 'recommend', userAnswer: r.user_answer ?? null, correct: r.is_correct ?? null, unitId: r.unit_id, similar: [] });
  const toSimilar = (s) => ({ id: s.id, question: s.question, answer: s.answer || '', steps: s.steps || [], userAnswer: s.user_answer ?? null, correct: s.is_correct ?? null, createdAt: ts(s.created_at) });
  const toUsage = (u) => ({ id: u.id, studentId: u.student_id, cityCode: u.city_code, schoolId: u.school_id, feature: u.feature, points: u.points, at: ts(u.created_at), recordId: u.record_id });
  const toNote = (w) => ({ id: w.id, studentId: w.student_id, recordId: w.record_id, folder: w.folder, createdAt: ts(w.created_at), stage: w.review_stage, reviewOn: w.review_on ? String(w.review_on).slice(0, 10) : null });

  const toHomework = (h) => ({ id: h.id, subject: h.subject, topic: h.topic, dueOn: String(h.due_on).slice(0, 10), createdAt: ts(h.created_at), problems: h.problems || [], kind: h.kind, preId: h.pre_id || null, preScore: h.pre_score == null ? null : h.pre_score });

  // ---------- 메모리 ----------
  const empty = () => ({ cities: [], schools: [], students: [], records: [], usage: [], wrongnotes: [], folders: [], settings: { prices: {}, models: {} }, chargeLog: [], everUsed: {}, teachers: [], invites: [], limits: {}, classList: [], unassigned: [], homeworks: [] });
  let db = empty();
  let meId = null, manager = null, teacher = null;
  let loadedAt = 0, loading = null;
  let blocked = false; // 정지된 계정으로 로그인하려 했는지
  const signed = {}; // 사진 경로 → { url, until }

  /** 화면 진입 전에 호출. 1분 안에 받은 데이터가 있으면 다시 받지 않는다 */
  function sync(force) {
    if (loading) return force ? loading.then(() => sync(true)) : loading;
    if (!force && Date.now() - loadedAt < 60000) return Promise.resolve();
    loading = load().then(() => { loadedAt = Date.now(); }).finally(() => { loading = null; });
    return loading;
  }
  async function load() {
    const { data: { session } } = await sb.auth.getSession();
    const next = empty();
    let nextMe = null, nextManager = null, nextTeacher = null;
    // 학생·선생님은 자기 학교와 지자체만 받는다 (전국 학교를 다 받지 않게)
    const mySchool = async (id) => {
      const s = await run(sb.from('schools').select('*, cities(*)').eq('id', id).single());
      next.schools = [toSchool(s)]; next.cities = [toCity(s.cities)];
    };

    if (session && ROLE === 'member') {
      const uid = session.user.id;
      const since = new Date(startOfMonth(startOfMonth() - DAY)).toISOString();
      const [me, records, similar, usage, notes, folders, homeworks] = await Promise.all([
        run(sb.from('students').select('*').eq('id', uid).maybeSingle()),
        all(() => sb.from('records').select('*').eq('student_id', uid).order('created_at', { ascending: false }).order('id')),
        all(() => sb.rpc('my_similar_problems')),
        all(() => sb.from('usage_logs').select('*').eq('student_id', uid).is('refunded_at', null).gte('created_at', since).order('id')),
        all(() => sb.from('wrong_notes').select('*').order('id')),
        run(sb.from('note_folders').select('name').order('name')),
        run(sb.rpc('my_homeworks')),
      ]);
      if (me && me.is_active) {
        nextMe = uid;
        next.students = [toStudent(me)];
        // 열려 있는 풀이 창이 보고 있는 기록에 그대로 덮어쓴다. 새로 만들면 창에는 예전 내용이 남는다
        const open = new Map(db.records.map((r) => [r.id, r]));
        next.records = records.map((row) => Object.assign(open.get(row.id) || {}, toRecord(row)));
        next.usage = usage.map(toUsage); next.wrongnotes = notes.map(toNote); next.folders = folders.map((f) => f.name); next.homeworks = homeworks.map(toHomework);
        const byId = new Map(next.records.map((r) => [r.id, r]));
        similar.forEach((s) => { const r = byId.get(s.record_id); if (r) r.similar.push(toSimilar(s)); });
        await Promise.all([signImages(next.records), mySchool(me.school_id)]);
      } else {
        const t = me ? null : await run(sb.from('teachers').select('*').eq('user_id', uid).maybeSingle());
        if (t && t.is_active) nextTeacher = toTeacher(t); // 화면이 선생님 페이지로 보낸다
        else { await sb.auth.signOut({ scope: 'local' }); if (me || t) blocked = true; }
      }
    } else if (session && ROLE === 'teacher') {
      const t = await run(sb.from('teachers').select('*').eq('user_id', session.user.id).maybeSingle());
      if (t && t.is_active) {
        const [list, free, homeworks] = await Promise.all([run(sb.rpc('teacher_class').order('name')), run(sb.rpc('teacher_unassigned').order('name')),
          run(sb.rpc('teacher_homeworks')), mySchool(t.school_id)]);
        next.homeworks = homeworks.map((h) => Object.assign(toHomework(h), { total: h.total, done: h.done }));
        nextTeacher = toTeacher(t);
        next.classList = list.map((s) => Object.assign(toStudent(s), { monthCount: s.month_count })); next.unassigned = free.map(toStudent);
      }
    } else if (session && ROLE === 'manager') {
      const m = await run(sb.from('managers').select('*').eq('user_id', session.user.id).maybeSingle());
      if (m) {
        const since = new Date(startOfMonth(startOfMonth() - DAY)).toISOString();
        const [cities, schools, accounts, charges, students, records, usage, settings, ever, teachers, invites, limits] = await Promise.all([
          all(() => sb.from('cities').select('*').order('code')),
          all(() => sb.from('schools').select('*').order('id')),
          all(() => sb.from('city_accounts').select('*').order('city_code')),
          all(() => sb.from('city_charges').select('*').order('id')),
          all(() => sb.from('students').select('*').order('id')),
          all(() => sb.from('records').select('id, student_id, subject, question, created_at').gte('created_at', since).order('id')),
          all(() => sb.from('usage_logs').select('*').is('refunded_at', null).gte('created_at', since).order('id')),
          run(sb.from('feature_settings').select('*')),
          all(() => sb.rpc('manager_usage_stats', { p_from: '2000-01-01T00:00:00Z', p_to: new Date(Date.now() + DAY).toISOString() }).order('student_id')),
          all(() => sb.from('teachers').select('*').order('user_id')),
          all(() => sb.from('school_invites').select('*').order('school_id')),
          run(sb.from('app_settings').select('student_daily_limit, students_per_teacher').single()),
        ]);
        nextManager = { id: m.user_id, name: m.name };
        next.teachers = teachers.map(toTeacher); next.invites = invites.map(toInvite);
        next.limits = { daily: limits.student_daily_limit, perTeacher: limits.students_per_teacher };
        const acc = new Map(accounts.map((a) => [a.city_code, a]));
        next.cities = cities.map((c) => toCity(c, acc.get(c.code))); next.schools = schools.map(toSchool);
        next.students = students.map(toStudent); next.records = records.map(toRecord); next.usage = usage.map(toUsage);
        next.chargeLog = charges.map((l) => ({ code: l.city_code, amount: l.amount, at: ts(l.created_at) }));
        settings.forEach((f) => { next.settings.prices[f.feature] = f.price; next.settings.models[f.feature] = f.model; });
        ever.forEach((e) => { next.everUsed[e.student_id] = (next.everUsed[e.student_id] || 0) + e.total; });
      } else await sb.auth.signOut({ scope: 'local' });
    }
    db = next; meId = nextMe; manager = nextManager; teacher = nextTeacher;
  }
  /** 비공개 사진은 1시간짜리 임시 주소로만 볼 수 있다 */
  async function signImages(records) {
    const need = [...new Set(records.map((r) => r.imagePath).filter((p) => p && !(signed[p] && signed[p].until > Date.now())))];
    for (let i = 0; i < need.length; i += 100) {
      const { data } = await sb.storage.from('problem-images').createSignedUrls(need.slice(i, i + 100), 3600);
      (data || []).forEach((d) => { if (d.signedUrl) signed[d.path] = { url: d.signedUrl, until: Date.now() + 3000000 }; });
    }
    records.forEach((r) => { if (r.imagePath && signed[r.imagePath]) r.image = signed[r.imagePath].url; });
  }

  async function signIn(loginId, pw) {
    const id = loginId.toLowerCase();
    // 관리자는 이메일로 만든 계정도 쓸 수 있다
    const email = id.includes('@') ? id : `${id}@login.aistudy.local`;
    let error;
    // 한 학교는 같은 인터넷 주소를 쓴다. 한 반이 동시에 로그인하면 서버가 잠시 막으므로 기다렸다가 다시 한다
    for (const until = Date.now() + 90000; ;) {
      ({ error } = await sb.auth.signInWithPassword({ email, password: pw }));
      if (!error || error.status !== 429 || Date.now() > until) break;
      global.dispatchEvent(new CustomEvent('login-wait'));
      await new Promise((r) => setTimeout(r, 4000 + Math.random() * 6000));
    }
    if (error) throw new Error(error.code === 'invalid_credentials' ? '아이디 또는 비밀번호가 올바르지 않아요.' : '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  async function changePassword(cur, next) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('다시 로그인해 주세요.');
    const { error } = await sb.auth.signInWithPassword({ email: session.user.email, password: cur });
    if (error) throw new Error(error.code === 'invalid_credentials' ? '현재 비밀번호가 일치하지 않아요.' : '비밀번호를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    const { error: e2 } = await sb.auth.updateUser({ password: next });
    if (e2) throw new Error(e2.code === 'same_password' ? '현재와 다른 비밀번호를 입력하세요.' : '비밀번호를 변경하지 못했어요.');
    await sb.auth.signOut({ scope: 'others' }); // 예전 비밀번호로 로그인한 다른 기기를 끊는다
  }
  /** 선생님이 받은 임시 비밀번호로 처음 들어왔을 때: 새 비밀번호로 바꿔야 쓸 수 있다 */
  async function firstPassword(next) {
    const { error } = await sb.auth.updateUser({ password: next });
    if (error) throw new Error(error.code === 'same_password' ? '받은 비밀번호와 다른 비밀번호를 입력하세요.' : '비밀번호를 저장하지 못했어요. 다시 로그인해 주세요.');
    await run(sb.rpc('finish_first_login'));
    teacher.mustChange = false;
  }
  /** 이용약관·개인정보 동의를 기록한다 (학생·선생님 공용) */
  async function agree() {
    await run(sb.rpc('agree_terms'));
    (teacher || student(meId)).agreed = true;
  }
  /** 학생용: 서버 함수가 바꾸고 보관한다. 바꾸면 로그인이 모두 풀리므로 새 비밀번호로 다시 로그인한다 */
  async function saveStudentPassword(next) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('다시 로그인해 주세요.');
    await accounts('change_password', { pw: next });
    const { error } = await sb.auth.signInWithPassword({ email: session.user.email, password: next });
    if (error) { await signOut(); location.hash = '#/login'; throw new Error('비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.'); }
  }
  async function changeStudentPassword(cur, next) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('다시 로그인해 주세요.');
    const { error } = await sb.auth.signInWithPassword({ email: session.user.email, password: cur });
    if (error) throw new Error(error.code === 'invalid_credentials' ? '현재 비밀번호가 일치하지 않아요.' : '비밀번호를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    await saveStudentPassword(next);
  }
  async function signOut() { await sb.auth.signOut({ scope: 'local' }); db = empty(); meId = null; manager = null; teacher = null; loadedAt = 0; }

  // ---------- 조회 헬퍼 ----------
  const SIDO = { 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남' };
  const shortSido = (s) => SIDO[s] || (s.match(/\((.+)\)/) || [])[1] || s.slice(0, 2); // 전남광주통합특별시(광주) → 광주
  /** 나이스의 공식 이름 대신 흔히 부르는 이름으로도 찾게 한다 */
  const SIDO_ALIAS = { 충북: '충청도', 충남: '충청도', 경북: '경상도', 경남: '경상도', 전북: '전라북도 전라도', 전남: '전라남도 전라도', 광주: '광주광역시 전라도', 강원: '강원도', 제주: '제주도', 세종: '세종시', 서울: '서울시', 부산: '부산시', 대구: '대구시', 인천: '인천시', 대전: '대전시', 울산: '울산시' };
  /** 한글 → 영문 소문자 (지역 코드용): 경산 → gyeongsan */
  function romanize(t) {
    const I = 'g kk n d tt r m b pp s ss  j jj ch k t p h'.split(' '), V = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' ');
    const F = ' k k k n n n t l k m l l l p l m p p t t ng t t k t p t'.split(' ');
    return [...t].map((c) => { const n = c.charCodeAt(0) - 0xac00; return n < 0 || n > 11171 ? '' : I[Math.floor(n / 588)] + V[Math.floor((n % 588) / 28)] + F[n % 28]; }).join('');
  }
  const school = (id) => db.schools.find((s) => s.id === Number(id));
  const city = (code) => db.cities.find((c) => c.code === code);
  const student = (id) => db.students.find((s) => s.id === id);
  const usageOf = (filter) => db.usage.filter(filter);

  /** 기능별 집계: { total, points, solve, similar, step, chat, recommend, homework } */
  function aggregate(list) {
    const r = { total: 0, points: 0, solve: 0, similar: 0, step: 0, chat: 0, recommend: 0, homework: 0, diagnosis: 0 };
    list.forEach((u) => { r.total++; r.points += u.points; r[u.feature]++; });
    return r;
  }

  // ======================================================================
  // 멤버 API
  // ======================================================================
  const Member = {
    async login(loginId, pw) {
      blocked = false;
      await signIn(loginId, pw);
      await sync(true);
      if (blocked) throw new Error('사용이 정지된 계정이에요. 선생님에게 문의해 주세요.');
      if (teacher) return;
      if (!meId) throw new Error('학생이나 선생님 계정이 아니에요.');
      sb.rpc('touch_login').then(({ error }) => { if (error) console.error(error); });
    },
    logout: signOut,
    me() { return meId ? student(meId) : null; },
    isTeacher() { return !!teacher; },
    agree, changePassword: changeStudentPassword,
    async firstPassword(next) { await saveStudentPassword(next); student(meId).mustChange = false; },
    records(studentId, subject) {
      return db.records.filter((r) => r.studentId === studentId && (!subject || subject === 'all' || r.subject === subject))
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    record(id) { return db.records.find((r) => r.id === id); },
    async toggleStar(id) {
      const r = Member.record(id);
      const row = await runOne(sb.from('records').update({ is_starred: !r.star }).eq('id', id));
      r.star = row.is_starred; return r.star;
    },
    monthStats(studentId, from, to) {
      from = from || startOfMonth(); to = to || Date.now() + DAY;
      const recs = db.records.filter((r) => r.studentId === studentId && r.createdAt >= from && r.createdAt < to);
      const graded = db.records.filter((r) => r.studentId === studentId).flatMap((r) => r.similar).filter((s) => s.correct != null && s.createdAt >= from && s.createdAt < to);
      return { solved: recs.length, similar: graded.length, rate: graded.length ? Math.round(graded.filter((s) => s.correct).length / graded.length * 100) : null, records: recs };
    },
    async solve(studentId, payload) {
      let imagePath = null;
      if (payload.image) {
        const blob = await (await fetch(payload.image)).blob();
        imagePath = `${studentId}/${randomId()}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;
        const { error } = await sb.storage.from('problem-images').upload(imagePath, blob, { contentType: blob.type });
        if (error) { console.error(error); throw new Error('사진을 올리지 못했어요. 다시 시도해 주세요.'); }
      }
      const r = toRecord(await ai('solve', { text: payload.text, subject: payload.subject, imagePath }));
      await signImages([r]);
      db.records.unshift(r);
      return r;
    },
    /** 풀이를 다시 만들어 같은 기록에 바꿔 넣는다 */
    async redoSolution(recordId) {
      const n = toRecord(await ai('redo', { recordId })), r = Member.record(recordId);
      return Object.assign(r, { subject: n.subject, question: n.question, steps: n.steps, answer: n.answer, redoLeft: n.redoLeft, correct: n.correct });
    },
    async chatHistory(recordId) {
      const rows = await all(() => sb.from('chat_messages').select('*').eq('record_id', recordId).order('id'));
      return rows.map((m) => ({ role: m.role, text: m.content, at: ts(m.created_at) }));
    },
    /** 새로 추가된 [내 질문, AI 답변]을 돌려준다 */
    async sendChat(recordId, text) {
      const rows = await ai('chat', { recordId, text });
      return rows.sort((a, b) => a.id - b.id).map((m) => ({ role: m.role, text: m.content, at: ts(m.created_at) }));
    },
    async generateSimilar(studentId, recordId) {
      const s = toSimilar(await ai('similar', { recordId }));
      Member.record(recordId).similar.push(s);
      db.usage.push({ studentId, feature: 'similar', points: 0, at: Date.now(), recordId });
      return s;
    },
    async checkSimilar(recordId, simId, answer) {
      const s = Member.record(recordId).similar.find((x) => x.id === simId);
      return Object.assign(s, toSimilar(await ai('check', { similarId: simId, answer })));
    },
    /** 추천 문제 [{ id, question }]. 정답은 답을 낸 뒤에 온다 */
    recommend(subject) { return ai('recommend', { subject }); },
    /** 추천 문제를 채점한다. 푼 문제는 학습 기록에 남는다 */
    async checkRecommended(id, answer) {
      const r = toRecord(await ai('recommend_check', { id, answer }));
      if (!db.records.some((x) => x.id === r.id)) db.records.unshift(r);
      return r;
    },
    /** 우리 반 숙제. 안 끝낸 것부터, 마감이 빠른 순서 */
    homeworks() {
      const left = (h) => h.problems.filter((p) => p.correct == null).length;
      return db.homeworks.map((h) => Object.assign({}, h, { left: left(h) }))
        .sort((a, b) => (!a.left - !b.left) || (a.left ? a.dueOn.localeCompare(b.dueOn) : b.createdAt - a.createdAt));
    },
    async answerHomework(id, no, answer) {
      const r = await ai('homework_answer', { homeworkId: id, no, answer });
      return Object.assign(db.homeworks.find((h) => h.id === id).problems.find((p) => p.no === no), r);
    },
    /** 진단 평가 제출. answers 는 문제 순서대로, 빈칸은 '' */
    async submitTest(id, answers) {
      const r = await ai('test_submit', { homeworkId: id, answers }), h = db.homeworks.find((x) => x.id === id);
      r.forEach((x) => Object.assign(h.problems.find((p) => p.no === x.no), x));
    },
    /** 정답을 봤다고 표시한다. 다음부터는 풀이가 바로 열린다 */
    async reveal(recordId) {
      const r = Member.record(recordId);
      if (r.revealed) return;
      await runOne(sb.from('records').update({ is_revealed: true }).eq('id', recordId));
      r.revealed = true;
    },
    /** 직접 푼 답 채점 → 맞았는지. answer 가 null 이면 풀지 않고 풀이를 본 것 */
    async tryAnswer(recordId, answer) {
      const { correct, note } = await ai('try_answer', answer == null ? { recordId, giveUp: true } : { recordId, answer });
      if (correct) Member.record(recordId).revealed = true;
      if (note) Object.assign(db.wrongnotes.find((w) => w.id === note.id) || {}, toNote(note));
      return correct;
    },
    /** 오늘 다시 풀 오답 (오래 기다린 것부터) */
    dueNotes(studentId) {
      const today = fmtDate(new Date());
      return Member.wrongNotes(studentId).filter((n) => n.reviewOn && n.reviewOn <= today).sort((a, b) => a.reviewOn.localeCompare(b.reviewOn));
    },
    async saveWrongNote(studentId, recordId, folder) {
      const row = await runOne(sb.from('wrong_notes').insert({ student_id: studentId, record_id: recordId, folder }), { 23505: '이미 오답노트에 저장된 문제예요.' });
      db.wrongnotes.push(toNote(row));
    },
    wrongNotes(studentId) {
      return db.wrongnotes.filter((w) => w.studentId === studentId)
        .map((w) => Object.assign({}, w, { record: Member.record(w.recordId) }))
        .filter((w) => w.record).sort((a, b) => b.createdAt - a.createdAt);
    },
    async moveWrongNote(id, folder) {
      await runOne(sb.from('wrong_notes').update({ folder }).eq('id', id));
      db.wrongnotes.find((x) => x.id === id).folder = folder;
    },
    async deleteWrongNote(id) {
      await runOne(sb.from('wrong_notes').delete().eq('id', id));
      db.wrongnotes = db.wrongnotes.filter((w) => w.id !== id);
    },
    folders(studentId) { return Array.from(new Set(['기본 폴더'].concat(db.folders, Member.wrongNotes(studentId).map((w) => w.folder)))); },
    async addFolder(studentId, name) {
      if (name === '전체' || Member.folders(studentId).includes(name)) throw new Error('이미 있는 폴더 이름이에요.');
      await run(sb.from('note_folders').insert({ student_id: studentId, name }), { 23505: '이미 있는 폴더예요.' });
      db.folders.push(name);
    },
    weekActivity(studentId) {
      const ws = startOfWeek();
      const days = Array.from({ length: 7 }, (_, i) => ws + i * DAY);
      const recs = db.records.filter((r) => r.studentId === studentId);
      const done = days.map((t) => recs.some((r) => r.createdAt >= t && r.createdAt < t + DAY));
      let streak = 0; let t = new Date(); t.setHours(0, 0, 0, 0); t = t.getTime();
      const on = (d) => recs.some((r) => r.createdAt >= d && r.createdAt < d + DAY);
      if (!on(t)) t -= DAY; // 오늘 아직 안 풀었어도 어제까지 이어 온 날은 센다
      while (recs.some((r) => r.createdAt >= t && r.createdAt < t + DAY)) { streak++; t -= DAY; }
      return { days, done, streak };
    },
  };

  // ======================================================================
  // 선생님 API
  // ======================================================================
  const Teacher = {
    me() { return teacher; },
    checkCode(code) { return accounts('check_code', { code }); },
    async signup(d) { await accounts('teacher_signup', d); await signIn(d.loginId, d.pw); await sync(true); await agree(); },
    logout: signOut, agree, changePassword, firstPassword,
    students() { return db.classList; },
    unassigned() { return db.unassigned; },
    /** → { created: [{ name, loginId, pw }], failed: [이름], reason } */
    async addStudents(names, consent) { const r = await accounts('create_students', { names, consent }); await sync(true); return r; },
    resetPassword(id) { return accounts('reset_password', { userId: id }); },
    /** 우리 반 전체 → [{ id, name, loginId, pw(없으면 null) }] */
    passwords() { return accounts('view_passwords'); },
    async setActive(id, active) { db.classList.find((s) => s.id === id).active = await run(sb.rpc('teacher_set_active', { p_id: id, p_active: active })); },
    async claim(ids) { const n = await run(sb.rpc('teacher_claim', { p_ids: ids })); await sync(true); return n; },
    async release(ids) { const n = await run(sb.rpc('teacher_release', { p_ids: ids })); await sync(true); return n; },
    /** 목록에는 문제 수(total)와 다 한 학생 수(done)만 있다 */
    homeworks() { return db.homeworks.filter((h) => h.kind === 'homework'); },
    /** 진단 평가. 학기 초 평가마다 짝이 되는 학기 말 평가(post, 없으면 null)를 붙인다 */
    tests() { return db.homeworks.filter((h) => h.kind === 'pre').map((h) => Object.assign({}, h, { post: db.homeworks.find((x) => x.preId === h.id) || null })); },
    /** 문제와 학생들의 답까지 받는다. 볼 때마다 새로 받아 방금 낸 답도 보인다 */
    async homework(id) {
      const [h, answers] = await Promise.all([run(sb.from('homeworks').select('*').eq('id', id).single()),
        run(sb.from('homework_answers').select('*').eq('homework_id', id).order('no'))]);
      return Object.assign(toHomework(h), { answers: answers.map((a) => ({ studentId: a.student_id, no: a.no, answer: a.answer, correct: a.is_correct })) });
    },
    /** 진단 평가 문제 만들기. d: { subject, topic } 또는 학기 말이면 { preId } → [{ area, question, steps, answer }] */
    makeTest(d) { return ai('test_make', d); },
    /** 한 문제만 바꾼다. mode: new | twin | steps → { question, steps, answer } */
    redoHomework(d) { return ai('homework_redo', d); },
    /** d: { subject, topic, count, difficulty } → [{ question, steps, answer }]. 아직 내지 않은 문제 */
    makeHomework(d) { return ai('homework_make', d); },
    async giveHomework(d) { await ai('homework_give', d); await sync(true).catch(console.error); },
    async deleteHomework(id) { await runOne(sb.from('homeworks').delete().eq('id', id)); db.homeworks = db.homeworks.filter((h) => h.id !== id && h.preId !== id); },
    async updateClass(grade, className) { await run(sb.rpc('teacher_update_class', { p_grade: grade, p_class: className })); await sync(true); },
  };

  /** 서버의 contract_ok 와 같은 기준 (표시용) */
  function contractOk(c) {
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    return c.status === 'active' && c.contractActive && (!c.start || c.start <= today) && (!c.end || c.end >= today);
  }

  // ======================================================================
  // 관리자 API
  // ======================================================================
  const Manager = {
    async login(id, pw) {
      await signIn(id, pw);
      await sync(true);
      if (!manager) throw new Error('관리자 계정이 아니에요.');
    },
    logout: signOut,
    me() { return manager; },
    changePassword,
    inviteRows() {
      return db.invites.map((i) => {
        const s = school(i.schoolId);
        return Object.assign({}, i, { school: s, cityName: city(s.cityCode).name, contractOk: contractOk(city(s.cityCode)), teachers: db.teachers.filter((t) => t.schoolId === s.id && t.active).length });
      }).sort((a, b) => a.cityName.localeCompare(b.cityName) || a.school.name.localeCompare(b.school.name));
    },
    async saveInvite(schoolId, d) {
      const row = await runOne(sb.from('school_invites').update({ teacher_limit: d.teacherLimit, is_active: d.active }).eq('school_id', schoolId));
      Object.assign(db.invites.find((i) => i.schoolId === schoolId), toInvite(row));
    },
    async renewInvite(schoolId) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
      const row = await runOne(sb.from('school_invites').update({ code }).eq('school_id', schoolId));
      Object.assign(db.invites.find((i) => i.schoolId === schoolId), toInvite(row));
    },
    teacherRows() {
      return db.teachers.map((t) => Object.assign({}, t, { school: school(t.schoolId), students: db.students.filter((s) => s.teacherId === t.id).length })).sort((a, b) => b.joinedAt - a.joinedAt);
    },
    async setTeacherActive(id, active) {
      const row = await runOne(sb.from('teachers').update({ is_active: active }).eq('user_id', id));
      Object.assign(db.teachers.find((t) => t.id === id), toTeacher(row));
    },
    resetPassword(id) { return accounts('reset_password', { userId: id }); },
    async deleteStudent(id) { await accounts('delete_student', { userId: id }); await sync(true); },
    limits() { return db.limits; },
    async saveLimits(d) {
      await runOne(sb.from('app_settings').update({ student_daily_limit: d.daily, students_per_teacher: d.perTeacher }).eq('id', true));
      db.limits = { daily: d.daily, perTeacher: d.perTeacher };
    },
    cities() { return db.cities; },

    schoolRows() {
      const ms = startOfMonth();
      return db.schools.map((s) => {
        const sts = db.students.filter((st) => st.schoolId === s.id);
        const used = usageOf((u) => u.schoolId === s.id && u.at >= ms);
        return Object.assign({}, s, { cityName: city(s.cityCode).name, students: sts.length, active: sts.filter((x) => x.lastLogin).length, monthUsage: used.length, agg: aggregate(used) });
      }).sort((a, b) => a.cityName.localeCompare(b.cityName) || a.name.localeCompare(b.name));
    },
    /** 나이스에서 학교 목록을 받아 반영 → { added, updated, missing: [학교명], total } */
    async syncSchools() {
      const { data } = await callFn('schools', {});
      await sync(true);
      return data;
    },
    /** 여러 학교의 한도를 한 번에. limit 0 = 무제한 → 바뀐 학교 수 */
    async saveLimitsFor(ids, limit) {
      const n = await run(sb.rpc('manager_set_limits', { p_ids: ids, p_limit: limit || null }));
      ids.forEach((id) => { school(id).limit = limit || 0; });
      return n;
    },
    /** logo: 이미지 data URL, 빈 값이면 앱 기본 로고로 되돌린다 */
    async saveCityLogo(code, logo) {
      const row = await runOne(sb.from('cities').update({ logo_url: logo || null }).eq('code', code));
      city(code).logo = row.logo_url || '';
    },
    /** 실적 보고서 숫자. from, to: 'YYYY-MM-DD' (끝날 포함) */
    cityReport(code, from, to) { return run(sb.rpc('manager_city_report', { p_city: code, p_from: from, p_to: to })); },
    /** 전국 지자체 → [{ sido, sigungu('전체'면 시·도 전체, 세종은 ''), schools, state, title, search }] */
    async regions() {
      // 검색어에 '전남광주통합특별시'는 넣지 않는다. '광주'를 찾을 때 전남까지 나오기 때문
      const list = (await all(() => sb.rpc('manager_regions').order('sido').order('sigungu'))).filter((r) => r.sido !== '재외한국학교');
      list.forEach((r) => { r.title = `${r.sido} ${r.sigungu}`.trim(); const s = shortSido(r.sido); r.search = `${r.sido.includes('(') ? '' : r.sido} ${s} ${SIDO_ALIAS[s] || ''} ${r.sigungu}`; });
      return list.sort((a, b) => a.sido.localeCompare(b.sido) || (b.sigungu === '전체') - (a.sigungu === '전체') || a.sigungu.localeCompare(b.sigungu));
    },
    /** 지자체 추가 → 등록된 학교 수. regions: 이름이 겹치는 지역을 가리는 데 쓴다 */
    async addRegion(r, regions, logo) {
      const whole = r.sigungu === '전체', same = regions.filter((x) => x.sigungu === r.sigungu).length > 1, short = shortSido(r.sido);
      const name = whole ? r.sido : !r.sigungu ? short : same || /구$/.test(r.sigungu) ? `${short} ${r.sigungu}` : r.sigungu;
      const base = romanize(r.sigungu && !whole ? r.sigungu.replace(/(..)[시군구]$/, '$1') : short) || 'region';
      const used = new Set(db.cities.map((c) => c.code));
      let code = base;
      if (used.has(code)) code = `${base}-${romanize(short)}`;
      for (let i = 2; used.has(code); i++) code = `${base}-${i}`;
      const n = await run(sb.rpc('manager_add_region', { p_sido: r.sido, p_sigungu: r.sigungu, p_code: code, p_name: name, p_logo: logo || '' }), { 23505: '이미 추가한 지자체예요.' });
      await sync(true);
      return { name, schools: n };
    },
    async toggleCity(code) {
      const c = city(code);
      const row = await runOne(sb.from('cities').update({ is_active: c.status !== 'active' }).eq('code', code));
      c.status = row.is_active ? 'active' : 'inactive'; return c.status;
    },
    async chargePoints(code, amount) {
      const bal = await run(sb.rpc('manager_charge_city', { p_city: code, p_amount: amount }));
      city(code).balance = bal;
      db.chargeLog.push({ code, amount, at: Date.now() });
      return bal;
    },
    async saveContract(code, d) {
      const a = await runOne(sb.from('city_accounts').update({
        monthly_amount: Number(d.monthly) || 0, contract_start: d.start || null, contract_end: d.end || null, contract_active: d.active === 'true',
      }).eq('city_code', code));
      Object.assign(city(code), { balance: a.balance, monthly: a.monthly_amount, start: a.contract_start || '', end: a.contract_end || '', contractActive: a.contract_active });
    },
    chargeLog(code) { return db.chargeLog.filter((l) => l.code === code); },

    dashboard() {
      const ms = startOfMonth();
      const monthUsage = usageOf((u) => u.at >= ms);
      const subj = Manager.subjectShare();
      const top = Object.entries(subj.counts).sort((a, b) => b[1] - a[1])[0];
      const since30 = Date.now() - 30 * DAY;
      const traffic = Array.from({ length: 30 }, (_, i) => {
        const t0 = new Date(Date.now() - (29 - i) * DAY); t0.setHours(0, 0, 0, 0);
        const s = t0.getTime();
        return { label: `${t0.getMonth() + 1}/${t0.getDate()}`, value: usageOf((u) => u.at >= s && u.at < s + DAY).length };
      });
      const burn = db.cities.map((c) => {
        const spent = usageOf((u) => u.at >= since30 && u.cityCode === c.code).reduce((a, u) => a + u.points, 0);
        const days = spent ? c.balance / (spent / 30) : null;
        const level = days == null || days >= 45 ? 'safe' : days < 14 ? 'danger' : 'warn';
        return { city: c, spent, days, level };
      });
      return {
        activeStudents: new Set(monthUsage.map((u) => u.studentId).filter(Boolean)).size,
        monthCount: monthUsage.length,
        unused: Manager.gapStudents().filter((g) => g.flags.includes('unused') || g.flags.includes('dropout')).length,
        topSubject: top ? { name: SUBJECTS[top[0]], pct: top[1] / subj.total * 100 } : null,
        cityCount: db.cities.length,
        activeContracts: db.cities.filter((c) => c.contractActive).length,
        totalBalance: db.cities.reduce((a, c) => a + c.balance, 0),
        monthSpent: monthUsage.reduce((a, u) => a + u.points, 0),
        traffic, burn,
        share: db.cities.map((c) => ({ label: c.name, value: c.balance })),
      };
    },
    cityStats() {
      const ms = startOfMonth();
      return db.cities.map((c) => Object.assign({
        city: c, students: db.students.filter((s) => school(s.schoolId).cityCode === c.code).length,
      }, aggregate(usageOf((u) => u.at >= ms && u.cityCode === c.code)))).sort((a, b) => b.points - a.points);
    },
    studentRows() {
      const ms = startOfMonth();
      return db.students.map((s) => {
        return Object.assign({ student: s, school: school(s.schoolId) }, aggregate(usageOf((u) => u.studentId === s.id && u.at >= ms)));
      }).sort((a, b) => b.total - a.total);
    },
    /** 학습공백 자동 탐지 */
    gapStudents() {
      const now = Date.now();
      return db.students.map((s) => {
        const mine = usageOf((u) => u.studentId === s.id);
        const u14 = mine.filter((u) => u.at >= now - 14 * DAY).length;
        const u30 = mine.filter((u) => u.at >= now - 30 * DAY).length;
        const ever = db.everUsed[s.id] || 0; // 가입 이후 전체 사용 횟수
        const flags = [];
        if (!ever) flags.push('unused');
        if (!s.lastLogin || s.lastLogin < now - 14 * DAY) flags.push('inactive14');
        if (ever && u14 === 0) flags.push('dropout');
        if (u30 <= 3) flags.push('low');
        return { student: s, school: school(s.schoolId), u14, u30, flags };
      }).filter((g) => g.flags.length);
    },
    studentDetail(id) {
      const s = student(id);
      const now = Date.now();
      const ws = startOfWeek(); const pws = ws - 7 * DAY;
      const ms = startOfMonth(); const pms = startOfMonth(new Date(ms - DAY));
      const q = (a, b) => usageOf((u) => u.studentId === s.id && u.at >= a && u.at < b).length;
      const recs = db.records.filter((r) => r.studentId === s.id && r.createdAt >= ms);
      const dist = {}; recs.forEach((r) => { dist[r.subject] = (dist[r.subject] || 0) + 1; });
      return {
        student: s, school: school(s.schoolId),
        weekQ: q(ws, now + DAY), prevWeekQ: q(pws, ws),
        monthQ: q(ms, now + DAY), prevMonthQ: q(pms, ms),
        dist, records: recs.sort((a, b) => b.createdAt - a.createdAt),
      };
    },
    subjectShare() {
      const ms = startOfMonth();
      const recs = db.records.filter((r) => r.createdAt >= ms);
      const counts = {}; recs.forEach((r) => { counts[r.subject] = (counts[r.subject] || 0) + 1; });
      return { counts, total: recs.length, records: recs };
    },
    settings() { return db.settings; },
    /** (기능, 모델) → 1건 예상 비용. calls 가 0 이면 기록이 없어 어림한 값이다 */
    async aiCosts() {
      const rows = await run(sb.rpc('manager_ai_costs'));
      return (feature, id) => {
        const m = MODELS.find((x) => x.id === id), r = rows.find((x) => x.feature === feature && x.model === id), t = TOKENS[feature];
        const input = r ? r.input_tokens : t[0], output = r ? r.output_tokens : t[id.includes('haiku') ? 1 : 2];
        return { input, output, calls: r ? r.calls : 0, ms: r ? r.ms : null, krw: (input * m.usd[0] + output * m.usd[1]) / 1e6 * KRW_PER_USD };
      };
    },
    /** patch: { solve: { price } | { model }, ... } */
    async saveFeatures(patch) {
      const rows = await Promise.all(Object.entries(patch).map(([k, v]) => runOne(sb.from('feature_settings').update(v).eq('feature', k))));
      rows.forEach((f) => { db.settings.prices[f.feature] = f.price; db.settings.models[f.feature] = f.model; });
    },
  };

  global.Store = {
    FEATURES, SUBJECTS, LEVELS, MODELS, KRW_PER_USD, DAY,
    load: () => db, sync, school, city, student,
    Member, Teacher, Manager,
    util: { fmtDate, fmtDateTime, daysAgo, startOfMonth, startOfWeek, num, esc, pad },
  };
})(window);
