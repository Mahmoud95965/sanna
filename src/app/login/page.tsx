'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth, signUpAccount, signInAccount, signOutUser, type Role } from '@/lib/store';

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
  const { user: me, ready } = useAuth();
  const [role, setRole] = useState<Role>((searchParams.get('role') as Role) || 'student');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [faculty, setFaculty] = useState('كلية الهندسة');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  if (ready && me) {
    router.replace(me.role === 'student' ? '/student' : '/doctor');
    return null;
  }

  const doLogin = async () => {
    if (busy) return;
    setError('');
    setBusy(true);
    const res = await signInAccount(email.trim(), password);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    if (res.user.role !== role) {
      await signOutUser();
      setError('الإيميل أو كلمة السر غلط.');
      return;
    }
    router.push(res.user.role === 'student' ? '/student' : '/doctor');
  };

  const doSignup = async () => {
    if (busy) return;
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
    setError('');
    setBusy(true);
    const res = await signUpAccount({
      email: email.trim(),
      password,
      name: name.trim(),
      // الدكتور دايمًا من كلية طب الأسنان — مفيش اختيار كلية للدكاترة.
      faculty: role === 'doctor' ? 'كلية طب الأسنان' : faculty,
      role,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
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
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اكتب اسمك الكامل" className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold" />
                  </div>
                  {role === 'doctor' ? (
                    <div>
                      <label className="text-xs font-black text-slate-600">الكلية</label>
                      <div className="mt-1 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-700">
                        كلية طب الأسنان
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="text-xs font-black text-slate-600">الكلية</label>
                      <select value={faculty} onChange={(e) => setFaculty(e.target.value)} className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-bold bg-white">
                        {FACULTIES.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                  )}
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
                disabled={busy}
                className="w-full rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black py-3 shadow-lg shadow-teal-600/20 disabled:opacity-60"
              >
                {busy ? 'جارٍ…' : mode === 'login' ? 'دخول' : 'إنشاء الحساب'}
              </button>
            </div>

            {role === 'doctor' && mode === 'signup' && (
              <p className="mt-3 text-[11px] font-bold text-slate-400 leading-relaxed">
                🪪 حساب الدكتور مش بيتفعّل غير بعد ما الكلية تراجع كارنيه الامتياز — لحد ما يتفعّل مش هتظهر في مطابقة الطلاب.
              </p>
            )}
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
