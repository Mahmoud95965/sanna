import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-cairo)', 'Tajawal', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: '#0f2a43',
        ink: '#12324f',
      },
    },
  },
  plugins: [],
};
export default config;
