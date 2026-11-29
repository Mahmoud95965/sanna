'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  useAuth, CASE_TYPES, doctorNeedsType,
  canCancel, fmtDate, attendanceRate,
  mapCase, mapSlot, mapAppointment, mapMessage, mapRating, mapProfile, mapDoctorProfile,
  fetchProfilesByIds, signOutUser,
  type CaseType, type Appointment, type DentalCase, type Slot, type ChatMessage,
  type Rating, type User, type DoctorProfile,
} from '@/lib/store';

type Tab = 'cases' | 'match' | 'appts';

const PAIN_LABELS = ['خفيف', 'متوسط خفيف', 'متوسط', 'شديد', 'شديد جدًا'];

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: 'في انتظار قبولك', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  confirmed: { text: 'مؤكد', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  completed: { text: 'تم العلاج', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  cancelled: { text: 'ملغي', cls: 'bg-red-50 text-red-600 border-red-200' },
  'no-show': { text: 'غائب', cls: 'bg-red-50 text-red-600 border-red-200' },
};

function reminderText(a: Appointment): string | null {
  if (a.status !== 'confirmed') return null;
  const when = new Date(`${a.date}T${a.time}:00`).getTime();
  const diff = when - Date.now();
  if (diff < 0) return null;
  if (diff <= 60 * 60 * 1000) return '⏰ تذكير: معادك بعد أقل من ساعة!';
  if (diff <= 26 * 60 * 60 * 1000) return '⏰ تذكير: معادك بكرة — جهّز نفسك';
  return '🔔 هيوصلك تذكير قبل المعاد بيوم وبساعة';
}

export default function StudentPage() {
  const router = useRouter();
  const { user: me, ready } = useAuth();
  const [tab, setTab] = useState<Tab>('cases');
  const [caseType, setCaseType] = useState<CaseType>('حشو');
  const [tooth, setTooth] = useState('');
  const [description, setDescription] = useState('');
  const [pain, setPain] = useState(3);
  const [matchCaseId, setMatchCaseId] = useState<string>('');
  const [chatApptId, setChatApptId] = useState<string>('');
  const [chatText, setChatText] = useState('');
  const [rateApptId, setRateApptId] = useState<string>('');
  const [stars, setStars] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [msg, setMsg] = useState('');

  const [loading, setLoading] = useState(true);
  const [myCases, setMyCases] = useState<DentalCase[]>([]);
  const [myAppts, setMyAppts] = useState<Appointment[]>([]);
  const [myRatings, setMyRatings] = useState<Rating[]>([]);
  const [doctors, setDoctors] = useState<User[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, User>>({});
  const [doctorProfiles, setDoctorProfiles] = useState<Record<string, DoctorProfile>>({});
  const [freeSlots, setFreeSlots] = useState<Slot[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const loadAll = useCallback(async () => {
    if (!me) return;
    const [casesRes, apptsRes, ratingsRes, docsRes] = await Promise.all([
      supabase.from('cases').select('*').eq('student_id', me.id).order('created_at', { ascending: false }),
      supabase.from('appointments').select('*').eq('student_id', me.id).order('date', { ascending: true }).order('time', { ascending: true }),
      supabase.from('ratings').select('*').eq('student_id', me.id),
      supabase.from('profiles').select('*').eq('role', 'doctor').eq('verified', true),
    ]);
    const cases = (casesRes.data ?? []).map(mapCase);
    const appts = (apptsRes.data ?? []).map(mapAppointment);
    const ratings = (ratingsRes.data ?? []).map(mapRating);
    const verifiedDocs = (docsRes.data ?? []).map(mapProfile);
    setMyCases(cases);
    setMyAppts(appts);
    setMyRatings(ratings);
    setDoctors(verifiedDocs);
    const byId: Record<string, User> = {};
    verifiedDocs.forEach((d) => { byId[d.id] = d; });
    const apptDoctorIds = [...new Set(appts.map((a) => a.doctorId))].filter((id) => !byId[id]);
    if (apptDoctorIds.length > 0) {
      const extra = await fetchProfilesByIds(apptDoctorIds);
      extra.forEach((u) => { byId[u.id] = u; });
    }
    setProfilesById(byId);
    const ids = verifiedDocs.map((d) => d.id);
    if (ids.length > 0) {
      const [dpRes, slotsRes] = await Promise.all([
        supabase.from('doctor_profiles').select('*').in('user_id', ids),
        supabase.from('slots').select('*').in('doctor_id', ids).eq('status', 'free').order('date', { ascending: true }).order('time', { ascending: true }),
      ]);
      const dpMap: Record<string, DoctorProfile> = {};
      (dpRes.data ?? []).forEach((r) => { dpMap[r.user_id] = mapDoctorProfile(r); });
      setDoctorProfiles(dpMap);
      setFreeSlots((slotsRes.data ?? []).map(mapSlot));
    } else {
      setDoctorProfiles({});
      setFreeSlots([]);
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

  if (ready && (!me || me.role !== 'student')) {
    router.replace('/login?role=student');
    return null;
  }
  if (!ready || !me || loading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center font-black text-slate-400">جارٍ التحميل…</div>;
  }

  const rate = attendanceRate(myAppts);
  const matchCase = myCases.find((c) => c.id === matchCaseId) || myCases.find((c) => c.status === 'open');
  const matchedDoctors = matchCase
    ? doctors.filter((d) => {
        const p = doctorProfiles[d.id];
        return p ? doctorNeedsType(p, matchCase.type) : false;
      })
    : [];
  const chatAppt = myAppts.find((a) => a.id === chatApptId);

  const postCase = async () => {
    if (!tooth.trim()) { setMsg('اكتب مكان السنة (مثال: الضرس العلوي الأيمن).'); return; }
    if (description.trim().length < 5) { setMsg('اكتب وصف قصير للمشكلة.'); return; }
    const { data, error } = await supabase.from('cases').insert({
      student_id: me.id,
      student_name: me.name,
      type: caseType,
      tooth: tooth.trim(),
      description: description.trim(),
      pain,
      status: 'open',
    }).select().single();
    if (error || !data) { setMsg('حصلت مشكلة أثناء نشر الحالة — حاول تاني.'); return; }
    setTooth(''); setDescription(''); setPain(3);
    setMsg('✅ حالتك اتنشرت — الدكاترة اللي محتاجين النوع ده هيشوفوها.');
    setMatchCaseId(data.id);
    setTab('match');
    await loadAll();
  };

  const bookSlot = async (slotId: string, doctorId: string, c: DentalCase) => {
    const slot = freeSlots.find((s) => s.id === slotId);
    if (!slot) { setMsg('المعاد ده اتحجز خلاص — اختار معاد تاني.'); return; }
    // احجز المعاد بشرط إنه لسه فاضي (لو حد سبقك، التحديث مش هيرجع صفوف)
    const { data: updated, error: slotError } = await supabase
      .from('slots').update({ status: 'booked' }).eq('id', slotId).eq('status', 'free').select('id');
    if (slotError || !updated || updated.length === 0) { setMsg('المعاد ده اتحجز خلاص — اختار معاد تاني.'); return; }
    const { error: apptError } = await supabase.from('appointments').insert({
      doctor_id: doctorId,
      student_id: me.id,
      case_id: c.id,
      date: slot.date,
      time: slot.time,
      clinic: slot.clinic,
      status: 'confirmed',
      proposed_by: 'student',
    });
    if (apptError) {
      await supabase.from('slots').update({ status: 'free' }).eq('id', slotId);
      setMsg('حصلت مشكلة أثناء الحجز — حاول تاني.');
      return;
    }
    await supabase.from('cases').update({ status: 'booked' }).eq('id', c.id);
    setMsg(`✅ تم الحجز! معادك ${fmtDate(slot.date)} الساعة ${slot.time} في ${slot.clinic}. هيوصلك تذكير قبل المعاد بيوم وبساعة.`);
    setTab('appts');
    await loadAll();
  };

  const respondProposal = async (a: Appointment, accept: boolean) => {
    if (accept) {
      const { error } = await supabase.from('appointments').update({ status: 'confirmed' }).eq('id', a.id);
      if (error) { setMsg('حصلت مشكلة — حاول تاني.'); return; }
      await supabase.from('slots').update({ status: 'booked' })
        .eq('doctor_id', a.doctorId).eq('date', a.date).eq('time', a.time).eq('status', 'free');
      setMsg('✅ قبلت المعاد — بقى مؤكد.');
    } else {
      await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', a.id);
      await supabase.from('cases').update({ status: 'open' }).eq('id', a.caseId);
      setMsg('المعاد اترفض، وحالتك رجعت مفتوحة للدكاترة التانيين.');
    }
    await loadAll();
  };

  const cancelAppt = async (a: Appointment) => {
    if (!canCancel(a)) {
      setMsg('⚠️ الإلغاء مسموح حتى 24 ساعة قبل الموعد فقط.');
      return;
    }
    await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', a.id);
    await supabase.from('slots').update({ status: 'free' })
      .eq('doctor_id', a.doctorId).eq('date', a.date).eq('time', a.time).eq('status', 'booked');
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

  const submitRating = async (a: Appointment) => {
    const { error } = await supabase.from('ratings').insert({
      appointment_id: a.id,
      doctor_id: a.doctorId,
      student_id: me.id,
      stars,
      comment: rateComment.trim(),
    });
    if (error) { setMsg('حصلت مشكلة أثناء إرسال التقييم — حاول تاني.'); return; }
    const p = doctorProfiles[a.doctorId];
    if (p) {
      const total = p.ratingAvg * p.ratingCount + stars;
      const newCount = p.ratingCount + 1;
      const newAvg = Math.round((total / newCount) * 10) / 10;
      await supabase.from('doctor_profiles').update({ rating_avg: newAvg, rating_count: newCount }).eq('user_id', a.doctorId);
    }
    setRateApptId(''); setRateComment(''); setStars(5);
    setMsg('✅ شكرًا! تقييمك اتسجل وهيظهر في صفحة الدكتور.');
    await loadAll();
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
            <span className="hidden sm:block text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-100 rounded-full px-2.5 py-1">🎓 {me.faculty}</span>
            <button type="button" onClick={logout} className="text-xs font-black text-slate-500 hover:text-red-600 border border-slate-200 rounded-2xl px-3 py-2">خروج</button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-black text-2xl sm:text-3xl text-navy">أهلاً {me.name} 👋</h1>
            <p className="text-sm font-medium text-slate-500 mt-1">دي لوحتك: انشر حالتك، احجز مع دكتور، وتابع مواعيدك.</p>
          </div>
          <div className="rounded-3xl bg-white border border-slate-100 shadow-sm px-5 py-3 text-center">
            <p className="text-[11px] font-black text-slate-400">نسبة التزامك بالحضور</p>
            <p className="font-black text-2xl text-teal-700">{rate === null ? '—' : `${rate}%`}</p>
            <p className="text-[11px] font-bold text-slate-400">{rate === null ? 'لسه مفيش مواعيد مكتملة' : 'الغياب بدون إلغاء بيقلل النسبة'}</p>
          </div>
        </div>

        {msg && (
          <p className="rounded-3xl bg-teal-50 border border-teal-100 text-teal-800 text-sm font-bold p-4">{msg}</p>
        )}

        {/* التبويبات */}
        <div className="flex gap-2 bg-white border border-slate-100 rounded-2xl p-1.5 w-fit">
          {([
            { id: 'cases', label: '📝 حالاتي' },
            { id: 'match', label: '🎯 دكاترة مطابقين' },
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

        {tab === 'cases' && (
          <div className="grid lg:grid-cols-5 gap-4 items-start">
            {/* نشر حالة */}
            <section className="lg:col-span-2 rounded-3xl bg-white border border-slate-100 shadow-sm p-6">
              <h2 className="font-black text-lg text-navy">انشر حالة جديدة</h2>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-black text-slate-600">نوع المشكلة</label>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {CASE_TYPES.map((t) => (
                      <button key={t} type="button" onClick={() => setCaseType(t)} className={`rounded-full px-3.5 py-1.5 text-xs font-black border ${caseType === t ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200 hover:border-teal-400'}`}>{t}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-black text-slate-600">مكان السنة</label>
                  <input value={tooth} onChange={(e) => setTooth(e.target.value)} placeholder="مثال: الضرس العلوي الأيمن" className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold" />
                </div>
                <div>
                  <label className="text-xs font-black text-slate-600">وصف قصير للمشكلة</label>
                  <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="اكتب اللي حاسس بيه باختصار…" className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold" />
                </div>
                <div>
                  <label className="text-xs font-black text-slate-600">درجة الألم: {PAIN_LABELS[pain - 1]} ({pain}/5)</label>
                  <input type="range" min={1} max={5} value={pain} onChange={(e) => setPain(Number(e.target.value))} className="mt-2 w-full accent-teal-600" />
                </div>
                <button type="button" onClick={postCase} className="w-full rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black py-3 shadow-lg shadow-teal-600/20">
                  انشر الحالة
                </button>
                <p className="text-[11px] font-bold text-slate-400 leading-relaxed">حالتك بتظهر بس للدكاترة الموثقين اللي محتاجين النوع ده — رقم تليفونك مش بيظهر لحد.</p>
              </div>
            </section>

            {/* حالاتي */}
            <section className="lg:col-span-3 space-y-3">
              <h2 className="font-black text-lg text-navy px-1">حالاتي ({myCases.length})</h2>
              {myCases.length === 0 && <p className="rounded-3xl bg-white border border-slate-100 p-6 text-sm font-bold text-slate-400">لسه منشرتش أي حالة — ابدأ من النموذج اللي على اليمين.</p>}
              {myCases.map((c) => (
                <article key={c.id} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-black text-navy">{c.type} — {c.tooth}</p>
                    <span className={`text-[11px] font-black rounded-full border px-2.5 py-1 ${c.status === 'open' ? 'bg-teal-50 text-teal-700 border-teal-200' : c.status === 'booked' ? 'bg-amber-50 text-amber-700 border-amber-200' : c.status === 'treated' ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-red-50 text-red-600 border-red-200'}`}>
                      {c.status === 'open' ? 'مفتوحة — باينة للدكاترة' : c.status === 'booked' ? 'محجوز لها موعد' : c.status === 'treated' ? 'تم العلاج ✅' : 'ملغاة'}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-600 leading-relaxed mt-2">{c.description}</p>
                  <p className="text-xs font-bold text-slate-400 mt-2">درجة الألم: {c.pain}/5 ({PAIN_LABELS[c.pain - 1]})</p>
                  {c.status === 'open' && (
                    <button type="button" onClick={() => { setMatchCaseId(c.id); setTab('match'); }} className="mt-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black px-4 py-2.5">
                      شوف الدكاترة المطابقين ←
                    </button>
                  )}
                </article>
              ))}
            </section>
          </div>
        )}

        {tab === 'match' && (
          <section className="space-y-4">
            <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
              <label className="text-xs font-black text-slate-600">اختار الحالة اللي عايز دكتور ليها</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {myCases.filter((c) => c.status === 'open').map((c) => (
                  <button key={c.id} type="button" onClick={() => setMatchCaseId(c.id)} className={`rounded-full px-4 py-2 text-xs font-black border ${matchCase?.id === c.id ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200'}`}>
                    {c.type} — {c.tooth}
                  </button>
                ))}
                {myCases.filter((c) => c.status === 'open').length === 0 && (
                  <p className="text-sm font-bold text-slate-400">مفيش حالات مفتوحة — انشر حالة جديدة الأول من تبويب "حالاتي".</p>
                )}
              </div>
            </div>

            {matchCase && (
              <>
                <h2 className="font-black text-lg text-navy px-1">
                  دكاترة محتاجين حالة "{matchCase.type}" — {matchedDoctors.length} دكتور موثّق
                </h2>
                {matchedDoctors.length === 0 && (
                  <p className="rounded-3xl bg-white border border-slate-100 p-6 text-sm font-bold text-slate-400">
                    مفيش دكتور موثّق محتاج النوع ده دلوقتي — كل الدكاترة أكملوا متطلب {matchCase.type}، أو لسه قيد المراجعة. جرّب تاني قريب.
                  </p>
                )}
                <div className="grid md:grid-cols-2 gap-4">
                  {matchedDoctors.map((d) => {
                    const prof = doctorProfiles[d.id];
                    const slots = freeSlots.filter((s) => s.doctorId === d.id);
                    return (
                      <article key={d.id} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-black text-navy">{d.name}</p>
                            <p className="text-xs font-bold text-slate-400">{d.faculty} • ✅ موثّق بكارنيه الامتياز</p>
                          </div>
                          <span className="text-xs font-black text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-1">
                            ⭐ {prof && prof.ratingCount > 0 ? prof.ratingAvg : 'جديد'}
                          </span>
                        </div>
                        {prof && (
                          <p className="text-xs font-bold text-slate-500 mt-2">
                            محتاج {matchCase.type}: {prof.requirements[matchCase.type].done}/{prof.requirements[matchCase.type].required} حالة
                          </p>
                        )}
                        <div className="mt-3">
                          <p className="text-xs font-black text-slate-600 mb-2">مواعيده الفاضية:</p>
                          {slots.length === 0 ? (
                            <p className="text-xs font-bold text-slate-400">مفيش مواعيد فاضية حاليًا.</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {slots.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => bookSlot(s.id, d.id, matchCase)}
                                  className="rounded-2xl border border-teal-200 bg-teal-50 hover:bg-teal-600 hover:text-white text-teal-700 text-xs font-black px-3 py-2"
                                >
                                  {fmtDate(s.date)} • {s.time}
                                </button>
                              ))}
                            </div>
                          )}
                          {slots.length > 0 && <p className="text-[11px] font-bold text-slate-400 mt-2">{slots[0].clinic} — دوس على معاد عشان تحجزه فورًا.</p>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {tab === 'appts' && (
          <section className="space-y-4">
            <h2 className="font-black text-lg text-navy px-1">مواعيدي ({myAppts.length})</h2>
            {myAppts.length === 0 && <p className="rounded-3xl bg-white border border-slate-100 p-6 text-sm font-bold text-slate-400">لسه محجزتش أي موعد — روح تبويب "دكاترة مطابقين" واحجز.</p>}
            {myAppts.map((a) => {
              const doc = profilesById[a.doctorId];
              const c = myCases.find((x) => x.id === a.caseId);
              const st = STATUS_LABEL[a.status];
              const rem = reminderText(a);
              const alreadyRated = myRatings.some((r) => r.appointmentId === a.id);
              const isChatOpen = chatApptId === a.id;
              const isRating = rateApptId === a.id;
              return (
                <article key={a.id} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-black text-navy">{doc?.name || 'دكتور'} — {c?.type || ''}</p>
                    <span className={`text-[11px] font-black rounded-full border px-2.5 py-1 ${st.cls}`}>{st.text}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-500 mt-1.5">📅 {fmtDate(a.date)} • {a.time} — {a.clinic}</p>
                  {c && <p className="text-xs font-medium text-slate-400 mt-1">الحالة: {c.type} — {c.tooth}</p>}
                  {rem && <p className="mt-2 text-xs font-black text-teal-700 bg-teal-50 border border-teal-100 rounded-2xl px-3 py-2">{rem}</p>}
                  {a.status === 'pending' && a.proposedBy === 'doctor' && (
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => respondProposal(a, true)} className="rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black px-4 py-2.5">✅ اقبل المعاد</button>
                      <button type="button" onClick={() => respondProposal(a, false)} className="rounded-2xl bg-white border border-slate-200 text-slate-600 text-xs font-black px-4 py-2.5">❌ ارفض</button>
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(a.status === 'confirmed' || a.status === 'pending') && (
                      <button type="button" onClick={() => setChatApptId(isChatOpen ? '' : a.id)} className="rounded-2xl bg-white border border-slate-200 text-navy text-xs font-black px-4 py-2.5">
                        💬 {isChatOpen ? 'اقفل الشات' : 'افتح الشات مع الدكتور'}
                      </button>
                    )}
                    {a.status === 'confirmed' && (
                      <button type="button" onClick={() => cancelAppt(a)} className="rounded-2xl bg-white border border-red-200 text-red-600 text-xs font-black px-4 py-2.5">
                        إلغاء الموعد
                      </button>
                    )}
                    {a.status === 'completed' && !alreadyRated && (
                      <button type="button" onClick={() => setRateApptId(isRating ? '' : a.id)} className="rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black px-4 py-2.5">
                        ⭐ قيّم الدكتور
                      </button>
                    )}
                    {a.status === 'completed' && alreadyRated && (
                      <span className="text-xs font-black text-teal-700 bg-teal-50 border border-teal-100 rounded-2xl px-3 py-2">تم التقييم ✅</span>
                    )}
                  </div>
                  {a.status === 'confirmed' && (
                    <p className="text-[11px] font-bold text-slate-400 mt-2">الإلغاء مسموح حتى 24 ساعة قبل الموعد فقط — والموعد الملغى بيرجع متاح فورًا لطالب تاني.</p>
                  )}

                  {isRating && (
                    <div className="mt-4 rounded-2xl bg-amber-50 border border-amber-200 p-4">
                      <p className="font-black text-sm text-navy">قيّم {doc?.name}</p>
                      <div className="flex gap-1 mt-2">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button key={n} type="button" onClick={() => setStars(n)} className={`text-2xl ${n <= stars ? 'text-amber-500' : 'text-slate-300'}`}>★</button>
                        ))}
                      </div>
                      <textarea value={rateComment} onChange={(e) => setRateComment(e.target.value)} rows={2} placeholder="اكتب تعليقك عن الجلسة (اختياري)…" className="mt-2 w-full rounded-2xl border border-slate-200 px-3 py-2 text-sm font-bold bg-white" />
                      <button type="button" onClick={() => submitRating(a)} className="mt-2 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black px-4 py-2.5">ابعت التقييم</button>
                    </div>
                  )}

                  {isChatOpen && (
                    <div className="mt-4 rounded-2xl bg-slate-50 border border-slate-100 p-4">
                      <p className="font-black text-sm text-navy">💬 شات الموعد — {doc?.name}</p>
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
