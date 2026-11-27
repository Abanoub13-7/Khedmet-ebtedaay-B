/* خدمة ابتدائي ب — حساب نقاط المسابقات (contest-service.js)
 * المسابقة تُخزَّن داخل settings.contests (مصفوفة)، فتدخل في الحفظ والنسخ الاحتياطي بدون مخزن جديد.
 * النقاط = نقاط الحضور (تلقائية من سجلات الاجتماعات في الفترة) + بونص الالتزام + درجات الاختبارات المُدخلة. */
(function (root) {
  'use strict';
  const DEFAULT_RULES = { present: 10, excused: 3, streakN: 4, streakBonus: 5 };
  const DEFAULT_EXAM = { max: 10, points: 30 };
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : d; };
  const r1 = n => Math.round(n * 10) / 10;
  const todayLocal = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  const uid = p => p + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

  function list(state) { const s = state.settings = state.settings || {}; if (!Array.isArray(s.contests)) s.contests = []; return s.contests; }
  function create(o) {
    return { id: uid('C'), name: String(o.name || '').trim(), from: o.from, to: o.to, createdAt: new Date().toISOString(),
      rules: { ...DEFAULT_RULES }, prizes: ['', '', ''], exams: [], scores: {} };
  }
  function normalize(c) {
    c.rules = { ...DEFAULT_RULES, ...(c.rules || {}) }; c.prizes = Array.isArray(c.prizes) ? c.prizes.slice(0, 3) : ['', '', '']; while (c.prizes.length < 3) c.prizes.push('');
    c.exams = Array.isArray(c.exams) ? c.exams : []; c.scores = c.scores && typeof c.scores === 'object' ? c.scores : {}; return c;
  }
  function validateRange(from, to) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '')) return 'اكتب تاريخ البداية والنهاية.';
    if (to < from) return 'تاريخ النهاية لازم يكون بعد البداية أو نفس اليوم.'; return null;
  }
  function status(c, today) { today = today || todayLocal(); return today < c.from ? 'upcoming' : today > c.to ? 'ended' : 'active'; }
  function heldMeetings(c, st) {
    return st.meetings.filter(m => m.date >= c.from && m.date <= c.to && KTMeeting.recordsOf(m, st).size > 0).sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')) || String(a.id).localeCompare(String(b.id)));
  }
  function examPoints(ex, score) { if (score == null || score === '') return 0; const mx = num(ex.max, DEFAULT_EXAM.max) || 1; return r1(Math.min(Number(score), mx) / mx * num(ex.points, DEFAULT_EXAM.points)); }

  function compute(c, st) {
    normalize(c); const R = c.rules, meetings = heldMeetings(c, st);
    const studs = st.students.filter(s => s.active !== false);
    const byId = new Map(studs.map(s => [s.id, { student: s, att: 0, bonus: 0, exam: 0, presentCount: 0, excusedCount: 0, heldCount: 0, streak: 0, bestStreak: 0, examsTaken: 0 }]));
    meetings.forEach(m => {
      const rec = KTMeeting.recordsOf(m, st), exp = new Set(KTMeeting.expectedStudents(m, st).map(x => x.id));
      byId.forEach((row, id) => {
        if (!exp.has(id) && !rec.has(id)) return; row.heldCount++;
        const v = rec.get(id);
        if (v === 'present') {
          row.presentCount++; row.att += num(R.present, 0); row.streak++; row.bestStreak = Math.max(row.bestStreak, row.streak);
          if (num(R.streakN, 0) > 0 && row.streak % num(R.streakN, 0) === 0) row.bonus += num(R.streakBonus, 0);
        } else { if (v === 'excused') { row.excusedCount++; row.att += num(R.excused, 0); } row.streak = 0; }
      });
    });
    c.exams.forEach(ex => { const sc = c.scores[ex.id] || {}; byId.forEach((row, id) => { if (sc[id] != null && sc[id] !== '') { row.exam += examPoints(ex, sc[id]); row.examsTaken++; } }); });
    const rows = [...byId.values()].map(r => ({ ...r, att: r1(r.att), bonus: r1(r.bonus), exam: r1(r.exam), total: r1(r.att + r.bonus + r.exam) }));
    rows.sort((a, b) => b.total - a.total || b.presentCount - a.presentCount || String(a.student.name).localeCompare(String(b.student.name), 'ar'));
    rows.forEach((r, i) => { const p = rows[i - 1]; r.rank = p && p.total === r.total && p.presentCount === r.presentCount ? p.rank : i + 1; });
    return { rows, meetings: meetings.length, maxPoints: r1(meetings.length * num(R.present, 0) + (num(R.streakN, 0) > 0 ? Math.floor(meetings.length / num(R.streakN, 0)) * num(R.streakBonus, 0) : 0) + c.exams.reduce((s, e) => s + num(e.points, 0), 0)) };
  }
  root.KTContest = { DEFAULT_RULES, DEFAULT_EXAM, list, create, normalize, validateRange, status, compute, examPoints, heldMeetings, todayLocal, uid, num };
})(window);
