// Colours that change in dark mode are CSS variables (see globals.css).
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        aws: {
          navy: '#161D26', orange: '#FF9900', orangeHover: '#EC7211', blue: '#0972D3', error: '#D13212', ok: '#1D8102',
          gray: 'var(--bg)', panel: 'var(--panel)', panel2: 'var(--panel2)', border: 'var(--border)', line: 'var(--line)',
          text: 'var(--text)', muted: 'var(--muted)', link: 'var(--link)', hover: 'var(--hover)', btn: 'var(--btn)',
        },
      },
    },
  },
};
