/** @type {import('tailwindcss').Config} */

// Every colour is a CSS custom property holding space-separated RGB channels
// (see src/styles/tailwind.css) so opacity modifiers like `bg-primary/10` work
// and light/dark themes swap by changing the channels only.
const c = (name) => `rgb(var(--${name}-c) / <alpha-value>)`;

module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    container: {
      center: true,
      padding: '1rem',
    },
    extend: {
      colors: {
        background: c('background'),
        foreground: c('foreground'),
        primary: {
          DEFAULT: c('primary'),
          foreground: c('primary-foreground'),
          soft: c('primary-soft'),
          deep: c('primary-deep'),
        },
        secondary: {
          DEFAULT: c('secondary'),
          foreground: c('secondary-foreground'),
        },
        accent: {
          DEFAULT: c('accent'),
          foreground: c('accent-foreground'),
        },
        muted: {
          DEFAULT: c('muted'),
          foreground: c('muted-foreground'),
        },
        card: {
          DEFAULT: c('card'),
          foreground: c('card-foreground'),
        },
        border: {
          DEFAULT: c('border'),
          strong: c('border-strong'),
        },
        input: c('input'),
        ring: c('ring'),
        ink: {
          DEFAULT: c('ink'),
          2: c('ink-2'),
          3: c('ink-3'),
        },
        stage: {
          DEFAULT: c('stage'),
          2: c('stage-2'),
          3: c('stage-3'),
          line: c('stage-line'),
          fg: c('stage-fg'),
          muted: c('stage-muted'),
        },
        glow: c('glow'),
        sb: {
          DEFAULT: c('sb-bg'),
          fg: c('sb-fg'),
          muted: c('sb-muted'),
          line: c('sb-line'),
          accent: c('sb-accent'),
          'active-fg': c('sb-active-fg'),
        },
        signal: c('signal'),
        gold: c('gold'),
        success: {
          DEFAULT: c('success'),
          bg: c('success-bg'),
          border: c('success-border'),
        },
        warning: {
          DEFAULT: c('warning'),
          bg: c('warning-bg'),
          border: c('warning-border'),
        },
        danger: {
          DEFAULT: c('danger'),
          bg: c('danger-bg'),
          border: c('danger-border'),
        },
        info: {
          DEFAULT: c('info'),
          bg: c('info-bg'),
          border: c('info-border'),
        },
        sidebar: {
          DEFAULT: c('stage'),
          fg: c('stage-muted'),
          'active-bg': c('primary'),
          'active-fg': c('primary-foreground'),
          'hover-bg': c('stage-2'),
        },
      },
      borderRadius: {
        sm: '8px',
        DEFAULT: '12px',
        md: '12px',
        lg: '14px',
        xl: '20px',
        '2xl': '28px',
        '3xl': '36px',
      },
      fontFamily: {
        sans: ["'Times New Roman'", 'Times', 'serif', 'var(--font-sans)'],
        display: ["'Times New Roman'", 'Times', 'serif', 'var(--font-display)'],
        mono: ['var(--font-mono)'],
      },
      // The codebase uses numeric weight utilities (font-600 etc.) everywhere.
      fontWeight: {
        300: '300',
        400: '400',
        500: '500',
        600: '600',
        700: '700',
        800: '760',
        900: '800',
      },
      fontSize: {
        '2xs': ['11px', { lineHeight: '16px' }],
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        sm: 'var(--shadow-sm)',
        DEFAULT: 'var(--shadow)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
        '2xl': 'var(--shadow-xl)',
        lift: 'var(--shadow-lift)',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};
