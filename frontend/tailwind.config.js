export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: { brand: '#E85D70', brand2: '#F28B98', bg: 'var(--bg)', ink: 'var(--text)', muted: 'var(--muted)' },
    fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'], mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'] },
  } },
  plugins: [],
};
