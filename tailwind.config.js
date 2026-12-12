/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#11161A",
        slate: "#4F5B66",
        paper: "#F7F7F5",
        surface: "#FFFFFF",
        line: "#DCE1DD",
        fieldLine: "#6C7873",
        moss: "#0F4C3A",
        mossBright: "#16684F",
        mossSoft: "#EAF2EE",
        crimson: "#C81E1E",
        crimsonSoft: "#FEF2F2",
        amber: "#92400E",
        amberSoft: "#FEF3C7",
        clay: "#B91C1C",
        studio: "#11161A",
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "Noto Sans Malayalam", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(17, 22, 26, 0.04)",
        float: "0 12px 32px -10px rgba(17, 22, 26, 0.18), 0 2px 6px rgba(17, 22, 26, 0.06)",
      },
    },
  },
  plugins: [],
};
