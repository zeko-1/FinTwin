import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./modules/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        shell: "rgb(var(--ft-shell-rgb) / <alpha-value>)",
        surface: "rgb(var(--ft-surface-rgb) / <alpha-value>)",
        ink: "rgb(var(--ft-ink-rgb) / <alpha-value>)",
        accent: "rgb(var(--ft-accent-rgb) / <alpha-value>)",
        soil: "rgb(var(--ft-soil-rgb) / <alpha-value>)",
      },
    },
  },
  plugins: [],
} satisfies Config;
