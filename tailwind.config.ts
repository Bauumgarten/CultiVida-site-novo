import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cultivida: {
          linen: "#F7F5F0",
          pure: "#FFFFFF",
          forest: "#111C16",
          peat: "#171513",
          botanical: "#1F6E3A",
          emerald: "#1E4D3B",
          amber: "#B87A14",
          terracotta: "#9E3B24",
          deepblue: "#163A52",
          sage: "#D9E4DC",
          mist: "#EAE6DD",
        },
      },
      fontFamily: {
        display: ["var(--font-syne)", "var(--font-jakarta)", "system-ui", "sans-serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        floating: "0 24px 60px -15px rgba(17, 28, 22, 0.28)",
        card: "0 12px 32px -12px rgba(17, 28, 22, 0.10)",
        glowGreen: "0 0 80px -10px rgba(31, 110, 58, 0.45)",
      },
      keyframes: {
        floatSlow: {
          "0%, 100%": { transform: "translateY(0px) rotate(0deg)" },
          "50%": { transform: "translateY(-10px) rotate(2deg)" },
        },
        floatReverse: {
          "0%, 100%": { transform: "translateY(0px) rotate(0deg)" },
          "50%": { transform: "translateY(9px) rotate(-2.5deg)" },
        },
      },
      animation: {
        "float-slow": "floatSlow 6s ease-in-out infinite",
        "float-reverse": "floatReverse 7s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
