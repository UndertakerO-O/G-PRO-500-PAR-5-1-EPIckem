import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  base: '/EPIckem/',
  plugins: [vue()],
  test: {
    environment: "node",
  },
});
