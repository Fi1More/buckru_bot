/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#F3F1F9', surf: '#FFFFFF', ink: '#1B1430', mut: '#8B87A0', line: '#E9E4F4',
        pri: '#7C3AED', pri2: '#A855F7', mag: '#C026D3', vio: '#6D28D9',
        grn: '#16A34A', amb: '#F59E0B', red: '#EF4444', blu: '#3B82F6'
      },
      fontFamily: { sans: ['Nunito', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '18px', btn: '14px' }
    }
  },
  plugins: []
};
