import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// The built app ships inside the Python package, so users never need Node.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/",
  build: { outDir: "../src/habit_todo_tracker/static", emptyOutDir: true },
});
