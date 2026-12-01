const colors = {
  primary: { DEFAULT: '#6C5CFF', end: '#4B38F0', dark: '#3A28C9', tint: 'rgba(91,75,255,0.14)' },
  coral: { DEFAULT: '#FF6A4D', text: '#A8321A', tint: 'rgba(255,106,77,0.18)' },
  amber: { DEFAULT: '#FFD15C', end: '#FF8A5C', text: '#5A3A00', tint: 'rgba(255,197,49,0.38)' },
  mint: { DEFAULT: '#14B88A', text: '#075E46', tint: 'rgba(20,184,138,0.20)' },
  success: '#0A7F58',
  error: {
    DEFAULT: '#C92F1E',
    text: '#8A1F0C',
    tint: 'rgba(217,58,38,0.12)',
    border: 'rgba(201,47,30,0.5)',
  },
  ink: { DEFAULT: '#16123A', skeleton: 'rgba(22,18,58,0.09)', soft: 'rgba(22,18,58,0.08)' },
  muted: '#4A4570',
  placeholder: '#5C5780',
  background: '#F5F3FF',
  line: { input: '#8F89B8', chip: '#A8A2CC', hair: 'rgba(143,137,184,0.4)' },
  glass: {
    fill: 'rgba(255,255,255,0.62)',
    strong: 'rgba(255,255,255,0.78)',
    fillAndroid: 'rgba(255,255,255,0.85)',
    border: 'rgba(255,255,255,0.85)',
    shadow: '#3C28A0',
  },
  white: '#FFFFFF',
};

const radii = {
  card: 28,
  'card-lg': 32,
  group: 24,
  button: 28,
  input: 20,
  chip: 18,
  sheet: 36,
  pill: 999,
};

const fontSizes = {
  title: [34, { lineHeight: '40px', fontWeight: '800' }],
  section: [22, { lineHeight: '28px', fontWeight: '800' }],
  body: [17, { lineHeight: '24px' }],
  small: [15, { lineHeight: '20px' }],
  caption: [13, { lineHeight: '18px' }],
  display: [60, { lineHeight: '64px', fontWeight: '800' }],
  hero: [30, { lineHeight: '34px', fontWeight: '800' }],
  headline: [20, { lineHeight: '24px', fontWeight: '700' }],
  lead: [18, { lineHeight: '22px', fontWeight: '700' }],
  wordmark: [24, { lineHeight: '28px', fontWeight: '800' }],
  'wordmark-lg': [26, { lineHeight: '30px', fontWeight: '800' }],
};

const spacing = { 13: '52px', 15: '60px', 18: '72px', 22: '88px' };

const layout = { barInset: 16, barBottom: 12, tabBarHeight: 68, requestCardWidth: 292, requestGap: 10 };

const meshBlobs = [
  { id: 'coral', color: colors.coral.DEFAULT, x: 1.0, y: 0.0, r: 0.5, opacity: 0.3 },
  { id: 'primary', color: colors.primary.DEFAULT, x: 0.0, y: 0.28, r: 0.5, opacity: 0.26 },
  { id: 'mint', color: colors.mint.DEFAULT, x: 1.0, y: 0.78, r: 0.5, opacity: 0.24 },
  { id: 'amber', color: colors.amber.DEFAULT, x: 0.0, y: 1.0, r: 0.45, opacity: 0.28 },
];

const glass = { blurIntensity: 40 };

const shimmer = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0)'];

const loginGradient = ['#6C5CFF', '#4A35E8', '#2E1FB8'];

module.exports = { colors, radii, fontSizes, spacing, layout, meshBlobs, glass, loginGradient, shimmer };
