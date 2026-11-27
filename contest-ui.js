/* خدمة ابتدائي ب — صفحة المسابقات (contest-ui.js): قائمة المسابقات، لوحة الترتيب والجوائز، الاختبارات والدرجات، القواعد. */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id), C = () => root.KTContest;
  const S = { mode: 'list', cid: null, tab: 'rank', exam: null };
  const st = () => KTData.state;
  const contests = () => C().list(st());
  const cur = () => contests().find(c => c.id === S.cid);
  const fmt = n => (Math.round(n * 10) / 10).toLocaleString('en-US');
  const dmy = d => { const p = String(d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; };
  const initial = s => (root.KTFace && root.KTFace.photoImg(s)) || esc(String(s.name || '').trim().slice(0, 1) || '؟');
  const STAT = { upcoming: ['لسه ما بدأتش', 'chip'], active: ['شغالة دلوقتي', 'chip green'], ended: ['انتهت', 'chip orange'] };
  const CUP = '<svg viewBox="0 0 64 64" width="58" height="58" aria-hidden="true" focusable="false"><path d="M18 8h28v16a14 14 0 0 1-28 0z" fill="#fff"/><path d="M18 12H8v6a10 10 0 0 0 11 10M46 12h10v6a10 10 0 0 1-11 10" fill="none" stroke="#C9973A" stroke-width="4" stroke-linecap="round"/><rect x="28" y="38" width="8" height="10" fill="#C9973A"/><rect x="20" y="48" width="24" height="7" rx="3" fill="#C9973A"/><path d="M32 13l2.6 5.2 5.7.8-4.1 4 1 5.7-5.2-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="#C9973A"/></svg>';
  async function persist(msg) { const ok = await trySave(); if (!ok) { toast('تعذر الحفظ، حاول تاني'); return false; } if (msg) toast(msg); return true; }

  /* ---------- الأجزاء ---------- */
  function hero(title, sub, extra) {
    return `<section class="ct-hero"><div class="ct-glow g1" aria-hidden="true"></div><div class="ct-glow g2" aria-hidden="true"></div><div class="ct-cup" aria-hidden="true">${CUP}</div><span class="ct-eyebrow">منافسة بين المخدومين</span><h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}${extra || ''}</section>`;
  }
  function renderList() {
    const all = contests().slice().sort((a, b) => String(b.from).localeCompare(String(a.from)));
    const cards = all.map((c, i) => {
      C().normalize(c); const r = C().compute(c, st()), s = STAT[C().status(c)], top = r.rows[0] && r.rows[0].total > 0 ? r.rows[0] : null;
      return `<button type="button" class="ct-card" data-act="open" data-id="${esc(c.id)}" style="--i:${i}"><span class="ct-card-ico" aria-hidden="true">${CUP}</span><span class="ct-card-main"><strong>${esc(c.name)}</strong><small>${dmy(c.from)} إلى ${dmy(c.to)}</small><small>اجتماعات محسوبة: ${r.meetings}</small>${top ? `<small class="ct-lead">المتصدر: <b>${esc(top.student.name)}</b> (${fmt(top.total)} نقطة)</small>` : '<small class="ct-lead">لسه مفيش نقط</small>'}</span><span class="${s[1]}">${s[0]}</span></button>`;
    }).join('');
    $('contestsRoot').innerHTML = hero('المسابقات', 'نقط المخدومين بتتحسب من الحضور تلقائي، زائد درجات الاختبارات اللي بتدخلها. الأول والتاني والتالت ليهم جوايز.',
      '<div class="ct-hero-actions"><button type="button" class="primary-btn ct-new" data-act="new">مسابقة جديدة</button></div>') +
      (cards ? `<div class="ct-list">${cards}</div>` : '<div class="panel empty-hint ct-empty">مفيش مسابقات لسه. دوس «مسابقة جديدة»، حدد الاسم والفترة، وبعدين ضيف الاختبارات والجوايز.</div>');
  }
  function podium(rows, prizes) {
    const top = rows.filter(r => r.total > 0 && r.rank <= 3);
    if (!top.length) return '<div class="panel empty-hint">لسه ما فيش نقط. هتظهر هنا لما تتسجل حضور في الفترة أو تدخل درجات.</div>';
    const order = [2, 1, 3].map(n => top.find(r => r.rank === n)).filter(Boolean);
    return `<div class="ct-podium">${order.map(r => `<div class="ct-pod p${r.rank}" style="--h:${r.rank === 1 ? 128 : r.rank === 2 ? 100 : 84}px"><div class="ct-pav">${initial(r.student)}<span class="ct-crown">${r.rank}</span></div><strong>${esc(String(r.student.name).trim().split(/\s+/).slice(0, 2).join(' '))}</strong><span class="ct-pts">${fmt(r.total)} نقطة</span><div class="ct-bar"><b>${r.rank}</b></div>${prizes[r.rank - 1] ? `<small class="ct-prize">${esc(prizes[r.rank - 1])}</small>` : ''}</div>`).join('')}</div>`;
  }
  function rankTab(c, res) {
    const lead = res.rows[0] ? res.rows[0].total : 0;
    const rows = res.rows.map((r, i) => `<article class="ct-row ${r.rank <= 3 && r.total > 0 ? 'top' : ''}" style="--i:${Math.min(i, 14)}"><span class="ct-rk">${r.rank}</span><span class="ct-av" aria-hidden="true">${initial(r.student)}</span><div class="ct-who"><strong>${esc(r.student.name)}</strong><small>${esc(r.student.grade || '')}${r.heldCount ? ` · حضر ${r.presentCount} من ${r.heldCount}` : ''}</small><span class="ct-meter"><i style="--w:${lead ? Math.round(r.total / lead * 100) : 0}%"></i></span><span class="ct-parts"><em>حضور ${fmt(r.att)}</em>${r.bonus ? `<em>التزام ${fmt(r.bonus)}</em>` : ''}${r.exam ? `<em>اختبارات ${fmt(r.exam)}</em>` : ''}</span></div><span class="ct-total"><b>${fmt(r.total)}</b><small>نقطة</small></span></article>`).join('');
    return podium(res.rows, c.prizes) + `<div class="ct-listhead"><h4>الترتيب الكامل</h4><span class="chip gold">${res.rows.length}</span></div><div class="ct-rows">${rows || '<div class="empty-hint">مفيش مخدومين نشطين.</div>'}</div>`;
  }
  function badgesTab(c, res) {
    const CE = root.KTContestCert, aw = CE.awards(c, res), winners = res.rows.filter(r => r.rank <= 3 && r.total > 0).slice(0, 9);
    const cards = aw.map(a => `<article class="ct-award t-${a.tone}"><div class="ct-badge">${CE.badgeSvg(a, 76)}</div><div class="ct-awb"><strong>${esc(a.title)}</strong><small>${esc(a.desc)}</small><div class="ct-holders">${a.holders.map(h => `<span>${esc(String(h.name).trim())}</span>`).join('')}</div></div></article>`).join('');
    const certs = winners.length ? `<div class="ct-certhead"><div><h4>شهادات التقدير</h4><small>شهادة PDF لكل واحد من الأوائل، جاهزة للطباعة A4</small></div><button type="button" class="primary-btn" data-act="cert-all">كل الشهادات (${winners.length})</button></div><div class="ct-certs">${winners.map(r => `<div class="ct-cert r${Math.min(3, r.rank)}"><span class="ct-rk">${r.rank}</span><div class="ct-who"><strong>${esc(r.student.name)}</strong><small>${fmt(r.total)} نقطة</small></div><button type="button" class="soft-btn" data-act="cert-one" data-id="${esc(r.student.id)}">شهادة</button></div>`).join('')}</div>` : '<div class="panel empty-hint">الشهادات هتظهر لما يبقى فيه نقط ومراكز أولى.</div>';
    return `<div class="ct-listhead"><h4>الشارات</h4><span class="chip gold">${aw.length}</span></div><div class="ct-awards">${cards || '<div class="empty-hint">لسه مفيش شارات.</div>'}</div>` + certs;
  }
  function examsTab(c) {
    const act = st().students.filter(s => s.active !== false).length;
    const items = c.exams.map((e, i) => { const sc = c.scores[e.id] || {}, n = Object.keys(sc).filter(k => sc[k] !== '' && sc[k] != null).length;
      return `<article class="ct-exam" style="--i:${i}"><div class="ct-exam-main"><strong>${esc(e.name)}</strong><small>من ${fmt(e.max)} درجة · قيمته ${fmt(e.points)} نقطة${e.date ? ' · ' + dmy(e.date) : ''}</small><small>درجات مُدخلة: ${n} من ${act}</small></div><div class="ct-exam-act"><button type="button" class="primary-btn" data-act="scores" data-id="${esc(e.id)}">إدخال الدرجات</button><button type="button" class="mini-btn" data-act="edit-exam" data-id="${esc(e.id)}">تعديل</button><button type="button" class="mini-btn" data-act="del-exam" data-id="${esc(e.id)}">حذف</button></div></article>`; }).join('');
    return `<div class="ct-listhead"><h4>الاختبارات</h4><button type="button" class="soft-btn" data-act="add-exam">إضافة اختبار</button></div><p class="muted small">كل اختبار ليه درجة كاملة وعدد نقط. درجة المخدوم بتتحول لنقط بالنسبة (مثلا 8 من 10 في اختبار قيمته 30 نقطة = 24 نقطة).</p>` + (items || '<div class="panel empty-hint">مفيش اختبارات لسه. دوس «إضافة اختبار» (مثلا: اختبار الإنجيل الأول).</div>');
  }
  function rulesTab(c) {
    const R = c.rules, row = (k, v) => `<div class="ct-rule"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="ct-listhead"><h4>نظام النقط</h4><button type="button" class="soft-btn" data-act="edit-rules">تعديل</button></div><div class="panel ct-rules">${row('الحضور', fmt(R.present) + ' نقطة لكل اجتماع')}${row('الاعتذار', fmt(R.excused) + ' نقطة')}${R.streakN > 0 ? row('بونص الالتزام', fmt(R.streakBonus) + ' نقطة كل ' + fmt(R.streakN) + ' اجتماعات حضور ورا بعض') : row('بونص الالتزام', 'متوقف')}${row('الغياب', '0 نقطة')}</div>
      <div class="ct-listhead"><h4>الجوايز</h4><button type="button" class="soft-btn" data-act="edit-prizes">تعديل</button></div><div class="panel ct-rules">${[0, 1, 2].map(i => row('المركز ' + ['الأول', 'التاني', 'التالت'][i], c.prizes[i] ? esc(c.prizes[i]) : '<span class="muted">لم تتحدد</span>')).join('')}</div>
      <div class="ct-listhead"><h4>بيانات المسابقة</h4><button type="button" class="soft-btn" data-act="edit-info">تعديل</button></div><div class="panel ct-rules">${row('الاسم', esc(c.name))}${row('الفترة', dmy(c.from) + ' إلى ' + dmy(c.to))}</div>
      <p class="muted small">النقط بتتحسب من الاجتماعات اللي اتسجل فيها حضور فعلا داخل الفترة. تغيير النظام بيعيد حساب كل النقط فورا.</p>
      <button type="button" class="danger-btn ct-del" data-act="del">حذف المسابقة</button>`;
  }
  function renderDetail() {
    const c = cur(); if (!c) { S.mode = 'list'; return renderList(); } C().normalize(c);
    const res = C().compute(c, st()), s = STAT[C().status(c)];
    const stats = `<div class="ct-hstats"><span class="op-pill"><b>${res.rows.length}</b> متسابق</span><span class="op-pill"><b>${res.meetings}</b> اجتماع</span><span class="op-pill"><b>${c.exams.length}</b> اختبار</span><span class="${s[1]}">${s[0]}</span></div>`;
    const tabs = [['rank', 'الترتيب'], ['badges', 'الشارات'], ['exams', 'الاختبارات'], ['rules', 'النظام والجوايز']].map(t => `<button type="button" class="tab ${S.tab === t[0] ? 'active' : ''}" data-act="tab" data-id="${t[0]}">${t[1]}</button>`).join('');
    $('contestsRoot').innerHTML = `<button type="button" class="ct-back" data-act="back">رجوع للمسابقات</button>` + hero(c.name, dmy(c.from) + ' إلى ' + dmy(c.to), stats) + `<div class="tabs ct-tabs">${tabs}</div><div class="ct-body">${S.tab === 'exams' ? examsTab(c) : S.tab === 'badges' ? badgesTab(c, res) : S.tab === 'rules' ? rulesTab(c) : rankTab(c, res)}</div>`;
  }
  function renderScores() {
    const c = cur(), ex = c && c.exams.find(e => e.id === S.exam); if (!ex) { S.mode = 'detail'; return renderDetail(); }
    const sc = c.scores[ex.id] || {}, studs = st().students.filter(s => s.active !== false).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    $('contestsRoot').innerHTML = `<button type="button" class="ct-back" data-act="back-exams">رجوع للاختبارات</button>` + hero(ex.name, 'اكتب درجة كل مخدوم من ' + fmt(ex.max) + '. سيب الخانة فاضية لو ما امتحنش.') +
      `<div class="panel"><div class="ct-sc-list">${studs.map((s, i) => `<label class="ct-sc" style="--i:${Math.min(i, 14)}"><span class="ct-av" aria-hidden="true">${initial(s)}</span><span class="ct-who"><strong>${esc(s.name)}</strong><small>${esc(s.grade || '')}</small></span><input type="number" inputmode="decimal" min="0" max="${ex.max}" step="any" data-sid="${esc(s.id)}" value="${sc[s.id] == null ? '' : esc(sc[s.id])}" aria-label="درجة ${esc(s.name)}"><span class="ct-of">/ ${fmt(ex.max)}</span></label>`).join('')}</div><div class="ct-savebar"><button type="button" class="primary-btn" data-act="save-scores">حفظ الدرجات</button></div></div>`;
  }
  function render() { if (!$('contestsRoot')) return; (S.mode === 'scores' ? renderScores : S.mode === 'detail' ? renderDetail : renderList)(); }

  /* ---------- الإجراءات ---------- */
  const numField = (name, label, value, hint) => ({ name, label, value: String(value), inputMode: 'decimal', hint, required: true });
  async function newContest() {
    const t = C().todayLocal(); const d = new Date(); d.setDate(d.getDate() + 28); const e = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const v = await askForm({ title: 'مسابقة جديدة', message: 'الاسم والفترة. النقط بتتحسب من الحضور داخل الفترة دي.', okText: 'إنشاء', fields: [{ name: 'name', label: 'اسم المسابقة', required: true, maxLength: 60, placeholder: 'مثلا: مسابقة الصوم الكبير' }, { name: 'from', label: 'من تاريخ', type: 'date', value: t, required: true }, { name: 'to', label: 'إلى تاريخ', type: 'date', value: e, required: true }], validate: x => C().validateRange(x.from, x.to) });
    if (!v) return; const c = C().create(v); contests().push(c); S.cid = c.id; S.mode = 'detail'; S.tab = 'rank';
    if (await persist('اتعملت المسابقة')) render(); else { contests().pop(); S.mode = 'list'; render(); }
  }
  async function editInfo(c) {
    const v = await askForm({ title: 'بيانات المسابقة', okText: 'حفظ', fields: [{ name: 'name', label: 'اسم المسابقة', value: c.name, required: true, maxLength: 60 }, { name: 'from', label: 'من تاريخ', type: 'date', value: c.from, required: true }, { name: 'to', label: 'إلى تاريخ', type: 'date', value: c.to, required: true }], validate: x => C().validateRange(x.from, x.to) });
    if (!v) return; Object.assign(c, { name: v.name, from: v.from, to: v.to }); await persist('اتحفظ'); render();
  }
  async function editRules(c) {
    const R = c.rules;
    const v = await askForm({ title: 'نظام النقط', okText: 'حفظ', fields: [numField('present', 'نقط الحضور لكل اجتماع', R.present), numField('excused', 'نقط الاعتذار', R.excused), numField('streakN', 'بونص الالتزام: كل كام اجتماع ورا بعض (0 = بدون بونص)', R.streakN), numField('streakBonus', 'نقط البونص', R.streakBonus)],
      validate: x => ['present', 'excused', 'streakN', 'streakBonus'].some(k => !(Number(x[k]) >= 0)) ? 'اكتب أرقام صحيحة (صفر أو أكتر).' : null });
    if (!v) return; ['present', 'excused', 'streakN', 'streakBonus'].forEach(k => { R[k] = Number(v[k]); }); R.streakN = Math.floor(R.streakN); await persist('اتحفظ النظام'); render();
  }
  async function editPrizes(c) {
    const v = await askForm({ title: 'الجوايز', okText: 'حفظ', fields: ['الأول', 'التاني', 'التالت'].map((n, i) => ({ name: 'p' + i, label: 'جايزة المركز ' + n, value: c.prizes[i] || '', maxLength: 60 })) });
    if (!v) return; c.prizes = [v.p0, v.p1, v.p2]; await persist('اتحفظت الجوايز'); render();
  }
  async function examForm(c, ex) {
    const v = await askForm({ title: ex ? 'تعديل الاختبار' : 'اختبار جديد', okText: 'حفظ', fields: [{ name: 'name', label: 'اسم الاختبار', value: ex ? ex.name : '', required: true, maxLength: 60, placeholder: 'مثلا: اختبار إنجيل مرقس' }, numField('max', 'الدرجة الكاملة', ex ? ex.max : C().DEFAULT_EXAM.max), numField('points', 'قيمة الاختبار بالنقط', ex ? ex.points : C().DEFAULT_EXAM.points, 'أقصى نقط ممكن ياخدها المخدوم من الاختبار ده'), { name: 'date', label: 'التاريخ (اختياري)', type: 'date', value: ex ? ex.date || '' : '' }],
      validate: x => !(Number(x.max) > 0) ? 'الدرجة الكاملة لازم تكون أكبر من صفر.' : !(Number(x.points) >= 0) ? 'قيمة النقط لازم تكون صفر أو أكتر.' : null });
    if (!v) return; const o = { name: v.name, max: Number(v.max), points: Number(v.points), date: v.date || '' };
    if (ex) Object.assign(ex, o); else c.exams.push({ id: C().uid('E'), ...o });
    await persist('اتحفظ الاختبار'); render();
  }
  async function saveScores(c, ex) {
    const out = {}, bad = [];
    document.querySelectorAll('#contestsRoot [data-sid]').forEach(i => { const raw = i.value.trim(); if (raw === '') return; const n = Number(raw.replace(',', '.')); if (!(n >= 0) || n > ex.max) bad.push(i); else out[i.dataset.sid] = n; });
    if (bad.length) { bad[0].focus(); toast('في درجة غلط: لازم تكون من صفر لـ ' + fmt(ex.max)); return; }
    const old = c.scores[ex.id]; c.scores[ex.id] = out;
    if (await persist('اتحفظت الدرجات (' + Object.keys(out).length + ')')) { S.mode = 'detail'; S.tab = 'exams'; render(); } else c.scores[ex.id] = old;
  }
  async function onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b || !$('contestsRoot').contains(b)) return; const a = b.dataset.act, id = b.dataset.id, c = cur();
    if (a === 'new') return newContest();
    if (a === 'open') { S.cid = id; S.mode = 'detail'; S.tab = 'rank'; return render(); }
    if (a === 'back') { S.mode = 'list'; return render(); }
    if (a === 'back-exams') { S.mode = 'detail'; S.tab = 'exams'; return render(); }
    if (a === 'tab') { S.tab = id; return render(); }
    if (!c) return;
    if (a === 'edit-info') return editInfo(c); if (a === 'edit-rules') return editRules(c); if (a === 'edit-prizes') return editPrizes(c);
    if (a === 'cert-all' || a === 'cert-one') { const res = C().compute(c, st()); return root.KTMeetingsUI.showPdfPreview(a === 'cert-all' ? 'شهادات تقدير: ' + c.name : 'شهادة تقدير', () => root.KTContestCert.certificates(c, res, a === 'cert-one' ? [id] : undefined)); }
    if (a === 'add-exam') return examForm(c, null);
    if (a === 'edit-exam') return examForm(c, c.exams.find(x => x.id === id));
    if (a === 'scores') { S.exam = id; S.mode = 'scores'; return render(); }
    if (a === 'save-scores') return saveScores(c, c.exams.find(x => x.id === S.exam));
    if (a === 'del-exam') { const ex = c.exams.find(x => x.id === id); if (ex && await askDialog({ title: 'حذف الاختبار', message: 'هيتحذف «' + ex.name + '» وكل درجاته، والنقط هتتعدل.', okText: 'حذف', cancelText: 'إلغاء', danger: true })) { c.exams = c.exams.filter(x => x.id !== id); delete c.scores[id]; await persist('اتحذف الاختبار'); render(); } return; }
    if (a === 'del') { if (await askDialog({ title: 'حذف المسابقة', message: 'هتتحذف «' + c.name + '» بكل اختباراتها ودرجاتها. بيانات الحضور نفسها ما بتتأثرش.', okText: 'حذف المسابقة', cancelText: 'إلغاء', danger: true })) { const i = contests().indexOf(c); contests().splice(i, 1); S.mode = 'list'; await persist('اتحذفت المسابقة'); render(); } }
  }
  function init() { const r = $('contestsRoot'); if (r) r.addEventListener('click', onClick); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  root.KTContestUI = { render, _state: S };
})(window);
