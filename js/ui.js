/* ui.js — 공통 UI 헬퍼: 토스트, 모달, 확인창, 해시 라우터 */
(function (global) {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function toast(msg, isErr) {
    let box = document.getElementById('toast');
    if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast' + (isErr ? ' err' : '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  // 주소창·하단 바·키보드를 뺀, 실제로 보이는 영역을 재서 팝업 크기에 쓴다 (common.css의 .modal-back)
  const vv = global.visualViewport;
  function fitViewport() {
    if (vv.scale > 1.01) return; // 손가락으로 확대 중일 때는 그대로 둔다
    const st = document.documentElement.style;
    st.setProperty('--vv-top', `${vv.offsetTop}px`);
    st.setProperty('--vv-h', `${vv.height}px`);
  }
  if (vv) { fitViewport(); vv.addEventListener('resize', fitViewport); vv.addEventListener('scroll', fitViewport); }

  // 브라우저가 저장해 둔 예전 화면이면 새 버전으로 다시 연다. 화면을 고쳐 올릴 때 html의 app-version과 ?v= 숫자를 함께 올린다
  const VERSION = document.querySelector('meta[name="app-version"]').content;
  async function checkVersion() {
    if (location.protocol !== 'https:' || document.querySelector('.modal-back') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    try {
      const html = await (await fetch(`${location.pathname}?t=${Date.now()}`, { cache: 'no-store' })).text();
      const latest = (html.match(/name="app-version" content="(\d+)"/) || [])[1];
      if (!latest || Number(latest) <= Number(VERSION) || sessionStorage.getItem('aistudy_reload') === latest || document.querySelector('.modal-back')) return;
      sessionStorage.setItem('aistudy_reload', latest); // 같은 버전으로 반복해서 새로 열지 않게
      location.replace(`${location.pathname}?v=${latest}${location.hash}`);
    } catch (e) { /* 확인하지 못하면 지금 화면을 그대로 쓴다 */ }
  }
  checkVersion();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

  // ---------- 팝업 ----------
  const stack = []; // 열린 팝업. 마지막이 맨 위
  /** 맨 위 팝업만 누르고 Tab으로 갈 수 있게 한다 */
  function setInert() {
    document.getElementById('app').inert = stack.length > 0;
    stack.forEach((m, i) => { m.back.inert = i < stack.length - 1; });
    document.body.style.overflow = stack.length ? 'hidden' : '';
  }
  /** 이름표가 없는 입력칸에 이름을 붙인다. 이름표를 눌러도 입력칸으로 가고, 화면을 읽어 주는 기능도 이름을 읽는다 */
  let labelNo = 0;
  function nameInputs(root) {
    $$('.field', root).forEach((f) => {
      const l = $('label:not([for])', f), c = l && !$('input,select,textarea', l) && $('input:not([hidden]),select,textarea', f);
      if (c) { c.id = c.id || `in${++labelNo}`; l.htmlFor = c.id; }
    });
    $$('input,select,textarea', root).forEach((c) => { if (!c.labels.length && !c.getAttribute('aria-label')) c.setAttribute('aria-label', c.title || c.placeholder || c.name || '입력'); });
  }

  new MutationObserver(() => nameInputs(document)).observe(document.body, { childList: true, subtree: true });

  /**
   * 모달 열기. html: 내부 마크업(modal-h/b/f 포함). 반환: { el, close }
   * opts.locked: 바깥을 눌러도 닫히지 않는다. opts.keeps: 쓰던 내용을 따로 저장하므로 닫을 때 묻지 않는다
   */
  function modal(html, opts) {
    opts = opts || {};
    const back = document.createElement('div'), openedAt = Date.now(), opener = document.activeElement;
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal ${opts.size || ''}" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
    document.body.appendChild(back);
    const el = back.firstElementChild, h = $('h3', el);
    if (h) el.setAttribute('aria-label', h.textContent);
    const m = {
      el, back,
      close() {
        if (!stack.includes(m)) return;
        stack.splice(stack.indexOf(m), 1);
        back.remove(); setInert();
        if (opener && opener.isConnected && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
        if (opts.onClose) opts.onClose();
      },
      /** ✕, 취소: 처리 중이 아니면 바로 닫는다 */
      dismiss() {
        if ($('[data-busy]', el)) return toast('처리하고 있어요. 잠시만 기다려 주세요.');
        m.close();
      },
      /** 바깥 누르기, Esc, 뒤로 가기: 실수일 수 있으므로 쓰던 내용이 있으면 먼저 묻는다 */
      async leave() {
        const dirty = !opts.keeps && $$('textarea,form input', el).some((c) => !c.readOnly && !['checkbox', 'file'].includes(c.type) && c.value !== c.defaultValue);
        if (dirty && !$('[data-busy]', el) && !await confirmBox('창 닫기', '쓰던 내용이 사라져요. 닫을까요?', '닫기')) return;
        m.dismiss();
      },
    };
    stack.push(m); setInert();
    el.focus({ preventScroll: true });
    // 휴대폰의 뒤로 가기로 팝업을 닫을 수 있게 방문 기록을 한 칸 만든다
    if (!(history.state && history.state.modal)) { history.pushState({ modal: 1 }, ''); at = history.state; }
    // 빠르게 두 번 누르면 두 번째가 바깥을 누른 것이 되므로 잠깐 무시한다
    back.addEventListener('mousedown', (e) => { if (e.target === back && !opts.locked && Date.now() - openedAt > 500) m.leave(); });
    $$('[data-close]', back).forEach((b) => b.addEventListener('click', m.dismiss));
    m.locked = opts.locked;
    return m;
  }
  document.addEventListener('keydown', (e) => { const m = stack[stack.length - 1]; if (e.key === 'Escape' && m && !m.locked && !e.isComposing) m.leave(); });
  let at = history.state, href = location.href, skipping = false;
  window.addEventListener('hashchange', () => { // 주소가 바뀔 때 popstate를 보내지 않는 브라우저도 있다
    if (location.href === href) return;
    at = history.state; href = location.href;
    while (stack.length) stack[stack.length - 1].close();
  });
  window.addEventListener('popstate', () => {
    const was = at, moved = location.href !== href;
    at = history.state; href = location.href;
    if (stack.length && moved) { while (stack.length) stack[stack.length - 1].close(); return; } // 다른 화면으로 갔다
    if (stack.length) {
      stack[stack.length - 1].leave();
      if (stack.length && !(history.state && history.state.modal)) { history.pushState({ modal: 1 }, ''); at = history.state; } // 아직 열린 팝업이 있다
      return;
    }
    // 이미 닫힌 팝업이 남긴 칸은 건너뛴다. 다른 화면에서 돌아온 것이면 한 칸, 그 화면에 있었으면 앞 화면까지
    if (skipping) { skipping = false; return; }
    if (at && at.modal && moved) { skipping = true; history.back(); } else if (was && was.modal && !moved) history.back();
  });

  function confirmBox(title, msg, okLabel, danger) {
    return new Promise((resolve) => {
      const m = modal(`<div class="modal-h"><h3>${title}</h3></div>
        <div class="modal-b"><p style="color:var(--text-2)">${msg}</p></div>
        <div class="modal-f"><button class="btn btn-outline" data-x>취소</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${okLabel || '확인'}</button></div>`,
      { onClose: () => resolve(false) });
      $('[data-x]', m.el).onclick = () => m.close();
      $('[data-ok]', m.el).onclick = () => { resolve(true); m.close(); }; // close()가 onClose로 false를 보내므로 먼저 확정
    });
  }

  /** 해시 라우터: routes = { 'path': fn(params) }, 패턴 'subject/:code' 지원 */
  function router(routes, fallback, before) {
    let seq = 0;
    /** keep === true: 같은 화면을 다시 그린다. 보던 자리를 그대로 둔다 */
    async function run(keep) {
      keep = keep === true;
      const my = ++seq;
      const app = document.getElementById('app');
      if (!app.innerHTML) app.innerHTML = '<div class="loading" style="padding-top:30vh"><div class="spinner"></div><p>불러오는 중...</p></div>';
      try { await before(); } catch (e) {
        console.error(e);
        if (my !== seq) return;
        app.innerHTML = '<div class="empty" style="padding-top:30vh">데이터를 불러오지 못했어요.<br><br><button class="btn btn-primary">다시 시도</button></div>';
        app.querySelector('button').onclick = () => { app.innerHTML = ''; run(); };
        return;
      }
      if (my !== seq) return; // 기다리는 동안 다른 화면으로 이동함
      const path = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
      for (const pattern of Object.keys(routes)) {
        const pp = pattern.split('/'), ap = path.split('/');
        if (pp.length !== ap.length) continue;
        const params = {};
        if (pp.every((seg, i) => seg.startsWith(':') ? (params[seg.slice(1)] = ap[i], true) : seg === ap[i])) {
          const y = app.scrollTop;
          routes[pattern](params, keep); app.scrollTop = keep ? y : 0; return;
        }
      }
      fallback();
    }
    window.addEventListener('hashchange', () => run());
    return run;
  }

  function go(path) { if (location.hash === '#/' + path) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/' + path; }

  /** 저장 버튼 공통 처리: 중복 클릭 방지 + 실패 메시지 표시. 성공하면 true */
  async function busy(btn, fn, onErr) {
    if (btn.disabled) return false;
    btn.disabled = true; btn.dataset.busy = 1;
    try { await fn(); return true; } catch (e) { (onErr || ((m) => toast(m, true)))(e.message); return false; } finally { btn.disabled = false; delete btn.dataset.busy; }
  }

  function checkPw(pw) {
    if (!pw || pw.length < 8) return '비밀번호는 8자 이상이어야 해요.';
    const kinds = [/[a-zA-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(pw)).length;
    if (kinds < 2) return '영문/숫자/특수문자 중 2종류 이상 조합해 주세요.';
    return '';
  }
  /** 복사. 권한이 필요 없는 방식을 먼저 쓰고, 다 막혀 있으면 직접 복사할 수 있게 글을 띄운다. 복사했으면 true */
  async function copyText(text) {
    const t = document.createElement('textarea');
    t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* 아래 방법으로 */ }
    t.remove();
    if (!ok) try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* 아래 방법으로 */ }
    if (ok) return true;
    const m = modal('<div class="modal-h"><h3>길게 눌러 복사하세요</h3><button class="btn-icon" type="button" data-close>✕</button></div><div class="modal-b"><textarea class="textarea" rows="10" readonly></textarea></div>');
    const box = $('textarea', m.el); box.value = text; box.focus(); box.select();
    return false;
  }

  const TEACHER_SEES = '담임선생님이 볼 수 있으니, 다른 곳에서 쓰는 비밀번호는 쓰지 마세요.';
  /** 비밀번호 변경 창. change(현재, 새 비밀번호), student: 담임선생님이 볼 수 있다고 알린다 */
  function passwordModal(change, student) {
    const m = modal(`<div class="modal-h"><h3>비밀번호 변경</h3><button class="btn-icon" data-close>✕</button></div>
      <form class="modal-b" data-f novalidate><p class="hint" style="margin-bottom:14px">${student ? TEACHER_SEES : '변경하면 다른 기기에서는 로그아웃돼요.'}</p>
        <div class="field"><label>현재 비밀번호</label><input class="input" type="password" name="cur" autocomplete="current-password"></div>
        <div class="field"><label>새 비밀번호</label><input class="input" type="password" name="n1" placeholder="8자 이상, 영문/숫자/특수문자 중 2종류 이상" autocomplete="new-password"></div>
        <div class="field"><label>새 비밀번호 확인</label><input class="input" type="password" name="n2" autocomplete="new-password"></div>
        <div class="err" data-e></div>
        <button class="btn btn-primary btn-block" type="submit">비밀번호 변경하기</button></form>`);
    const err = (msg) => { $('[data-e]', m.el).textContent = msg; };
    $('[data-f]', m.el).onsubmit = (e) => {
      e.preventDefault(); const f = e.target;
      err(checkPw(f.n1.value) || (f.n1.value !== f.n2.value ? '새 비밀번호 확인이 일치하지 않아요.' : ''));
      if ($('[data-e]', m.el).textContent) return;
      busy($('button[type=submit]', f), async () => { await change(f.cur.value, f.n1.value); m.close(); toast('비밀번호를 변경했어요.'); }, err);
    };
  }

  /** 약관 동의 체크 */
  const AGREE = '<label class="agree"><input type="checkbox" id="agree" disabled><span><a href="terms.html" target="_blank">이용약관</a>과 <a href="privacy.html" target="_blank">개인정보처리방침</a>을 확인했고 동의해요<small>두 문서를 모두 열어 보면 체크할 수 있어요.</small></span></label>';
  /** 약관은 지금 화면 위에 띄운다. 새 탭으로 열면 앱 안 브라우저에서 입력하던 내용이 사라질 수 있다 */
  const LEGAL = 'a[href="terms.html"],a[href="privacy.html"]';
  async function openLegal(a) {
    const href = a.getAttribute('href'), box = a.closest('.agree');
    try {
      const res = await fetch(`${href}?v=${VERSION}`);
      if (!res.ok) throw new Error(res.status);
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html').querySelector('.legal');
      const title = doc.querySelector('h1');
      title.remove(); doc.querySelectorAll('.copyright,.legal-x').forEach((e) => e.remove());
      modal(`<div class="modal-h"><h3>${title.textContent}</h3><button class="btn-icon" type="button" data-close aria-label="닫기">✕</button></div>
        <div class="modal-b"><div class="legal">${doc.innerHTML}</div></div>
        <div class="modal-f"><button class="btn btn-primary btn-block" type="button" data-close>닫기</button></div>`, { size: 'lg' });
    } catch (e) { return toast('문서를 열지 못했어요. 다시 눌러 주세요.', true); }
    if (!box) return;
    a.classList.add('seen');
    if (box.querySelectorAll('a.seen').length === 2) { box.querySelector('input').disabled = false; const s = box.querySelector('small'); if (s) s.remove(); }
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest(LEGAL);
    if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openLegal(a); }
  });
  /** 첫 로그인 화면 (학생·선생님 공용): 아직 안 한 것만 묻는다. me: { mustChange, agreed }, api: { firstPassword, agree } */
  function firstLogin(name, me, api, done, logout, student) {
    document.getElementById('app').innerHTML = `
      <div class="auth"><form class="auth-card" id="f" novalidate>
        <h1>${name}님, 반가워요</h1>
        <p class="sub">${me.mustChange ? '앞으로 사용할 비밀번호를 정해 주세요' : '시작하기 전에 확인해 주세요'}</p>
        ${me.mustChange ? `<div class="field"><label for="n1">새 비밀번호</label><input class="input" type="password" id="n1" placeholder="영문과 숫자를 섞어 8자 이상" autocomplete="new-password">${student ? `<span class="hint">${TEACHER_SEES}</span>` : ''}</div>
        <div class="field"><label for="n2">한 번 더 입력</label><input class="input" type="password" id="n2" autocomplete="new-password"></div>` : ''}
        ${me.agreed ? '' : AGREE}
        <div class="err" id="e"></div>
        <button class="btn btn-grad btn-block" type="submit">시작하기</button>
        <p class="foot" style="margin-top:16px"><a href="#" id="out">로그아웃</a></p>
      </form>${COPYRIGHT}</div>`;
    const err = (msg) => { $('#e').textContent = msg; };
    $('#out').onclick = (e) => { e.preventDefault(); logout(); };
    $('#f').onsubmit = (e) => {
      e.preventDefault();
      const a = me.mustChange ? $('#n1').value : '';
      err((me.mustChange && (checkPw(a) || (a !== $('#n2').value ? '두 비밀번호가 서로 달라요.' : ''))) || (!me.agreed && !$('#agree').checked ? '이용약관과 개인정보처리방침에 동의해 주세요.' : ''));
      if ($('#e').textContent) return;
      busy($('#f button[type=submit]'), async () => {
        if (!me.agreed) await api.agree();
        if (me.mustChange) { await api.firstPassword(a); toast('비밀번호를 저장했어요.'); }
        done();
      }, err);
    };
  }

  function readFileAsDataURL(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  /** 이미지 축소(로컬 저장 용량 절약) */
  function shrinkImage(dataUrl, max) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, (max || 900) / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => rej(new Error('사진을 읽지 못했어요. 다른 사진을 골라 주세요.'));
      img.src = dataUrl;
    });
  }

  /** 지자체 로고 파일 → 저장할 이미지. 투명한 배경을 살리려고 PNG로 줄이고, 너무 크면 흰 배경 JPG로 바꾼다 */
  async function readLogo(file) {
    if (!/^image\/(png|jpe?g)$/.test(file.type)) throw new Error('JPG, PNG 파일만 올릴 수 있어요.');
    if (file.size > 10 * 1024 * 1024) throw new Error('10MB 이하 이미지만 올릴 수 있어요.');
    const img = new Image();
    img.src = await readFileAsDataURL(file);
    try { await img.decode(); } catch (e) { throw new Error('이미지를 읽지 못했어요. 다른 파일을 골라 주세요.'); }
    const k = Math.min(1, 400 / img.width, 160 / img.height), c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    x.drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png');
    if (png.length < 150000) return png;
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }
  /** 왼쪽 위 로고: 지자체 로고가 있으면 그것을, 없으면 앱 로고를 보여준다 */
  const brandLogo = (city) => city && city.logo ? `<img class="city-logo" src="${Store.util.esc(city.logo)}" alt="${Store.util.esc(city.name)}">` : '<span class="logo">🤖</span>';

  /** 모든 화면 하단의 회사 로고와 저작권 문구 */
  const COPYRIGHT = `<div class="copyright"><img src="img/uri.png" alt="URI" width="567" height="183"><span>© ${new Date().getFullYear()} URI Co., Ltd. All rights reserved.</span><nav><a href="terms.html" target="_blank">이용약관</a><a href="privacy.html" target="_blank"><b>개인정보처리방침</b></a></nav></div>`;

  /** 영역별 점수. groups: [{ area, scores: [{ label, right, total }] }] */
  const score = (right, total) => (total ? Math.round(right / total * 100) : 0);
  function areaScores(sets) {
    const areas = [...new Set(sets.flatMap((s) => s.items.map((x) => x.area)).filter(Boolean))];
    return areas.map((a) => `<div class="area"><b>${Store.util.esc(a)}</b>${sets.map((s) => {
      const v = s.items.filter((x) => x.area === a), n = score(v.filter((x) => x.correct).length, v.length);
      return v.length ? `<div class="bar-row"><small>${s.label}</small><span class="bar"><i style="width:${n}%"></i></span><em>${n}점</em></div>` : '';
    }).join('')}</div>`).join('');
  }
  window.addEventListener('login-wait', () => toast('접속하는 사람이 많아 순서를 기다리고 있어요. 화면을 닫지 마세요.'));
  global.UI = { score, areaScores, AGREE, COPYRIGHT, readLogo, brandLogo, VERSION, $, $$, toast, modal, confirmBox, router, go, busy, readFileAsDataURL, shrinkImage, checkPw, passwordModal, firstLogin, copyText };
})(window);
