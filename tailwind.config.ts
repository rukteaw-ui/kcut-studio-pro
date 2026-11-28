import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-noto-thai)", "var(--font-kanit)", "system-ui", "sans-serif"],
        kanit: ["var(--font-kanit)", "var(--font-noto-thai)", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
