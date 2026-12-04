import type { Config } from 'tailwindcss'

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // "navy" token is repurposed as the VEIL dark palette:
        // misty, charcoal forest-greens for all backgrounds, panels and borders.
        navy: {
          50: '#f2f5f2',
          100: '#dfe6e0',
          200: '#bcc8bd',
          300: '#93a295',
          400: '#6b7d6e',
          500: '#4e5f51',
          600: '#3c4a3e',
          700: '#2d3730',
          800: '#1a211c',
          900: '#121713',
          950: '#0a0e0b',
        },
        // "gold" token is repurposed as the VEIL forest-green accent:
        // the muted, mossy, hand-painted green from the poster title.
        gold: {
          50: '#f0f4ee',
          100: '#dde8d8',
          200: '#bdd0b5',
          300: '#9ab78f',
          400: '#7a9c6d',
          500: '#5f8152',
          600: '#4b6841',
          700: '#3d5435',
          800: '#33462e',
          900: '#2b3a28',
          950: '#141c12',
        },
        // Pale moonlight, used for the moon and warm highlights.
        moon: {
          light: '#f6efcf',
          DEFAULT: '#e8d89a',
          glow: '#cbb876',
        },
        // Cold spectral mist for fog layers and "beyond the veil" glows.
        mist: {
          100: '#e8efe9',
          300: '#b7c6ba',
          500: '#8a9b8d',
        },
      },
      fontFamily: {
        // Big haunted brand title
        creepy: ['"Creepster"', 'cursive'],
        // Elegant gothic headings
        display: ['"Cinzel Decorative"', '"Cinzel"', 'serif'],
        serifAlt: ['"Cinzel"', 'serif'],
        body: ['"Inter"', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'signal': 'signal 2s ease-in-out infinite',
        'glow': 'glow 2.5s ease-in-out infinite alternate',
        'fog': 'fog 40s linear infinite',
        'fog-slow': 'fog 70s linear infinite',
        'flicker': 'flicker 4s linear infinite',
        'sway': 'sway 6s ease-in-out infinite',
        'roam': 'roam 20s ease-in-out infinite',
        'aurora': 'aurora 24s ease-in-out infinite',
      },
      keyframes: {
        signal: {
          '0%, 100%': { opacity: '0.4' },
          '50%': { opacity: '1' },
        },
        glow: {
          '0%': { boxShadow: '0 0 8px rgba(116, 192, 138, 0.25)' },
          '100%': { boxShadow: '0 0 28px rgba(116, 192, 138, 0.55)' },
        },
        fog: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        flicker: {
          '0%, 100%': { opacity: '1' },
          '41%': { opacity: '1' },
          '42%': { opacity: '0.5' },
          '43%': { opacity: '1' },
          '45%': { opacity: '0.3' },
          '46%': { opacity: '1' },
          '70%': { opacity: '0.7' },
          '71%': { opacity: '1' },
        },
        sway: {
          '0%, 100%': { transform: 'rotate(-1.5deg)' },
          '50%': { transform: 'rotate(1.5deg)' },
        },
        sweep: {
          '0%': { left: '5%' },
          '50%': { left: '90%' },
          '100%': { left: '5%' },
        },
        // Free-roaming path for background sparks, driven by per-spark
        // CSS vars (--x1/--y1 ... --x3/--y3) so each one wanders differently.
        roam: {
          '0%':   { transform: 'translate(0, 0)' },
          '25%':  { transform: 'translate(var(--x1, 10vw), var(--y1, -10vh))' },
          '50%':  { transform: 'translate(var(--x2, -12vw), var(--y2, 8vh))' },
          '75%':  { transform: 'translate(var(--x3, 8vw), var(--y3, 12vh))' },
          '100%': { transform: 'translate(0, 0)' },
        },
        // Large soft glow that slowly pans/breathes across the backdrop.
        aurora: {
          '0%':   { transform: 'translate(-8%, -6%) scale(1)',   opacity: '0.55' },
          '50%':  { transform: 'translate(8%, 6%) scale(1.25)',  opacity: '0.9' },
          '100%': { transform: 'translate(-8%, -6%) scale(1)',   opacity: '0.55' },
        },
      },
    },
  },
  plugins: [],
} satisfies Config
