'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useDB, currentUser, CASE_TYPES, doctorProfile, doctorNeedsType, userById, caseById,
  canCancel, fmtDate, uid,
  type CaseType, type Appointment,
} from '@/lib/store';

type Tab = 'reqs' | 'cases' | 'slots' | 'appts';

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: 'في انتظار قبول الطالب', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  confirmed: { text: 'مؤكد', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  completed: { text: 'تم العلاج', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  cancelled: { text: 'ملغي', cls: 'bg-red-50 text-red-600 border-red-200' },
  'no-show': { text: 'الطالب غاب', cls: 'bg-red-50 text-red-600 border-red-200' },
};

export default function DoctorPage() {
  const router = useRouter();
  const [db, update, ready] = useDB();
  const [tab, setTab] = useState<Tab>('reqs');
  const [chatApptId, setChatApptId] = useState<string>('');
  const [chatText, setChatText] = useState('');
  const [slotDate, setSlotDate] = useState('');
  const [slotTime, setSlotTime] = useState('10:00');
  const [slotClinic, setSlotClinic] = useState('عيادة الامتياز — كلية طب الأسنان');
  const [proposalCaseId, setProposalCaseId] = useState<string>('');
  const [msg, setMsg] = useState('');

  const me = currentUser(db);
  if (ready && (!me || me.role !== 'doctor')) {
    router.replace('/login?role=doctor');
    return null;
  }
  if (!ready || !me) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center font-black text-slate-400">جارٍ التحميل…</div>;
  }

  const profile = doctorProfile(db, me.id);
  const mySlots = db.slots.filter((s) => s.doctorId === me.id).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const freeSlots = mySlots.filter((s) => s.status === 'free');
  const myAppts = db.appointments
    .filter((a) => a.doctorId === me.id)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  // الحالات المطابقة: مفتوحة ومن الأنواع اللي لسه ناقصاني بس
  const matchingCases = profile
    ? db.cases.filter((c) => c.status === 'open' && doctorNeedsType(profile, c.type))
    : [];
  const chatAppt = myAppts.find((a) => a.id === chatApptId);
  const chatMessages = chatAppt ? db.messages.filter((m) => m.appointmentId === chatAppt.id) : [];
  const totalDone = profile ? CASE_TYPES.reduce((n, t) => n + profile.requirements[t].done, 0) : 0;
  const totalReq = profile ? CASE_TYPES.reduce((n, t) => n + profile.requirements[t].required, 0) : 0;

  const addSlot = () => {
    if (!slotDate) { setMsg('اختار تاريخ المعاد.'); return; }
    const today = new Date().toISOString().slice(0, 10);
    if (slotDate < today) { setMsg('التاريخ لازم يكون النهاردة أو بعدها.'); return; }
    if (mySlots.some((s) => s.date === slotDate && s.time === slotTime)) { setMsg('عندك معاد فاضي في نفس اليوم والساعة دي already.'); return; }
    update((d) => {
      d.slots.push({ id: uid(), doctorId: me.id, date: slotDate, time: slotTime, clinic: slotClinic, status: 'free' });
      return d;
    });
    setSlotDate('');
    setMsg(`✅ معاد فاضي اتضاف: ${fmtDate(slotDate)} الساعة ${slotTime} — الطلاب يقدروا يحجزوه.`);
  };

  const sendProposal = (caseId: string, slotId: string) => {
    const c = db.cases.find((x) => x.id === caseId);
    const slot = db.slots.find((x) => x.id === slotId);
    if (!c || !slot || slot.status !== 'free') { setMsg('المعاد ده مش متاح.'); return; }
    update((d) => {
      d.appointments.push({
        id: uid(), doctorId: me.id, studentId: c.studentId, caseId: c.id,
        date: slot.date, time: slot.time, clinic: slot.clinic,
        status: 'pending', proposedBy: 'doctor', createdAt: new Date().toISOString(),
      });
      return d;
    });
    setProposalCaseId('');
    setMsg(`✅ بعت المعاد للطالب ${c.studentName} — مستني قبوله. لو قبل، المعاد بيتأكد وبيتحجز.`);
  };

  const markTreated = (a: Appointment) => {
    update((d) => {
      const ap = d.appointments.find((x) => x.id === a.id);
      if (!ap) return d;
      ap.status = 'completed';
      const cc = d.cases.find((x) => x.id === a.caseId);
      if (cc) cc.status = 'treated';
      const p = d.doctorProfiles.find((x) => x.userId === me.id);
      if (p && cc) {
        const r = p.requirements[cc.type];
        if (r.done < r.required) r.done += 1;
      }
      return d;
    });
    setMsg('✅ تم تسجيل العلاج — عدد حالاتك المنجزة اتحدث تلقائيًا، والطالب يقدر يقيّمك دلوقتي.');
  };

  const markNoShow = (a: Appointment) => {
    update((d) => {
      const ap = d.appointments.find((x) => x.id === a.id);
      if (ap) ap.status = 'no-show';
      return d;
    });
    setMsg('تم تسجيل غياب الطالب — ده بيقلل نسبة التزامه على المنصة.');
  };

  const cancelAppt = (a: Appointment) => {
    if (!canCancel(a)) {
      setMsg('⚠️ الإلغاء مسموح حتى 24 ساعة قبل الموعد فقط.');
      return;
    }
    update((d) => {
      const ap = d.appointments.find((x) => x.id === a.id);
      if (!ap) return d;
      ap.status = 'cancelled';
      const s = d.slots.find((x) => x.doctorId === me.id && x.date === a.date && x.time === a.time && x.status === 'booked');
      if (s) s.status = 'free';
      const cc = d.cases.find((x) => x.id === a.caseId);
      if (cc && cc.status === 'booked') cc.status = 'open';
      return d;
    });
    setMsg('✅ المعاد اتلغى ورجع متاح فورًا لطالب تاني.');
  };

  const sendChat = () => {
    if (!chatAppt || !chatText.trim()) return;
    const text = chatText.trim();
    update((d) => {
      d.messages.push({ id: uid(), appointmentId: chatAppt.id, senderId: me.id, senderName: me.name, text, createdAt: new Date().toISOString() });
      return d;
    });
    setChatText('');
  };

  const logout = () => {
    update((d) => ({ ...d, sessionId: null }));
    router.push('/');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-50 bg-white border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center text-2xl font-black">🦷</span>
            <span className="font-black text-2xl text-navy">سِنّة</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden sm:block text-sm font-black text-navy">{me.name}</span>
            {me.verified ? (
              <span className="hidden sm:block text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-100 rounded-full px-2.5 py-1">✅ موثّق</span>
            ) : (
              <span className="hidden sm:block text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-1">قيد المراجعة</span>
            )}
            <button type="button" onClick={logout} className="text-xs font-black text-slate-500 hover:text-red-600 border border-slate-200 rounded-2xl px-3 py-2">خروج</button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-black text-2xl sm:text-3xl text-navy">أهلاً {me.name} 🩺</h1>
            <p className="text-sm font-medium text-slate-500 mt-1">دي لوحتك: متطلبات الامتياز، الحالات المطابقة، ومواعيدك.</p>
          </div>
          <div className="flex gap-3">
            <div className="rounded-3xl bg-white border border-slate-100 shadow-sm px-5 py-3 text-center">
              <p className="text-[11px] font-black text-slate-400">إجمالي الحالات المنجزة</p>
              <p className="font-black text-2xl text-teal-700">{totalDone} / {totalReq}</p>
            </div>
            <div className="rounded-3xl bg-white border border-slate-100 shadow-sm px-5 py-3 text-center">
              <p className="text-[11px] font-black text-slate-400">متوسط تقييمك</p>
              <p className="font-black text-2xl text-amber-500">
                {profile && profile.ratingCount > 0 ? `⭐ ${profile.ratingAvg}` : '—'}
              </p>
              <p className="text-[11px] font-bold text-slate-400">{profile?.ratingCount || 0} تقييم</p>
            </div>
          </div>
        </div>

        {!me.verified && (
          <p className="rounded-3xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-bold p-4">
            🪪 حسابك لسه قيد المراجعة — الكلية بتراجع كارنيه الامتياز. لحد ما يتفعّل، مش هتظهر في مطابقة الطلاب.
          </p>
        )}
        {msg && <p className="rounded-3xl bg-teal-50 border border-teal-100 text-teal-800 text-sm font-bold p-4">{msg}</p>}

        <div className="flex flex-wrap gap-2 bg-white border border-slate-100 rounded-2xl p-1.5 w-fit">
          {([
            { id: 'reqs', label: '📈 متطلبات الامتياز' },
            { id: 'cases', label: '🎯 حالات مطابقة' },
            { id: 'slots', label: '🕐 مواعيدي الفاضية' },
            { id: 'appts', label: '📅 مواعيدي' },
          ] as { id: Tab; label: string }[]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-4 py-2 text-sm font-black ${tab === t.id ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-500 hover:text-teal-700'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'reqs' && profile && (
          <section className="rounded-3xl bg-white border border-slate-100 shadow-sm p-6">
            <h2 className="font-black text-lg text-navy">متابعة متطلبات الامتياز</h2>
            <p className="text-sm font-medium text-slate-500 mt-1">العدد بيتحدث تلقائيًا لما تسجّل "تم العلاج" بعد كل جلسة.</p>
            <div className="mt-6 space-y-5">
              {CASE_TYPES.map((t) => {
                const r = profile.requirements[t];
                const pct = Math.round((r.done / r.required) * 100);
                const done = r.done >= r.required;
                return (
                  <div key={t}>
                    <div className="flex items-center justify-between">
                      <p className="font-black text-sm text-navy">{t} {done && <span className="text-teal-600 text-xs">✅ مكتمل</span>}</p>
                      <p className="text-xs font-black text-slate-500">{r.done} / {r.required} حالة</p>
                    </div>
                    <div className="mt-2 h-3 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${done ? 'bg-teal-600' : 'bg-teal-400'}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-6 rounded-2xl bg-slate-50 border border-slate-100 p-4">
              <p className="text-xs font-bold text-slate-500 leading-relaxed">
                💡 طول ما النوع لسه ناقصك، حالاته بتظهرلك في تبويب "حالات مطابقة". أول ما تكمل متطلب نوع معين، المنصة بتبطل تعرضلك حالاته — عشان وقتك يروح للأنواع اللي لسه ناقصاك.
              </p>
            </div>
          </section>
        )}

        {tab === 'cases' && (
          <section className="space-y-4">
            <h2 className="font-black text-lg text-navy px-1">
              حالات مطابقة لما ينقصك ({matchingCases.length})
            </h2>
            <p className="text-sm font-medium text-slate-500 px-1 -mt-2">
              دي بس الحالات المفتوحة من الأنواع اللي لسه مكملتهاش — من غير أرقام هواتف، وصف الحالة بس.
            </p>
            {matchingCases.length === 0 && (
              <p className="rounded-3xl bg-white border border-slate-100 p-6 text-sm font-bold text-slate-400">
                مفيش حالات مطابقة دلوقتي — يا إما أكملت كل المتطلبات، يا إما مفيش حالات مفتوحة من الأنواع اللي ناقصاك.
              </p>
            )}
            <div className="grid md:grid-cols-2 gap-4">
              {matchingCases.map((c) => {
                const isProposing = proposalCaseId === c.id;
                return (
                  <article key={c.id} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-black text-navy">{c.type} — {c.tooth}</p>
                      <span className="text-[11px] font-black text-slate-500 bg-slate-100 rounded-full px-2.5 py-1">الطالب: {c.studentName}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-600 leading-relaxed mt-2">{c.description}</p>
                    <p className="text-xs font-bold text-slate-400 mt-2">درجة الألم: {c.pain}/5</p>
                    {!isProposing ? (
                      <button type="button" onClick={() => setProposalCaseId(c.id)} className="mt-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black px-4 py-2.5">
                        📅 أرسل موعدًا للطالب
                      </button>
                    ) : (
                      <div className="mt-3 rounded-2xl bg-teal-50 border border-teal-100 p-3">
                        <p className="text-xs font-black text-teal-800 mb-2">اختار معاد فاضي تبعته للطالب:</p>
                        {freeSlots.length === 0 ? (
                          <p className="text-xs font-bold text-slate-500">مفيش مواعيد فاضية — ضيف معاد من تبويب "مواعيدي الفاضية" الأول.</p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {freeSlots.map((s) => (
                              <button key={s.id} type="button" onClick={() => sendProposal(c.id, s.id)} className="rounded-2xl border border-teal-200 bg-white hover:bg-teal-600 hover:text-white text-teal-700 text-xs font-black px-3 py-2">
                                {fmtDate(s.date)} • {s.time}
                              </button>
                            ))}
                          </div>
                        )}
                        <button type="button" onClick={() => setProposalCaseId('')} className="mt-2 text-xs font-black text-slate-400">إلغاء</button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'slots' && (
          <section className="grid lg:grid-cols-5 gap-4 items-start">
            <div className="lg:col-span-2 rounded-3xl bg-white border border-slate-100 shadow-sm p-6">
              <h2 className="font-black text-lg text-navy">أضف موعدًا فاضيًا</h2>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-black text-slate-600">التاريخ</label>
                  <input type="date" value={slotDate} onChange={(e) => setSlotDate(e.target.value)} className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold" />
                </div>
                <div>
                  <label className="text-xs font-black text-slate-600">الساعة</label>
                  <input type="time" value={slotTime} onChange={(e) => setSlotTime(e.target.value)} className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold" />
                </div>
                <div>
                  <label className="text-xs font-black text-slate-600">العيادة</label>
                  <select value={slotClinic} onChange={(e) => setSlotClinic(e.target.value)} className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold bg-white">
                    <option>عيادة الامتياز — كلية طب الأسنان</option>
                    <option>مستشفى جامعة جنوب الوادي</option>
                  </select>
                </div>
                <button type="button" onClick={addSlot} className="w-full rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black py-3 shadow-lg shadow-teal-600/20">
                  أضف المعاد
                </button>
              </div>
            </div>
            <div className="lg:col-span-3 space-y-3">
              <h2 className="font-black text-lg text-navy px-1">مواعيدك الفاضية ({freeSlots.length})</h2>
              {mySlots.length === 0 && <p className="rounded-3xl bg-white border border-slate-100 p-6 text-sm font-bold text-slate-400">لسه مضفتش أي مواعيد.</p>}
              {mySlots.map((s) => (
                <div key={s.id} className="rounded-3xl bg-white border border-slate-100 shadow-sm px-5 py-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-black text-sm text-navy">📅 {fmtDate(s.date)} • {s.time}</p>
                    <p className="text-xs font-bold text-slate-400">{s.clinic}</p>
                  </div>
                  <span className={`text-[11px] font-black rounded-full border px-2.5 py-1 ${s.status === 'free' ? 'bg-teal-50 text-teal-700 border-teal-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                    {s.status === 'free' ? 'فاضي' : 'محجوز'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'appts' && (
          <section className="space-y-4">
            <h2 className="font-black text-lg text-navy px-1">مواعيدي ({myAppts.length})</h2>
            {myAppts.length === 0 && <p className="rounded-3xl bg-white border border-slate-100 p-6 text-sm font-bold text-slate-400">لسه مفيش مواعيد — ضيف مواعيد فاضية أو ابعت موعد لحالة مطابقة.</p>}
            {myAppts.map((a) => {
              const st = userById(db, a.studentId);
              const c = caseById(db, a.caseId);
              const stLabel = STATUS_LABEL[a.status];
              const isChatOpen = chatApptId === a.id;
              const chatMessages = db.messages.filter((m) => m.appointmentId === a.id);
              const rating = db.ratings.find((r) => r.appointmentId === a.id);
              return (
                <article key={a.id} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-black text-navy">{st?.name || 'طالب'} — {c?.type || ''}</p>
                    <span className={`text-[11px] font-black rounded-full border px-2.5 py-1 ${stLabel.cls}`}>{stLabel.text}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-500 mt-1.5">📅 {fmtDate(a.date)} • {a.time} — {a.clinic}</p>
                  {c && <p className="text-xs font-medium text-slate-400 mt-1">الحالة: {c.type} — {c.tooth} • الألم {c.pain}/5</p>}
                  {a.status === 'completed' && rating && (
                    <p className="mt-2 text-xs font-black text-amber-600 bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2">
                      ⭐ تقييم الطالب: {rating.stars}/5 — "{rating.comment || 'بدون تعليق'}"
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(a.status === 'confirmed' || a.status === 'pending') && (
                      <button type="button" onClick={() => setChatApptId(isChatOpen ? '' : a.id)} className="rounded-2xl bg-white border border-slate-200 text-navy text-xs font-black px-4 py-2.5">
                        💬 {isChatOpen ? 'اقفل الشات' : 'افتح الشات مع الطالب'}
                      </button>
                    )}
                    {a.status === 'confirmed' && (
                      <>
                        <button type="button" onClick={() => markTreated(a)} className="rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black px-4 py-2.5">
                          ✅ تم العلاج
                        </button>
                        <button type="button" onClick={() => markNoShow(a)} className="rounded-2xl bg-white border border-amber-200 text-amber-700 text-xs font-black px-4 py-2.5">
                          الطالب غاب
                        </button>
                        <button type="button" onClick={() => cancelAppt(a)} className="rounded-2xl bg-white border border-red-200 text-red-600 text-xs font-black px-4 py-2.5">
                          إلغاء الموعد
                        </button>
                      </>
                    )}
                  </div>
                  {a.status === 'confirmed' && (
                    <p className="text-[11px] font-bold text-slate-400 mt-2">الإلغاء مسموح حتى 24 ساعة قبل الموعد فقط — والموعد الملغى بيرجع متاح فورًا لطالب تاني.</p>
                  )}
                  {isChatOpen && (
                    <div className="mt-4 rounded-2xl bg-slate-50 border border-slate-100 p-4">
                      <p className="font-black text-sm text-navy">💬 شات الموعد — {st?.name}</p>
                      <p className="text-[11px] font-bold text-slate-400">من غير أرقام هواتف — المحادثة محفوظة هنا بس.</p>
                      <div className="mt-3 space-y-2 max-h-64 overflow-y-auto">
                        {chatMessages.length === 0 && <p className="text-xs font-bold text-slate-400">لسه مفيش رسائل — ابدأ انت الكلام.</p>}
                        {chatMessages.map((m) => (
                          <div key={m.id} className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 ${m.senderId === me.id ? 'mr-auto bg-teal-600 text-white' : 'bg-white border border-slate-200 text-navy'}`}>
                            <p className="text-[10px] font-black opacity-70">{m.senderName}</p>
                            <p className="text-sm font-medium leading-relaxed">{m.text}</p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <input
                          value={chatText}
                          onChange={(e) => setChatText(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') sendChat(); }}
                          placeholder="اكتب رسالتك…"
                          className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold"
                        />
                        <button type="button" onClick={sendChat} className="rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-black px-5">ابعت</button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}
