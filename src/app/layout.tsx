import type { Metadata } from 'next';
import { Cairo } from 'next/font/google';
import './globals.css';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '600', '700', '800', '900'],
  variable: '--font-cairo',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'سِنّة | منصة علاج الأسنان لطلاب جامعة جنوب الوادي',
  description:
    'سِنّة بتربط طلاب قنا المحتاجين علاج أسنان مجاني بدكاترة الامتياز المحتاجين حالات — حجز مواعيد، مطابقة تلقائية، شات، وتقييم. العلاج داخل عيادات الامتياز بالكلية أو المستشفى فقط.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={cairo.variable}>
      <body className="bg-white text-navy antialiased">{children}</body>
    </html>
  );
}
