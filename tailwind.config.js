/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#F3F1F9',
        surface: '#FFFFFF',
        ink: '#1B1430',
        muted: '#8B87A0',
        line: '#E9E4F4',
        primary: {
          DEFAULT: '#7C3AED',
          light: '#A855F7',
          deep: '#6D28D9',
          magenta: '#C026D3',
        },
        ok: '#16A34A',
        warn: '#F59E0B',
        bad: '#EF4444',
        info: '#3B82F6',
      },
      borderRadius: {
        card: '20px',
        btn: '14px',
        pill: '999px',
      },
      fontFamily: {
        sans: ['Nunito', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 6px 24px -8px rgba(124, 58, 237, 0.18)',
        pop: '0 12px 32px -8px rgba(124, 58, 237, 0.35)',
        sheet: '0 -12px 40px -8px rgba(27, 20, 48, 0.25)',
      },
      backgroundImage: {
        hero: 'linear-gradient(135deg, #A855F7 0%, #7C3AED 55%, #6D28D9 100%)',
        mesh: 'radial-gradient(at 20% 20%, #4c1d95 0px, transparent 55%), radial-gradient(at 80% 10%, #6D28D9 0px, transparent 50%), radial-gradient(at 70% 80%, #701a75 0px, transparent 55%), radial-gradient(at 10% 90%, #312e81 0px, transparent 50%), #1e1b4b',
      },
      keyframes: {
        bob: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        sheetUp: {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        riseIn: {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        bob: 'bob 2.4s ease-in-out infinite',
        sheetUp: 'sheetUp .32s cubic-bezier(.22,1,.36,1)',
        fadeIn: 'fadeIn .25s ease-out',
        riseIn: 'riseIn .4s cubic-bezier(.22,1,.36,1) both',
      },
    },
  },
  plugins: [],
};
