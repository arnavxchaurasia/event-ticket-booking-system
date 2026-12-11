import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'var(--ink)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        line: 'var(--line)',
        text: 'var(--text)',
        'text-dim': 'var(--text-dim)',
        accent: 'var(--accent)',
        'accent-ink': 'var(--accent-ink)',
        go: 'var(--go)',
        warn: 'var(--warn)',
        stop: 'var(--stop)',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'sans-serif'],
        sans: ['"Hanken Grotesk"', 'sans-serif'],
      },
      borderRadius: {
        card: 'var(--radius)',
        input: '10px',
      },
    },
  },
  plugins: [],
} satisfies Config;
