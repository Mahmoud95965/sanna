import { createClient } from '@supabase/supabase-js';

// عميل المتصفح لـ Supabase — المفاتيح من متغيرات البيئة فقط (Vercel / .env.local).
// لا يوجد أي مفتاح حقيقي مكتوب هنا أبدًا. لو المتغيرات مش موجودة (مثلًا أثناء
// البناء من غير إعداد)، بنستخدم قيمًا وهمية عشان التطبيق يتبني ويفتح بدل ما
// يعطل عند التحميل — وعمليات الدخول هترجع خطأ واضح لحد ما تُضبط المتغيرات.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// تنظيف بيانات النسخة المحلية القديمة (localStorage) من أول تحميل في المتصفح —
// المنصة دلوقتي شغالة على Supabase، وأي بيانات قديمة محلية بتتمسح.
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('sanna_db_v2');
    localStorage.removeItem('sanna_db_v1');
  } catch {
    // تجاهل
  }
}
