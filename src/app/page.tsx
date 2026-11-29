'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth, CASE_TYPES } from '@/lib/store';
import { supabase } from '@/lib/supabase';

const FEATURES = [
  { icon: '👤', title: 'حسابان منفصلان', text: 'حساب للطالب وحساب لدكتور الامتياز، لكل منهما شاشات خاصة به.' },
  { icon: '📝', title: 'نشر الحالة', text: 'الطالب يختار نوع المشكلة ومكان السنة ويكتب وصفًا قصيرًا، ويمكنه رفع صورة.' },
  { icon: '🎯', title: 'المطابقة التلقائية', text: 'الدكتور يرى فقط الحالات التي تنقصه، والطالب يرى فقط الدكاترة الذين يحتاجون حالته.' },
  { icon: '📅', title: 'حجز مواعيد ثابتة', text: 'الدكتور يضيف مواعيده الفارغة، والطالب يحجز منها مباشرة، أو يرسل الدكتور موعدًا للطالب.' },
  { icon: '🔔', title: 'تذكير تلقائي', text: 'رسالة أو إشعار للطرفين قبل الموعد بيوم وقبله بساعة.' },
  { icon: '💬', title: 'شات داخلي', text: 'كل موعد له محادثة محفوظة، فلا يحتاج أحد رقم الآخر.' },
  { icon: '📈', title: 'متابعة متطلبات الامتياز', text: 'عندما يسجل الدكتور أن الحالة عُولجت، يتحدث عدد الحالات المنجزة تلقائيًا.' },
  { icon: '⭐', title: 'التقييم ونسبة الالتزام', text: 'الطالب يقيّم الدكتور بعد الجلسة، والمنصة تحسب نسبة حضور كل طالب لمواعيده.' },
];

const TRUST = [
  { icon: '🪪', title: 'توثيق الدكاترة', text: 'لا يُفعَّل حساب الدكتور إلا بعد مراجعة كارنيه الامتياز أو الكلية.' },
  { icon: '🔒', title: 'خصوصية الطالب', text: 'رقم الهاتف لا يظهر لأحد، والدكتور يرى وصف الحالة فقط.' },
  { icon: '🏥', title: 'العلاج داخل العيادات الرسمية', text: 'كل المواعيد تكون في عيادات الامتياز بالكلية أو المستشفى، وليس في أي مكان آخر.' },
  { icon: '📊', title: 'نسبة الالتزام', text: 'الطالب الذي يغيب بدون إلغاء تقل نسبته، والدكتور الذي يلغي كثيرًا ينخفض تقييمه.' },
  { icon: '↩️', title: 'الإلغاء المبكر', text: 'الإلغاء مسموح حتى 24 ساعة قبل الموعد، والموعد الملغى يعود متاحًا لطالب آخر فورًا.' },
];

const STUDENT_STEPS = [
  { n: '1', title: 'انشر حالتك', text: 'اختار نوع المشكلة ومكان السنة واكتب وصف قصير.' },
  { n: '2', title: 'شوف الدكاترة المطابقين', text: 'المنصة تعرضلك بس الدكاترة اللي محتاجين حالتك.' },
  { n: '3', title: 'احجز موعدك', text: 'اختار معاد فاضي واحجزه، وهيوصلك تذكير قبله بيوم وبساعة.' },
  { n: '4', title: 'اتعالج وقيّم', text: 'روح العيادة في معادك، وبعد الجلسة قيّم الدكتور.' },
];

const DOCTOR_STEPS = [
  { n: '1', title: 'وثّق حسابك', text: 'سجّل بكارنيه الامتياز، وحسابك بيتفعّل بعد المراجعة.' },
  { n: '2', title: 'شوف الحالات اللي ناقصاك', text: 'المنصة تعرضلك بس الحالات من الأنواع اللي لسه مكملتهاش.' },
  { n: '3', title: 'ضيف مواعيدك الفاضية', text: 'حدد أيام وساعات العيادة، والطلاب يحجزوا منها.' },
  { n: '4', title: 'سجّل العلاج', text: 'بعد كل جلسة سجّل "تم العلاج" وعدد حالاتك بيتحدث لوحده.' },
];

export default function HomePage() {
  const { user, ready } = useAuth();
  const [stats, setStats] = useState({ treated: 0, doctors: 0, openCases: 0 });

  // الإحصائيات من Supabase — القراءة للمستخدمين المسجلين فقط (RLS).
  // الزائر من غير دخول بيشوف صفر — المنصة بتبدأ فاضية، ودي أرقام حقيقية.
  useEffect(() => {
    if (!ready || !user) return;
    (async () => {
      const [t, d, o] = await Promise.all([
        supabase.from('cases').select('*', { count: 'exact', head: true }).eq('status', 'treated'),
        supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'doctor').eq('verified', true),
        supabase.from('cases').select('*', { count: 'exact', head: true }).eq('status', 'open'),
      ]);
      setStats({ treated: t.count ?? 0, doctors: d.count ?? 0, openCases: o.count ?? 0 });
    })();
  }, [ready, user]);

  const treated = stats.treated;
  const doctors = stats.doctors;
  const openCases = stats.openCases;

  return (
    <div className="min-h-screen bg-white">
      {/* الهيدر */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center text-2xl font-black">🦷</span>
            <span className="font-black text-2xl text-navy">سِنّة</span>
            <span className="hidden sm:inline text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-100 rounded-full px-2.5 py-1">جامعة جنوب الوادي — قنا</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-slate-600">
            <a href="#how" className="hover:text-teal-700">إزاي تشتغل؟</a>
            <a href="#features" className="hover:text-teal-700">المميزات</a>
            <a href="#trust" className="hover:text-teal-700">الثقة والأمان</a>
            <a href="#launch" className="hover:text-teal-700">خطة الإطلاق</a>
          </nav>
          {user ? (
            <Link
              href={user.role === 'student' ? '/student' : '/doctor'}
              className="rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-black px-4 py-2.5"
            >
              لوحتي ←
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-black px-4 py-2.5"
            >
              دخول
            </Link>
          )}
        </div>
      </header>

      {/* الهيرو */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24 text-center">
        <p className="inline-block text-xs font-black text-teal-700 bg-teal-50 border border-teal-100 rounded-full px-4 py-1.5">
          منصة علاج الأسنان لطلاب قنا — مجانًا
        </p>
        <h1 className="mt-6 font-black text-4xl sm:text-6xl leading-[1.15] text-navy">
          علاج أسنانك مجاني،
          <br />
          <span className="text-teal-600">ودكتور الامتياز يكمل حالاته</span>
        </h1>
        <p className="mt-5 max-w-2xl mx-auto text-base sm:text-lg leading-relaxed text-slate-600 font-medium">
          سِنّة بتربط طالب جامعة جنوب الوادي المحتاج علاج أسنان بدكتور الامتياز اللي محتاج حالتك —
          من غير ما حد يدوّر على التاني، ومن غير تبادل أرقام، وبميعاد محجوز بيوم وساعة ومكان.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/login?role=student"
            className="w-full sm:w-auto rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black px-8 py-3.5 text-base shadow-lg shadow-teal-600/20"
          >
            أنا طالب — عايز أتعالج
          </Link>
          <Link
            href="/login?role=doctor"
            className="w-full sm:w-auto rounded-2xl bg-white hover:bg-slate-50 text-navy font-black px-8 py-3.5 text-base border-2 border-slate-200"
          >
            أنا دكتور امتياز — عايز حالات
          </Link>
        </div>
        <p className="mt-4 text-xs font-bold text-slate-400">
          العلاج داخل عيادات الامتياز بالكلية أو المستشفى فقط — والطالب ودكتور الامتياز لا يدفعان شيئًا للمنصة
        </p>

        {/* إحصائيات */}
        <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-3xl mx-auto">
          {[
            { n: `${treated}`, t: 'حالة عُولجت عن طريق المنصة' },
            { n: `${doctors}`, t: 'دكتور امتياز موثّق' },
            { n: `${openCases}`, t: 'حالة مفتوحة دلوقتي' },
            { n: '100%', t: 'مجانًا للطالب والدكتور' },
          ].map((s) => (
            <div key={s.t} className="rounded-3xl bg-slate-50 border border-slate-100 p-4">
              <p className="font-black text-2xl sm:text-3xl text-teal-700">{ready ? s.n : '—'}</p>
              <p className="text-xs font-bold text-slate-500 mt-1">{s.t}</p>
            </div>
          ))}
        </div>
      </section>

      {/* المشكلة والحل */}
      <section className="bg-slate-50 border-y border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 grid md:grid-cols-2 gap-4">
          <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-6 sm:p-8">
            <p className="text-3xl">😟</p>
            <h2 className="mt-3 font-black text-xl text-navy">المشكلة</h2>
            <ul className="mt-4 space-y-3 text-sm font-medium text-slate-600 leading-relaxed">
              <li>• <b className="text-navy">الطالب لا يجد دكتور أسنان:</b> محتاج علاج مجاني أو بتكلفة رمزية، ومش عارف أي دكتور امتياز محتاج حالته، ولا إمتى ولا فين يروح.</li>
              <li>• <b className="text-navy">دكتور الامتياز لا يجد المريض المناسب:</b> مطالب بعدد محدد من الحالات من كل نوع عشان ينهي سنة الامتياز، وبيضيع وقته في البحث عن مرضى.</li>
              <li>• <b className="text-navy">التواصل يضيع:</b> الاتفاق بيكون شفهي «هتصل بك» أو «ابقى كلمني»، وبعدين حد بينسى فمفيش حاجة بتحصل.</li>
            </ul>
          </div>
          <div className="rounded-3xl bg-teal-600 text-white shadow-sm p-6 sm:p-8">
            <p className="text-3xl">🦷</p>
            <h2 className="mt-3 font-black text-xl">الحل: منصة سِنّة</h2>
            <p className="mt-4 text-sm font-medium leading-relaxed text-teal-50">
              الطالب يكتب مشكلته مرة واحدة، والمنصة تعرضها فقط على الدكاترة اللي محتاجين النوع ده من الحالات.
              ومن هنا كل حاجة بتتحول لحجز وتذكير وشات وتقييم — من غير الحاجة لتبادل أرقام الهواتف.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {CASE_TYPES.map((t) => (
                <span key={t} className="text-xs font-black bg-white/15 rounded-full px-3 py-1.5">{t}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* كيف تعمل */}
      <section id="how" className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <h2 className="font-black text-2xl sm:text-3xl text-navy text-center">إزاي تشتغل المنصة؟</h2>
        <p className="text-center text-sm font-medium text-slate-500 mt-2">الطالب والدكتور بيبدأوا من نقطتين مختلفتين ويلتقوا عند موعد مؤكد</p>
        <div className="mt-8 grid md:grid-cols-2 gap-4">
          <div className="rounded-3xl bg-slate-50 border border-slate-100 p-6 sm:p-8">
            <h3 className="font-black text-lg text-teal-700">🎓 رحلة الطالب</h3>
            <ol className="mt-5 space-y-4">
              {STUDENT_STEPS.map((s) => (
                <li key={s.n} className="flex gap-3">
                  <span className="shrink-0 w-8 h-8 rounded-full bg-teal-600 text-white font-black flex items-center justify-center">{s.n}</span>
                  <div>
                    <p className="font-black text-sm text-navy">{s.title}</p>
                    <p className="text-xs font-medium text-slate-500 leading-relaxed mt-0.5">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-3xl bg-slate-50 border border-slate-100 p-6 sm:p-8">
            <h3 className="font-black text-lg text-teal-700">🩺 رحلة دكتور الامتياز</h3>
            <ol className="mt-5 space-y-4">
              {DOCTOR_STEPS.map((s) => (
                <li key={s.n} className="flex gap-3">
                  <span className="shrink-0 w-8 h-8 rounded-full bg-navy text-white font-black flex items-center justify-center">{s.n}</span>
                  <div>
                    <p className="font-black text-sm text-navy">{s.title}</p>
                    <p className="text-xs font-medium text-slate-500 leading-relaxed mt-0.5">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* المميزات */}
      <section id="features" className="bg-slate-50 border-y border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <h2 className="font-black text-2xl sm:text-3xl text-navy text-center">المميزات الأساسية</h2>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                <p className="text-2xl">{f.icon}</p>
                <p className="mt-3 font-black text-sm text-navy">{f.title}</p>
                <p className="mt-1.5 text-xs font-medium text-slate-500 leading-relaxed">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* الثقة والأمان */}
      <section id="trust" className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <h2 className="font-black text-2xl sm:text-3xl text-navy text-center">الثقة والأمان والالتزام</h2>
        <p className="text-center text-sm font-medium text-slate-500 mt-2">نجاح المنصة يعتمد على إن الطالب يثق في الدكتور، وإن الطرفين يلتزموا بالمواعيد</p>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TRUST.map((t) => (
            <div key={t.title} className="rounded-3xl bg-white border border-teal-100 shadow-sm p-5">
              <p className="text-2xl">{t.icon}</p>
              <p className="mt-3 font-black text-sm text-navy">{t.title}</p>
              <p className="mt-1.5 text-xs font-medium text-slate-500 leading-relaxed">{t.text}</p>
            </div>
          ))}
          <div className="rounded-3xl bg-teal-600 text-white shadow-sm p-5 flex flex-col justify-center">
            <p className="font-black text-lg">الموعد الملغى يعود متاحًا فورًا</p>
            <p className="mt-1.5 text-xs font-medium leading-relaxed text-teal-50">
              لو حد لغى قبل الموعد بـ 24 ساعة، المعاد بيرجع فاضي على طول لطالب تاني — مفيش مواعيد بتضيع.
            </p>
          </div>
        </div>
      </section>

      {/* خطة الإطلاق */}
      <section id="launch" className="bg-slate-50 border-y border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <h2 className="font-black text-2xl sm:text-3xl text-navy text-center">خطة الإطلاق في قنا</h2>
          <p className="text-center text-sm font-medium text-slate-500 mt-2">نبدأ صغيرين داخل جامعة جنوب الوادي، وبعدين نتوسع بعد ما نثبت نجاحنا</p>
          <div className="mt-8 grid sm:grid-cols-3 gap-4">
            {[
              { n: 'المرحلة 1', t: 'جامعة جنوب الوادي', d: 'التجهيز وعرض الفكرة على إدارة كلية طب الأسنان ومنسقي الامتياز، وبناء النسخة الأولى، وتجربة محدودة مع مجموعة صغيرة من الدكاترة والطلاب.' },
              { n: 'المرحلة 2', t: 'الإطلاق في الجامعة', d: 'النشر في جروبات الكليات واتحادات الطلاب، وملصقات بكود QR في المدن الجامعية وعيادات الامتياز.' },
              { n: 'المرحلة 3', t: 'التوسع', d: 'فتح المنصة لأهل قنا بشكل عام، ثم لمحافظات أخرى بها كليات طب أسنان.' },
            ].map((s) => (
              <div key={s.t} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-6">
                <p className="text-xs font-black text-teal-700 bg-teal-50 rounded-full inline-block px-3 py-1">{s.n}</p>
                <p className="mt-3 font-black text-base text-navy">{s.t}</p>
                <p className="mt-1.5 text-xs font-medium text-slate-500 leading-relaxed">{s.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link href="/login" className="inline-block rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black px-8 py-3.5 shadow-lg shadow-teal-600/20">
              ابدأ دلوقتي — سجّل حسابك
            </Link>
          </div>
        </div>
      </section>

      <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-8 text-center">
        <p className="font-black text-navy">🦷 سِنّة — منصة علاج الأسنان لطلاب قنا</p>
        <p className="text-xs font-medium text-slate-400 mt-1">جامعة جنوب الوادي — قنا • الطالب ودكتور الامتياز لا يدفعان شيئًا للمنصة</p>
      </footer>
    </div>
  );
}
