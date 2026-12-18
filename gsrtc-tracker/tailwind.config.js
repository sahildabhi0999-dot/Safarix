/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        black: "#0D1726",
        white: "#FFFFFF",
        ink: {
          DEFAULT: "#102348",
          600: "#3E5578",
          400: "#5D6F8A",
          200: "#94A3B8",
        },
        paper: {
          DEFAULT: "#F5F7FB",
          dim: "#EAF1FC",
          line: "#D8E4F7",
          card: "#FFFFFF",
        },
        navy: {
          DEFAULT: "#123274",
          dark: "#0A1D4A",
          light: "#1749A7",
          accent: "#2368DE",
        },
        signal: {
          DEFAULT: "#123274",
          dim: "#EEF3FA",
          ink: "#1749A7",
          deep: "#0A1D4A",
          hover: "#1749A7",
        },
        accent: {
          DEFAULT: "#2368DE",
          dim: "#ECF3FF",
          ink: "#123274",
          deep: "#1749A7",
          purple: "#2368DE",
        },
        purple: {
          DEFAULT: "#2368DE",
          dim: "#ECF3FF",
          ink: "#123274",
          deep: "#1749A7",
        },
        mybus: {
          blue: "#123274",
          navy: "#0A1D4A",
          secondary: "#1749A7",
          accent: "#2368DE",
          purple: "#2368DE",
          dark: "#0A1D4A",
          light: "#ECF3FF",
          surface: "#F5F7FB",
          card: "#FFFFFF",
          border: "#D8E4F7",
          muted: "#5D6F8A",
          yellow: "#F59E0B",
          green: "#10B981",
          red: "#EF4444",
        },
        status: {
          success: { DEFAULT: "#047857", dark: "#34D399" },
          error: { DEFAULT: "#B91C1C", dark: "#F87171" },
          warning: { DEFAULT: "#D97706", dark: "#FBBF24" },
        },
      },
      fontFamily: {
        display: ["Manrope", "Archivo", "system-ui", "sans-serif"],
        body: ["Public Sans", "Manrope", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "monospace"],
      },
      maxWidth: {
        page: "1480px",
        "page-wide": "1580px",
      },
      borderRadius: {
        none: "0px",
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "12px",
        xl: "16px",
        "2xl": "20px",
        "3xl": "28px",
        full: "9999px",
      },
      boxShadow: {
        // One quiet shadow, reserved for the one truly elevated surface (mobile nav panel).
        panel: "0 16px 42px -22px rgba(20, 33, 61, 0.34)",
        // Resting card + hover lift + accent glow (UI polish pass).
        card: "0 2px 8px rgba(20, 33, 61, 0.04), 0 18px 42px -28px rgba(20, 33, 61, 0.26)",
        lift: "0 20px 42px -24px rgba(20, 33, 61, 0.34)",
        glow: "0 12px 28px -14px rgba(35, 104, 222, 0.38)",
      },
      keyframes: {
        // Split-flap "flip" — the one motion idea tied directly to the product's subject matter.
        flap: {
          "0%": { transform: "rotateX(0deg)", opacity: "1" },
          "45%": { transform: "rotateX(90deg)", opacity: "0.3" },
          "55%": { transform: "rotateX(-90deg)", opacity: "0.3" },
          "100%": { transform: "rotateX(0deg)", opacity: "1" },
        },
        // Indeterminate progress bar for the search "loading" state preview.
        loadbar: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(300%)" },
        },
      },
      animation: {
        flap: "flap 0.5s ease-in-out",
        loadbar: "loadbar 1.1s ease-in-out infinite",
      },
      transitionTimingFunction: {
        editorial: "cubic-bezier(0.4, 0, 0.2, 1)",
      },
    },
  },
  plugins: [],
};
