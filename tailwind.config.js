// Colours point to CSS variables in index.html, so the dark / light theme switch changes them all at once.
const c = (n) => `rgb(var(--${n}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        slate: { 50: c('s50'), 100: c('s100'), 200: c('s200'), 300: c('s300'), 400: c('s400'), 500: c('s500'), 600: c('s600'), 700: c('s700'), 800: c('s800'), 900: c('s900'), 950: c('s950') },
        amber: { 300: c('amber300'), 400: c('amber400'), 500: c('amber500'), 600: c('amber600') },
        emerald: { 400: c('emerald400') }, rose: { 400: c('rose400') },
        blue: { 300: c('blue300'), 400: c('blue400') }, orange: { 400: c('orange400') },
      },
    },
  },
  plugins: [],
};
