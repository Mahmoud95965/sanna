'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  useAuth, CASE_TYPES, doctorNeedsType,
  canCancel, fmtDate,
  mapCase, mapSlot, mapAppointment, mapMessage, mapRating, mapDoctorProfile,
  fetchProfilesByIds, signOutUser,
  type Appointment, type DentalCase, type Slot, type ChatMessage,
  type Rating, type User, type DoctorProfile,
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
  const { user: me, ready } = useAuth();
  const [tab, setTab] = useState<Tab>('reqs');
  const [chatApptId, setChatApptId] = useState<string>('');
  const [chatText, setChatText] = useState('');
  const [slotDate, setSlotDate] = useState('');
  const [slotTime, setSlotTime] = useState('10:00');
  const [slotClinic, setSlotClinic] = useState('عيادة الامتياز — كلية طب الأسنان');
  const [proposalCaseId, setProposalCaseId] = useState<string>('');
  const [msg, setMsg] = useState('');

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<DoctorProfile | null>(null);
  const [mySlots, setMySlots] = useState<Slot[]>([]);
  const [myAppts, setMyAppts] = useState<Appointment[]>([]);
  const [matchingCases, setMatchingCases] = useState<DentalCase[]>([]);
  const [studentsById, setStudentsById] = useState<Record<string, User>>({});
  const [casesById, setCasesById] = useState<Record<string, DentalCase>>({});
  const [ratingsByAppt, setRatingsByAppt] = useState<Record<string, Rating>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const loadAll = useCallback(async () => {
    if (!me) return;
    const [dpRes, slotsRes, apptsRes, casesRes, ratingsRes] = await Promise.all([
      supabase.from('doctor_profiles').select('*').eq('user_id', me.id).single(),
      supabase.from('slots').select('*').eq('doctor_id', me.id).order('date', { ascending: true }).order('time', { ascending: true }),
      supabase.from('appointments').select('*').eq('doctor_id', me.id).order('date', { ascending: true }).order('time', { ascending: true }),
      supabase.from('cases').select('*').eq('status', 'open').order('created_at', { ascending: false }),
      supabase.from('ratings').select('*').eq('doctor_id', me.id),
    ]);
    const prof = dpRes.data ? mapDoctorProfile(dpRes.data) : null;
    setProfile(prof);
    setMySlots((slotsRes.data ?? []).map(mapSlot));
    const appts = (apptsRes.data ?? []).map(mapAppointment);
    setMyAppts(appts);
    const openCases = (casesRes.data ?? []).map(mapCase);
    setMatchingCases(prof ? openCases.filter((c) => doctorNeedsType(prof, c.type)) : []);
    const rMap: Record<string, Rating> = {};
    (ratingsRes.data ?? []).forEach((r) => { rMap[r.appointment_id] = mapRating(r); });
    setRatingsByAppt(rMap);
    const studentIds = [...new Set(appts.map((a) => a.studentId))];
    if (studentIds.length > 0) {
      const students = await fetchProfilesByIds(studentIds);
      const sMap: Record<string, User> = {};
      students.forEach((u) => { sMap[u.id] = u; });
      setStudentsById(sMap);
    } else {
      setStudentsById({});
    }
    const caseIds = [...new Set(appts.map((a) => a.caseId))];
    if (caseIds.length > 0) {
      const { data: caseRows } = await supabase.from('cases').select('*').in('id', caseIds);
      const cMap: Record<string, DentalCase> = {};
      (caseRows ?? []).forEach((r) => { cMap[r.id] = mapCase(r); });
      setCasesById(cMap);
    } else {
      setCasesById({});
    }
    setLoading(false);
  }, [me]);

  useEffect(() => {
    if (ready && me) void loadAll();
  }, [ready, me, loadAll]);

  const loadMessages = useCallback(async (apptId: string) => {
    const { data } = await supabase.from('messages').select('*').eq('appointment_id', apptId).order('created_at', { ascending: true });
    setChatMessages((data ?? []).map(mapMessage));
  }, []);

  useEffect(() => {
    if (!chatApptId) {
      setChatMessages([]);
      return;
    }
    void loadMessages(chatApptId);
    const t = setInterval(() => void loadMessages(chatApptId), 5000);
    return () => clearInterval(t);
  }, [chatApptId, loadMessages]);

  if (ready && (!me || me.role !== 'doctor')) {
    router.replace('/login?role=doctor');
    return null;
  }
  if (!ready || !me || loading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center font-black text-slate-400">جارٍ التحميل…</div>;
  }

  const freeSlots = mySlots.filter((s) => s.status === 'free');
  const chatAppt = myAppts.find((a) => a.id === chatApptId);
  const totalDone = profile ? CASE_TYPES.reduce((n, t) => n + profile.requirements[t].done, 0) : 0;
  const totalReq = profile ? CASE_TYPES.reduce((n, t) => n + profile.requirements[t].required, 0) : 0;

  const addSlot = async () => {
    if (!slotDate) { setMsg('اختار تاريخ المعاد.'); return; }
    const today = new Date().toISOString().slice(0, 10);
    if (slotDate < today) { setMsg('التاريخ لازم يكون النهاردة أو بعدها.'); return; }
    if (mySlots.some((s) => s.date === slotDate && s.time === slotTime)) { setMsg('عندك معاد فاضي في نفس اليوم والساعة دي already.'); return; }
    const { error } = await supabase.from('slots').insert({
      doctor_id: me.id,
      date: slotDate,
      time: slotTime,
      clinic: slotClinic,
      status: 'free',
    });
    if (error) { setMsg('حصلت مشكلة أثناء إضافة المعاد — حاول تاني.'); return; }
    setSlotDate('');
    setMsg(`✅ معاد فاضي اتضاف: ${fmtDate(slotDate)} الساعة ${slotTime} — الطلاب يقدروا يحجزوه.`);
    await loadAll();
  };

  const sendProposal = async (caseId: string, slotId: string) => {
    const c = matchingCases.find((x) => x.id === caseId);
    const slot = mySlots.find((x) => x.id === slotId);
    if (!c || !slot || slot.status !== 'free') { setMsg('المعاد ده مش متاح.'); return; }
    const { error } = await supabase.from('appointments').insert({
      doctor_id: me.id,
      student_id: c.studentId,
      case_id: c.id,
      date: slot.date,
      time: slot.time,
      clinic: slot.clinic,
      status: 'pending',
      proposed_by: 'doctor',
    });
    if (error) { setMsg('حصلت مشكلة أثناء إرسال المعاد — حاول تاني.'); return; }
    setProposalCaseId('');
    setMsg(`✅ بعت المعاد للطالب ${c.studentName} — مستني قبوله. لو قبل، المعاد بيتأكد وبيتحجز.`);
    await loadAll();
  };

  const markTreated = async (a: Appointment) => {
    const c = casesById[a.caseId];
    const { error } = await supabase.from('appointments').update({ status: 'completed' }).eq('id', a.id);
    if (error) { setMsg('حصلت مشكلة — حاول تاني.'); return; }
    if (c) await supabase.from('cases').update({ status: 'treated' }).eq('id', a.caseId);
    if (profile && c) {
      const reqs = { ...profile.requirements };
      const r = reqs[c.type];
      if (r && r.done < r.required) {
        reqs[c.type] = { ...r, done: r.done + 1 };
        await supabase.from('doctor_profiles').update({ requirements: reqs }).eq('user_id', me.id);
      }
    }
    setMsg('✅ تم تسجيل العلاج — عدد حالاتك المنجزة اتحدث تلقائيًا، والطالب يقدر يقيّمك دلوقتي.');
    await loadAll();
  };

  const markNoShow = async (a: Appointment) => {
    await supabase.from('appointments').update({ status: 'no-show' }).eq('id', a.id);
    setMsg('تم تسجيل غياب الطالب — ده بيقلل نسبة التزامه على المنصة.');
    await loadAll();
  };

  const cancelAppt = async (a: Appointment) => {
    if (!canCancel(a)) {
      setMsg('⚠️ الإلغاء مسموح حتى 24 ساعة قبل الموعد فقط.');
      return;
    }
    await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', a.id);
    await supabase.from('slots').update({ status: 'free' })
      .eq('doctor_id', me.id).eq('date', a.date).eq('time', a.time).eq('status', 'booked');
    await supabase.from('cases').update({ status: 'open' }).eq('id', a.caseId).eq('status', 'booked');
    setMsg('✅ المعاد اتلغى ورجع متاح فورًا لطالب تاني.');
    await loadAll();
  };

  const sendChat = async () => {
    if (!chatAppt || !chatText.trim()) return;
    const text = chatText.trim();
    const { error } = await supabase.from('messages').insert({
      appointment_id: chatAppt.id,
      sender_id: me.id,
      sender_name: me.name,
      text,
    });
    if (error) { setMsg('حصلت مشكلة أثناء إرسال الرسالة — حاول تاني.'); return; }
    setChatText('');
    await loadMessages(chatAppt.id);
  };

  const logout = async () => {
    await signOutUser();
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
              const st = studentsById[a.studentId];
              const c = casesById[a.caseId];
              const stLabel = STATUS_LABEL[a.status];
              const isChatOpen = chatApptId === a.id;
              const rating = ratingsByAppt[a.id];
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
