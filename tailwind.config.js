const rgb = (v) => `rgb(var(--${v}) / <alpha-value>)`;
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: rgb('bg'), surface: rgb('surface'), 'surface-2': rgb('surface-2'), canvas: rgb('canvas'),
        label: rgb('label'), 'label-2': rgb('label-2'), 'label-3': rgb('label-3'),
        accent: rgb('accent'), 'on-accent': rgb('on-accent'), cta: rgb('cta'), 'on-cta': rgb('on-cta'),
        success: rgb('success'), 'switch-on': rgb('switch-on'), danger: rgb('danger'),
        separator: 'var(--separator)', fill: 'var(--fill)', 'fill-2': 'var(--fill-2)', 'fill-3': 'var(--fill-3)',
        scrim: 'var(--scrim)',
        'accent-soft': 'rgb(var(--accent) / var(--accent-soft-alpha))',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', 'system-ui', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        rounded: ['ui-rounded', '"SF Pro Rounded"', '-apple-system', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'large-title': ['2rem', { lineHeight: '2.4118rem', fontWeight: '700' }],
        'title-1': ['1.6471rem', { lineHeight: '2rem', fontWeight: '700' }],
        'title-2': ['1.2941rem', { lineHeight: '1.6471rem', fontWeight: '700' }],
        'title-3': ['1.1765rem', { lineHeight: '1.4706rem', fontWeight: '600' }],
        headline: ['1rem', { lineHeight: '1.2941rem', fontWeight: '600' }],
        body: ['1rem', { lineHeight: '1.2941rem' }],
        callout: ['0.9412rem', { lineHeight: '1.2353rem' }],
        subhead: ['0.8824rem', { lineHeight: '1.1765rem' }],
        footnote: ['0.7647rem', { lineHeight: '1.0588rem' }],
        caption: ['0.7059rem', { lineHeight: '0.9412rem' }],
        'caption-2': ['0.6471rem', { lineHeight: '0.7647rem' }],
        'display-l': ['4rem', { lineHeight: '1', fontWeight: '700' }],
        'display-xl': ['5.5rem', { lineHeight: '1', fontWeight: '600' }],
      },
      borderRadius: { sm: '8px', control: '9px', group: '10px', btn: '14px', card: '18px', player: '22px' },
      boxShadow: {
        thumb: '0 3px 8px rgb(0 0 0 / 0.12), 0 3px 1px rgb(0 0 0 / 0.04)',
        sheet: '0 -1px 0 var(--separator), 0 -8px 30px rgb(0 0 0 / 0.12)',
        float: '0 8px 24px rgb(0 0 0 / 0.12), 0 1px 0 rgb(255 255 255 / 0.06) inset',
        card: 'none',
      },
      spacing: {
        'safe-t': 'env(safe-area-inset-top)', 'safe-b': 'env(safe-area-inset-bottom)',
        'safe-l': 'env(safe-area-inset-left)', 'safe-r': 'env(safe-area-inset-right)',
      },
      transitionTimingFunction: {
        ios: 'cubic-bezier(0.32, 0.72, 0, 1)',
        'ios-out': 'cubic-bezier(0.25, 1, 0.5, 1)',
      },
      minHeight: { tap: '44px' },
      minWidth: { tap: '44px' },
    },
  },
  plugins: [],
};
