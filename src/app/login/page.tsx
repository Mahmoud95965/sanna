'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDB, currentUser, DEMO_PASSWORD, type Role } from '@/lib/store';

const FACULTIES = [
  'كلية طب الأسنان',
  'كلية الهندسة',
  'كلية التجارة',
  'كلية الآداب',
  'كلية العلوم',
  'كلية التربية',
  'كلية الحقوق',
  'كلية الطب',
  'كلية الصيدلة',
  'كلية أخرى',
];

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [db, update, ready] = useDB();
  const [role, setRole] = useState<Role>((searchParams.get('role') as Role) || 'student');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [faculty, setFaculty] = useState('كلية الهندسة');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const me = currentUser(db);
  if (ready && me) {
    router.replace(me.role === 'student' ? '/student' : '/doctor');
    return null;
  }

  const demoAccounts = db.users.filter((u) => u.role === role);

  const fillDemo = (uEmail: string) => {
    setEmail(uEmail);
    setPassword(DEMO_PASSWORD);
    setError('');
  };

  const doLogin = () => {
    const u = db.users.find((x) => x.email.trim().toLowerCase() === email.trim().toLowerCase() && x.role === role);
    if (!u || u.password !== password) {
      setError('الإيميل أو كلمة السر غلط — جرّب حساب تجريبي من اللي تحت.');
      return;
    }
    update((d) => ({ ...d, sessionId: u.id }));
    router.push(u.role === 'student' ? '/student' : '/doctor');
  };

  const doSignup = () => {
    if (name.trim().length < 3) {
      setError('اكتب اسمك الكامل.');
      return;
    }
    if (!email.includes('@')) {
      setError('اكتب إيميل صحيح.');
      return;
    }
    if (password.length < 6) {
      setError('كلمة السر لازم تكون 6 حروف على الأقل.');
      return;
    }
    if (db.users.some((x) => x.email.trim().toLowerCase() === email.trim().toLowerCase())) {
      setError('الإيميل ده مسجل قبل كده — سجّل دخول بيه.');
      return;
    }
    const id = `u-${Date.now().toString(36)}`;
    update((d) => {
      const next = { ...d };
      next.users = [
        ...d.users,
        {
          id,
          name: name.trim(),
          role,
          faculty,
          email: email.trim(),
          password,
          verified: role === 'student', // الدكتور بيتوثق بعد مراجعة الكارنيه
        },
      ];
      if (role === 'doctor') {
        next.doctorProfiles = [
          ...d.doctorProfiles,
          {
            userId: id,
            requirements: {
              'حشو': { done: 0, required: 10 },
              'علاج عصب': { done: 0, required: 5 },
              'خلع': { done: 0, required: 5 },
              'تنظيف': { done: 0, required: 8 },
              'تركيبات': { done: 0, required: 4 },
            },
            ratingAvg: 0,
            ratingCount: 0,
          },
        ];
      }
      next.sessionId = id;
      return next;
    });
    if (role === 'doctor') {
      setNotice('حسابك اتعمل، بس لسه قيد المراجعة — هيتفعّل بعد ما الكلية تراجع كارنيه الامتياز. لحد ما يتفعّل مش هتظهر في المطابقة.');
    }
    router.push(role === 'student' ? '/student' : '/doctor');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center text-2xl font-black">🦷</span>
            <span className="font-black text-2xl text-navy">سِنّة</span>
          </Link>
          <Link href="/" className="text-sm font-bold text-slate-500 hover:text-teal-700">← رجوع للرئيسية</Link>
        </div>
      </header>

      <main className="flex-1 flex items-start justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-6 sm:p-8">
            <h1 className="font-black text-2xl text-navy text-center">أهلاً بيك في سِنّة</h1>
            <p className="text-center text-sm font-medium text-slate-500 mt-1">
              {mode === 'login' ? 'سجّل دخولك عشان تكمل' : 'اعمل حساب جديد — مجانًا'}
            </p>

            {/* اختيار الدور */}
            <div className="mt-6 grid grid-cols-2 gap-2 bg-slate-100 rounded-2xl p-1.5">
              <button
                type="button"
                onClick={() => { setRole('student'); setError(''); }}
                className={`rounded-xl py-2.5 text-sm font-black ${role === 'student' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500'}`}
              >
                🎓 أنا طالب
              </button>
              <button
                type="button"
                onClick={() => { setRole('doctor'); setError(''); }}
                className={`rounded-xl py-2.5 text-sm font-black ${role === 'doctor' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500'}`}
              >
                🩺 أنا دكتور امتياز
              </button>
            </div>

            {/* تبديل دخول/تسجيل */}
            <div className="mt-4 flex justify-center gap-4 text-sm font-bold">
              <button type="button" onClick={() => { setMode('login'); setError(''); }} className={mode === 'login' ? 'text-teal-700 underline underline-offset-4' : 'text-slate-400'}>
                تسجيل دخول
              </button>
              <button type="button" onClick={() => { setMode('signup'); setError(''); }} className={mode === 'signup' ? 'text-teal-700 underline underline-offset-4' : 'text-slate-400'}>
                إنشاء حساب جديد
              </button>
            </div>

            {error && <p className="mt-4 rounded-2xl bg-red-50 border border-red-100 text-red-700 text-xs font-bold p-3">{error}</p>}
            {notice && <p className="mt-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold p-3">{notice}</p>}

            <div className="mt-5 space-y-3">
              {mode === 'signup' && (
                <>
                  <div>
                    <label className="text-xs font-black text-slate-600">الاسم الكامل</label>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: أحمد محمد علي" className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold" />
                  </div>
                  <div>
                    <label className="text-xs font-black text-slate-600">الكلية</label>
                    <select value={faculty} onChange={(e) => setFaculty(e.target.value)} className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold bg-white">
                      {FACULTIES.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <div>
                <label className="text-xs font-black text-slate-600">الإيميل</label>
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" dir="ltr" className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-left" />
              </div>
              <div>
                <label className="text-xs font-black text-slate-600">كلمة السر</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" dir="ltr" className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-left" />
              </div>
              <button
                type="button"
                onClick={mode === 'login' ? doLogin : doSignup}
                className="w-full rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black py-3 shadow-lg shadow-teal-600/20"
              >
                {mode === 'login' ? 'دخول' : 'إنشاء الحساب'}
              </button>
            </div>

            {role === 'doctor' && mode === 'signup' && (
              <p className="mt-3 text-[11px] font-bold text-slate-400 leading-relaxed">
                🪪 حساب الدكتور مش بيتفعّل غير بعد ما الكلية تراجع كارنيه الامتياز — لحد ما يتفعّل مش هتظهر في مطابقة الطلاب.
              </p>
            )}
          </div>

          {/* حسابات تجريبية */}
          <div className="mt-4 rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
            <p className="font-black text-sm text-navy">حسابات تجريبية جاهزة — دوس على واحد عشان تملى البيانات</p>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5">كلمة السر لكل الحسابات التجريبية: <span dir="ltr" className="text-slate-600">123456</span></p>
            <ul className="mt-3 space-y-2">
              {demoAccounts.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => fillDemo(u.email)}
                    className="w-full text-right rounded-2xl border border-slate-100 hover:border-teal-300 hover:bg-teal-50/50 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <span>
                      <span className="block text-sm font-black text-navy">
                        {u.name} {!u.verified && <span className="text-[10px] text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">قيد المراجعة</span>}
                      </span>
                      <span className="block text-[11px] font-bold text-slate-400">{u.faculty} • <span dir="ltr">{u.email}</span></span>
                    </span>
                    <span className="text-teal-600 text-xs font-black shrink-0">املأ البيانات ←</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center font-black text-slate-400">جارٍ التحميل…</div>}>
      <LoginInner />
    </Suspense>
  );
}
