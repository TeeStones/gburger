import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#07070b", 900: "#0b0b12", 800: "#11111a", 700: "#191925", 600: "#242434" },
        amber: { glow: "#ffb020", hot: "#ff7a18" },
        volt: { DEFAULT: "#27e1ff", dim: "#1597ad" },
        plasma: "#8b5cf6",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 40px rgba(255,176,32,0.25)",
        volt: "0 0 40px rgba(39,225,255,0.2)",
      },
    },
  },
  plugins: [],
};

export default config;
