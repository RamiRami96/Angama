const tokens = require('./src/shared/theme/tokens');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      spacing: tokens.spacing,
      colors: tokens.colors,
      borderRadius: tokens.radii,
      fontSize: tokens.fontSizes,
    },
  },
  plugins: [],
};
