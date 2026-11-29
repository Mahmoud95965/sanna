import { useEffect, useState } from 'react';

// ===== الأنواع =====
export type Role = 'student' | 'doctor';
export type CaseType = 'حشو' | 'علاج عصب' | 'خلع' | 'تنظيف' | 'تركيبات';
export const CASE_TYPES: CaseType[] = ['حشو', 'علاج عصب', 'خلع', 'تنظيف', 'تركيبات'];

export interface User {
  id: string;
  name: string;
  role: Role;
  faculty: string;
  email: string;
  password: string;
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

export interface DB {
  users: User[];
  doctorProfiles: DoctorProfile[];
  cases: DentalCase[];
  slots: Slot[];
  appointments: Appointment[];
  messages: ChatMessage[];
  ratings: Rating[];
  sessionId: string | null;
}

// ===== أدوات =====
const KEY = 'sanna_db_v2';

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}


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
  return r.done < r.required;
}

// المطابقة: فقط الدكاترة الموثقين اللي لسه ينقصهم نوع الحالة
export function matchingDoctors(db: DB, type: CaseType): User[] {
  return db.users.filter((u) => {
    if (u.role !== 'doctor' || !u.verified) return false;
    const p = db.doctorProfiles.find((x) => x.userId === u.id);
    return p ? doctorNeedsType(p, type) : false;
  });
}

export function doctorProfile(db: DB, userId: string): DoctorProfile | undefined {
  return db.doctorProfiles.find((p) => p.userId === userId);
}

export function userById(db: DB, id: string): User | undefined {
  return db.users.find((u) => u.id === id);
}

export function caseById(db: DB, id: string): DentalCase | undefined {
  return db.cases.find((c) => c.id === id);
}

// نسبة التزام الطالب: المواعيد المكتملة من إجمالي المكتمل + الغائب
export function attendanceRate(db: DB, studentId: string): number | null {
  const done = db.appointments.filter((a) => a.studentId === studentId && a.status === 'completed').length;
  const missed = db.appointments.filter((a) => a.studentId === studentId && a.status === 'no-show').length;
  if (done + missed === 0) return null;
  return Math.round((done / (done + missed)) * 100);
}

// ===== قاعدة بيانات فاضية =====
// المنصة بتبدأ فاضية تمامًا — مفيش أي بيانات وهمية. المستخدمون الحقيقيون
// بيسجلوا حساباتهم، والحالات والمواعيد بتتكون من استخدامهم الفعلي.
export function emptyDB(): DB {
  return {
    users: [],
    doctorProfiles: [],
    cases: [],
    slots: [],
    appointments: [],
    messages: [],
    ratings: [],
    sessionId: null,
  };
}


export function loadDB(): DB {
  if (typeof window === 'undefined') return emptyDB();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.cases)) return parsed;
    }
  } catch {
    // تجاهل وارجع لقاعدة فاضية
  }
  try {
    localStorage.removeItem('sanna_db_v1');
  } catch {
    // تجاهل
  }
  const db = emptyDB();
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // تجاهل
  }
  return db;
}

export function saveDB(db: DB): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // تجاهل
  }
}

// هوك: قاعدة البيانات + حفظ تلقائي + تحميل من localStorage بعد أول رسم (عشان ميحصلش hydration mismatch)
export function useDB(): [DB, (updater: (db: DB) => DB) => void, boolean] {
  const [db, setDb] = useState<DB>(() => emptyDB());
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setDb(loadDB());
    setReady(true);
  }, []);
  const update = (updater: (db: DB) => DB) => {
    setDb((prev) => {
      const next = updater(structuredClone(prev));
      saveDB(next);
      return next;
    });
  };
  return [db, update, ready];
}

export function currentUser(db: DB): User | null {
  if (!db.sessionId) return null;
  return db.users.find((u) => u.id === db.sessionId) || null;
}
