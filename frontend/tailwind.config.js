/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          main: '#121212',
          secondary: '#1E1E1E',
          card: '#252525',
          input: '#2A2A2A',
        },
        brand: {
          purple: '#7C3AED',
          hover: '#6D28D9',
          light: '#A78BFA',
        },
        text: {
          primary: '#FFFFFF',
          secondary: '#B3B3B3',
          muted: '#808080',
        },
        status: {
          online: '#22C55E',
          error: '#EF4444',
          warning: '#F59E0B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      keyframes: {
        floatUp: {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.8)' },
          '20%': { opacity: '1', transform: 'translateY(-10px) scale(1.15)' },
          '100%': { opacity: '0', transform: 'translateY(-120px) scale(0.95)' },
        },
        pulseBar: {
          '0%, 100%': { transform: 'scaleY(0.35)' },
          '50%': { transform: 'scaleY(1)' },
        },
      },
      animation: {
        floatUp: 'floatUp 2.2s ease-out forwards',
        pulseBar: 'pulseBar 0.9s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
