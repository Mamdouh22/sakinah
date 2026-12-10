import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // Keep the root relative. An absolute root gets its drive letter changed to
  // upper case by Vitest, while Node keeps the lower case one from the shell
  // (for example `c:\`). Vitest then loads two copies of itself and every test
  // file fails with "Cannot read properties of undefined (reading 'config')".
  root: ".",
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // The real package throws outside a server component. Tests run on the server side, so use an empty stub.
      "server-only": fileURLToPath(new URL("./tests/unit/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Each database test file starts its own in-process Postgres. Several starting at once on a busy computer can pass the 10 second default.
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
