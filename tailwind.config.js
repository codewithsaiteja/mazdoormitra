/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./src/pages/**/*.{js,jsx}",
    "./src/components/**/*.{js,jsx}",
    "./src/app/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#f1f8f4',
          100: '#dceee3',
          200: '#badcc8',
          300: '#8bc3a3',
          400: '#55a27a',
          500: '#2e8359',
          600: '#166942',
          700: '#0a613a',
          800: '#075B35',
          900: '#063B25',
          950: '#042919',
        },
        saffron: {
          50: '#fff8ef',
          100: '#ffedd4',
          200: '#fed7a8',
          300: '#fdb970',
          400: '#fb9c3e',
          500: '#F28C28',
          600: '#d97214',
          700: '#b45512',
          800: '#904316',
          900: '#743815',
        },
        warm: {
          50: '#FAFAF7',
          100: '#F4F3EE',
          200: '#EAE7DD',
          300: '#DFD9CA',
          400: '#CFC6B2',
          500: '#B5A88F',
        },
        charcoal: '#18181B',
        muted: '#52525B',
      },
    },
  },
  plugins: [],
};
