import { useEffect, useState } from 'react';
import { supabase } from './supabase';

// ===== الأنواع =====
export type Role = 'student' | 'doctor';
export type CaseType = 'حشو' | 'علاج عصب' | 'خلع' | 'تنظيف' | 'تركيبات';
export const CASE_TYPES: CaseType[] = ['حشو', 'علاج عصب', 'خلع', 'تنظيف', 'تركيبات'];

// الملف الشخصي — صف في جدول profiles (البيانات المشتركة لكل الحسابات).
// الإيميل وكلمة السر في Supabase Auth فقط، مش هنا.
export interface User {
  id: string;
  name: string;
  role: Role;
  faculty: string;
  verified: boolean; // دكتور موثّق بكارنيه الامتياز (للطالب دايمًا true)
}

export interface Requirement {
  done: number;
  required: number;
}

export interface DoctorProfile {
  userId: string;
  requirements: Record<CaseType, Requirement>;
  ratingAvg: number;
  ratingCount: number;
}

export const DEFAULT_REQUIREMENTS: Record<CaseType, Requirement> = {
  'حشو': { done: 0, required: 10 },
  'علاج عصب': { done: 0, required: 5 },
  'خلع': { done: 0, required: 5 },
  'تنظيف': { done: 0, required: 8 },
  'تركيبات': { done: 0, required: 4 },
};

export type CaseStatus = 'open' | 'booked' | 'treated' | 'cancelled';
export interface DentalCase {
  id: string;
  studentId: string;
  studentName: string;
  type: CaseType;
  tooth: string;
  description: string;
  pain: number; // 1-5
  status: CaseStatus;
  createdAt: string;
}

export interface Slot {
  id: string;
  doctorId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  clinic: string;
  status: 'free' | 'booked';
}

export type ApptStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
export interface Appointment {
  id: string;
  doctorId: string;
  studentId: string;
  caseId: string;
  date: string;
  time: string;
  clinic: string;
  status: ApptStatus;
  proposedBy: 'student' | 'doctor';
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  appointmentId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface Rating {
  id: string;
  appointmentId: string;
  doctorId: string;
  studentId: string;
  stars: number;
  comment: string;
  createdAt: string;
}

// ===== تحويل صفوف Supabase (snake_case) لأنواع التطبيق (camelCase) =====
export function mapProfile(row: any): User {
  return {
    id: row.id,
    name: row.name,
    role: row.role as Role,
    faculty: row.faculty ?? '',
    verified: !!row.verified,
  };
}

export function mapDoctorProfile(row: any): DoctorProfile {
  return {
    userId: row.user_id,
    requirements: (row.requirements ?? DEFAULT_REQUIREMENTS) as Record<CaseType, Requirement>,
    ratingAvg: Number(row.rating_avg ?? 0),
    ratingCount: row.rating_count ?? 0,
  };
}

export function mapCase(row: any): DentalCase {
  return {
    id: row.id,
    studentId: row.student_id,
    studentName: row.student_name,
    type: row.type as CaseType,
    tooth: row.tooth ?? '',
    description: row.description ?? '',
    pain: row.pain ?? 1,
    status: row.status as CaseStatus,
    createdAt: row.created_at,
  };
}

export function mapSlot(row: any): Slot {
  return {
    id: row.id,
    doctorId: row.doctor_id,
    date: row.date,
    time: row.time,
    clinic: row.clinic,
    status: row.status as 'free' | 'booked',
  };
}

export function mapAppointment(row: any): Appointment {
  return {
    id: row.id,
    doctorId: row.doctor_id,
    studentId: row.student_id,
    caseId: row.case_id,
    date: row.date,
    time: row.time,
    clinic: row.clinic,
    status: row.status as ApptStatus,
    proposedBy: row.proposed_by as 'student' | 'doctor',
    createdAt: row.created_at,
  };
}

export function mapMessage(row: any): ChatMessage {
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    text: row.text,
    createdAt: row.created_at,
  };
}

export function mapRating(row: any): Rating {
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    doctorId: row.doctor_id,
    studentId: row.student_id,
    stars: row.stars,
    comment: row.comment ?? '',
    createdAt: row.created_at,
  };
}

// ===== أدوات نقية =====
export function fmtDate(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function apptDateTime(a: Appointment): Date {
  return new Date(`${a.date}T${a.time}:00`);
}

// الإلغاء مسموح حتى 24 ساعة قبل الموعد فقط
export function canCancel(a: Appointment): boolean {
  return apptDateTime(a).getTime() - Date.now() >= 24 * 60 * 60 * 1000;
}

// الدكتور لسه محتاج النوع ده؟ (لم يكمل متطلبه)
export function doctorNeedsType(p: DoctorProfile, type: CaseType): boolean {
  const r = p.requirements[type];
  if (!r) return false;
  return r.done < r.required;
}

// نسبة التزام الطالب: المواعيد المكتملة من إجمالي المكتمل + الغائب
export function attendanceRate(appts: Appointment[]): number | null {
  const done = appts.filter((a) => a.status === 'completed').length;
  const missed = appts.filter((a) => a.status === 'no-show').length;
  if (done + missed === 0) return null;
  return Math.round((done / (done + missed)) * 100);
}

// ===== المصادقة (Supabase Auth) =====
function authErrorMessage(raw: string): string {
  if (raw.includes('User already registered')) return 'الإيميل ده مسجل قبل كده — سجّل دخول بيه.';
  if (raw.includes('Invalid login credentials')) return 'الإيميل أو كلمة السر غلط.';
  if (raw.includes('Email not confirmed')) return 'الإيميل لسه متفعلش — فعّله من الرسالة اللي وصلتك.';
  if (raw.includes('Password should be at least 6 characters')) return 'كلمة السر لازم تكون 6 حروف على الأقل.';
  if (raw.includes('invalid email') || raw.includes('Unable to validate email')) return 'اكتب إيميل صحيح.';
  return 'حصلت مشكلة — حاول تاني.';
}

// هوك: المستخدم الحالي (الجلسة + صف profiles) — null لو مش مسجل دخول.
export function useAuth(): { user: User | null; ready: boolean } {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const loadProfile = async (authUserId: string | null) => {
      if (!authUserId) {
        if (alive) {
          setUser(null);
          setReady(true);
        }
        return;
      }
      const { data } = await supabase.from('profiles').select('*').eq('id', authUserId).single();
      if (!alive) return;
      setUser(data ? mapProfile(data) : null);
      setReady(true);
    };
    supabase.auth.getSession().then(({ data }) => {
      void loadProfile(data.session?.user?.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadProfile(session?.user?.id ?? null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, ready };
}

export async function signUpAccount(opts: {
  email: string;
  password: string;
  name: string;
  faculty: string;
  role: Role;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const { data, error } = await supabase.auth.signUp({ email: opts.email, password: opts.password });
  if (error) return { ok: false, message: authErrorMessage(error.message) };
  // Supabase بيرجع identities فاضية لما الإيميل يكون مسجل قبل كده
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    return { ok: false, message: 'الإيميل ده مسجل قبل كده — سجّل دخول بيه.' };
  }
  // تأكيد الإيميل متوقف في إعدادات Auth، فـ signUp بيرجع جلسة على طول.
  // لو مرجعش جلسة، نحاول نسجل دخول فورًا.
  let userId = data.user?.id ?? null;
  if (!data.session) {
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: opts.email,
      password: opts.password,
    });
    if (signInError || !signInData.user) {
      return { ok: false, message: 'تم إنشاء الحساب — فعّل إيميلك من الرسالة اللي وصلتك وبعدين سجّل دخولك.' };
    }
    userId = signInData.user.id;
  }
  if (!userId) return { ok: false, message: 'حصلت مشكلة أثناء إنشاء الحساب — حاول تاني.' };
  const { error: profileError } = await supabase.from('profiles').insert({
    id: userId,
    role: opts.role,
    name: opts.name,
    faculty: opts.faculty,
    verified: opts.role === 'student',
  });
  if (profileError) return { ok: false, message: 'حصلت مشكلة أثناء حفظ بيانات الحساب — حاول تاني.' };
  if (opts.role === 'doctor') {
    const { error: dpError } = await supabase.from('doctor_profiles').insert({ user_id: userId });
    if (dpError) return { ok: false, message: 'حصلت مشكلة أثناء إنشاء ملف الدكتور — حاول تاني.' };
  }
  return { ok: true };
}

export async function signInAccount(
  email: string,
  password: string,
): Promise<{ ok: true; user: User } | { ok: false; message: string }> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { ok: false, message: authErrorMessage(error?.message ?? '') };
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
  if (!profile) return { ok: false, message: 'حسابك ناقص بيانات الملف الشخصي — تواصل مع إدارة المنصة.' };
  return { ok: true, user: mapProfile(profile) };
}

export async function signOutUser(): Promise<void> {
  await supabase.auth.signOut();
}

// ===== جلب بيانات مشتركة =====
export async function fetchDoctorProfile(userId: string): Promise<DoctorProfile | null> {
  const { data } = await supabase.from('doctor_profiles').select('*').eq('user_id', userId).single();
  return data ? mapDoctorProfile(data) : null;
}

export async function fetchProfilesByIds(ids: string[]): Promise<User[]> {
  if (ids.length === 0) return [];
  const { data } = await supabase.from('profiles').select('*').in('id', ids);
  return (data ?? []).map(mapProfile);
}
