import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  base: '/G-PRO-500-PAR-5-1-EPIckem/',
  plugins: [vue()],
  test: {
    environment: "node",
  },
});
