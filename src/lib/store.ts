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
const KEY = 'sanna_db_v1';
export const DEMO_PASSWORD = '123456';

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function dayOffset(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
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

// ===== البيانات التجريبية =====
const CLINIC_A = 'عيادة الامتياز — كلية طب الأسنان';
const CLINIC_B = 'مستشفى جامعة جنوب الوادي';

function req(done: number, required: number): Requirement {
  return { done, required };
}

export function seedDB(): DB {
  const doctors: User[] = [
    { id: 'd1', name: 'د. أحمد محمد علي', role: 'doctor', faculty: 'كلية طب الأسنان', email: 'ahmed.mohamed@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 'd2', name: 'د. سارة علي حسن', role: 'doctor', faculty: 'كلية طب الأسنان', email: 'sara.ali@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 'd3', name: 'د. محمد مصطفى أحمد', role: 'doctor', faculty: 'كلية طب الأسنان', email: 'mohamed.mostafa@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 'd4', name: 'د. نورا خالد إبراهيم', role: 'doctor', faculty: 'كلية طب الأسنان', email: 'noura.khaled@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 'd5', name: 'د. عمر سيد عبد الله', role: 'doctor', faculty: 'كلية طب الأسنان', email: 'omar.sayed@sinnna.demo', password: DEMO_PASSWORD, verified: false },
  ];
  const students: User[] = [
    { id: 's1', name: 'محمود أحمد', role: 'student', faculty: 'كلية الهندسة', email: 'mahmoud.ahmed@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 's2', name: 'فاطمة الزهراء', role: 'student', faculty: 'كلية التجارة', email: 'fatma.zahra@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 's3', name: 'أحمد سامي', role: 'student', faculty: 'كلية الآداب', email: 'ahmed.samy@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 's4', name: 'مريم حسن', role: 'student', faculty: 'كلية العلوم', email: 'mariam.hassan@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 's5', name: 'خالد عبد الرحمن', role: 'student', faculty: 'كلية التربية', email: 'khaled.abdel@sinnna.demo', password: DEMO_PASSWORD, verified: true },
    { id: 's6', name: 'آية محمد', role: 'student', faculty: 'كلية الحقوق', email: 'aya.mohamed@sinnna.demo', password: DEMO_PASSWORD, verified: true },
  ];
  return {
    users: [...doctors, ...students],
    doctorProfiles: [
      { userId: 'd1', requirements: { 'حشو': req(8, 10), 'علاج عصب': req(3, 5), 'خلع': req(5, 5), 'تنظيف': req(6, 8), 'تركيبات': req(1, 4) }, ratingAvg: 5, ratingCount: 1 },
      { userId: 'd2', requirements: { 'حشو': req(4, 10), 'علاج عصب': req(5, 5), 'خلع': req(2, 5), 'تنظيف': req(8, 8), 'تركيبات': req(0, 4) }, ratingAvg: 0, ratingCount: 0 },
      { userId: 'd3', requirements: { 'حشو': req(10, 10), 'علاج عصب': req(2, 5), 'خلع': req(4, 5), 'تنظيف': req(3, 8), 'تركيبات': req(2, 4) }, ratingAvg: 0, ratingCount: 0 },
      { userId: 'd4', requirements: { 'حشو': req(2, 10), 'علاج عصب': req(1, 5), 'خلع': req(1, 5), 'تنظيف': req(2, 8), 'تركيبات': req(0, 4) }, ratingAvg: 0, ratingCount: 0 },
      { userId: 'd5', requirements: { 'حشو': req(6, 10), 'علاج عصب': req(4, 5), 'خلع': req(5, 5), 'تنظيف': req(5, 8), 'تركيبات': req(3, 4) }, ratingAvg: 0, ratingCount: 0 },
    ],
    cases: [
      { id: 'c1', studentId: 's1', studentName: 'محمود أحمد', type: 'حشو', tooth: 'الضرس العلوي الأيمن', description: 'تسوس في الضرس العلوي الأيمن، الألم بيزيد مع الحلويات والمشروبات الباردة.', pain: 3, status: 'open', createdAt: new Date().toISOString() },
      { id: 'c2', studentId: 's2', studentName: 'فاطمة الزهراء', type: 'علاج عصب', tooth: 'الضرس السفلي الأيسر', description: 'ألم شديد مستمر في الضرس السفلي الأيسر، بيصحيني من النوم.', pain: 5, status: 'open', createdAt: new Date().toISOString() },
      { id: 'c3', studentId: 's3', studentName: 'أحمد سامي', type: 'تنظيف', tooth: 'كل الأسنان', description: 'محتاج تنظيف وتلميع للأسنان، فيه جير متراكم.', pain: 1, status: 'booked', createdAt: new Date().toISOString() },
      { id: 'c4', studentId: 's4', studentName: 'مريم حسن', type: 'خلع', tooth: 'ضرس العقل السفلي', description: 'ضرس العقل طالع معوج وبيوجعني، الدكتور قالي لازم يتخلع.', pain: 4, status: 'open', createdAt: new Date().toISOString() },
      { id: 'c5', studentId: 's5', studentName: 'خالد عبد الرحمن', type: 'تركيبات', tooth: 'الأسنان الأمامية', description: 'سنة أمامية مكسورة بعد خبطة، محتاج تركيبة.', pain: 2, status: 'open', createdAt: new Date().toISOString() },
      { id: 'c6', studentId: 's6', studentName: 'آية محمد', type: 'حشو', tooth: 'الضرس العلوي الأيسر', description: 'تسوس بسيط في الضرس العلوي الأيسر.', pain: 2, status: 'treated', createdAt: new Date().toISOString() },
    ],
    slots: [
      { id: 'sl1', doctorId: 'd1', date: dayOffset(1), time: '10:00', clinic: CLINIC_A, status: 'free' },
      { id: 'sl2', doctorId: 'd1', date: dayOffset(1), time: '12:00', clinic: CLINIC_A, status: 'free' },
      { id: 'sl3', doctorId: 'd1', date: dayOffset(2), time: '10:00', clinic: CLINIC_B, status: 'free' },
      { id: 'sl4', doctorId: 'd2', date: dayOffset(1), time: '11:00', clinic: CLINIC_A, status: 'free' },
      { id: 'sl5', doctorId: 'd2', date: dayOffset(2), time: '12:00', clinic: CLINIC_A, status: 'booked' },
      { id: 'sl6', doctorId: 'd3', date: dayOffset(1), time: '14:00', clinic: CLINIC_B, status: 'free' },
      { id: 'sl7', doctorId: 'd3', date: dayOffset(3), time: '10:00', clinic: CLINIC_A, status: 'free' },
      { id: 'sl8', doctorId: 'd4', date: dayOffset(2), time: '09:00', clinic: CLINIC_A, status: 'free' },
      { id: 'sl9', doctorId: 'd4', date: dayOffset(2), time: '13:00', clinic: CLINIC_B, status: 'free' },
      { id: 'sl10', doctorId: 'd5', date: dayOffset(1), time: '15:00', clinic: CLINIC_A, status: 'free' },
    ],
    appointments: [
      {
        id: 'a1', doctorId: 'd2', studentId: 's3', caseId: 'c3',
        date: dayOffset(2), time: '12:00', clinic: CLINIC_A,
        status: 'confirmed', proposedBy: 'student', createdAt: new Date().toISOString(),
      },
      {
        id: 'a2', doctorId: 'd1', studentId: 's6', caseId: 'c6',
        date: dayOffset(-2), time: '10:00', clinic: CLINIC_A,
        status: 'completed', proposedBy: 'student', createdAt: new Date().toISOString(),
      },
      {
        id: 'a3', doctorId: 'd4', studentId: 's1', caseId: 'c1',
        date: dayOffset(3), time: '09:00', clinic: CLINIC_A,
        status: 'pending', proposedBy: 'doctor', createdAt: new Date().toISOString(),
      },
    ],
    messages: [
      { id: 'm1', appointmentId: 'a1', senderId: 's3', senderName: 'أحمد سامي', text: 'السلام عليكم يا دكتور، أنا حجزت معاد التنظيف يوم ' + dayOffset(2) + ' الساعة 12، أجي على عيادة الكلية على طول؟', createdAt: new Date().toISOString() },
      { id: 'm2', appointmentId: 'a1', senderId: 'd2', senderName: 'د. سارة علي حسن', text: 'وعليكم السلام، أيوه تشرفنا في عيادة الامتياز بالكلية، الدور الأول. لو تقدر تيجي قبل المعاد بعشر دقايق يبقى تمام.', createdAt: new Date().toISOString() },
      { id: 'm3', appointmentId: 'a1', senderId: 's3', senderName: 'أحمد سامي', text: 'تمام يا دكتور، إن شاء الله هكون موجود. شكرًا لحضرتك.', createdAt: new Date().toISOString() },
    ],
    ratings: [
      { id: 'r1', appointmentId: 'a2', doctorId: 'd1', studentId: 's6', stars: 5, comment: 'دكتور أحمد ممتاز، الحشو تم بسرعة ومن غير ألم خالص. شكرًا جدًا.', createdAt: new Date().toISOString() },
    ],
    sessionId: null,
  };
}

// ===== التخزين =====
export function loadDB(): DB {
  if (typeof window === 'undefined') return seedDB();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.cases)) return parsed;
    }
  } catch {
    // تجاهل وارجع للبيانات التجريبية
  }
  const db = seedDB();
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
  const [db, setDb] = useState<DB>(() => seedDB());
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

export function resetDemo(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(KEY);
}
