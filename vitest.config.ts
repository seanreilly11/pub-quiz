import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./vitest.setup.ts",
    // The extractor is a standalone sibling package with its own vitest config,
    // deps (Playwright, Anthropic SDK), and node test environment. Keep its
    // suites out of the web app's jsdom run - they are executed by
    // `npm test` inside extractor/.
    exclude: [...configDefaults.exclude, "extractor/**"],
    // The dataset is ~50 venues, so a HomeClient test renders the whole result
    // list and userEvent drives it through several re-renders - enough to pass
    // the 5s default on a loaded machine. The tests are doing real work rather
    // than hanging; the old budget was sized for a 17-venue dataset.
    testTimeout: 20000,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
