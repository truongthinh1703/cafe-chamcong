import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        espresso: {
          50: '#faf6f2',
          100: '#f3ebe0',
          200: '#e5d4bf',
          300: '#d3b593',
          400: '#bf9266',
          500: '#b07847',
          600: '#9c6239',
          700: '#7f4c2f',
          800: '#683f2b',
          900: '#4a2c1d',
          950: '#2c1810',
        },
        cream: {
          50: '#fdfbf7',
          100: '#f9f4eb',
          200: '#f2e7d5',
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
