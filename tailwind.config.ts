import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { navy: "#102B57", brand: "#1F6FEB", rojo: "#D84A4A", ivory: "#F5F0E7" },
      fontFamily: { display: ["var(--font-playfair)", "Georgia", "serif"], sans: ["var(--font-inter)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
} satisfies Config;
