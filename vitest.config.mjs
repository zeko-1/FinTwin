import { defineConfig } from "vitest/config";

// Keep the module aliases identical in Next.js and the engine tests.
export default defineConfig({ resolve: { tsconfigPaths: true } });
