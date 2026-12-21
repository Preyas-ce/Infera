/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F5F0',
        paper: '#FFFFFF',
        border: '#E4E0D8',
        ink: '#1A1918',
        muted: '#5C5852',
        forest: '#1B3B36',
        terracotta: '#C95232',
        confirmed: {
          bg: '#E6F2EC',
          text: '#2D6A4F',
        },
        unclear: {
          bg: '#FDF3E3',
          text: '#9A5B13',
        },
        missing: {
          bg: '#FBEAE8',
          text: '#A63429',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
