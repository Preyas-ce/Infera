/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Neutrals (Violet Clarity)
        canvas: '#F5F3FB',
        paper: '#FFFFFF',
        border: '#E6E1F0',
        ink: '#211B35',
        muted: '#625B73',

        // Primary brand
        plum: '#211B35',
        iris: {
          DEFAULT: '#6652D9',
          deep: '#4D3BB3',
          soft: '#EFEBFD',
        },
        citrus: '#D9ED79',
        coral: '#FF786B',

        // Semantic classification (separate from brand)
        confirmed: {
          bg: '#E3F4ED',
          text: '#1C705A',
        },
        unclear: {
          bg: '#FFF1D9',
          text: '#86520A',
        },
        missing: {
          bg: '#FBE8EC',
          text: '#A33D50',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Gujarati"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Gujarati"',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(33, 27, 53, 0.04), 0 8px 24px -16px rgba(33, 27, 53, 0.08)',
        elevated: '0 12px 36px -18px rgba(33, 27, 53, 0.16)',
      },
    },
  },
  plugins: [],
};
