import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./modules/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        shell: "#B6A596",
        surface: "#CBBBAB",
        ink: "#231815",
        accent: "#A5BCD6",
        soil: "#4A2E27",
      },
    },
  },
  plugins: [],
} satisfies Config;
