import { discoverEntries, packageBin } from "@moyarich/vite-plugin-package-bin";
import { defineConfig } from "vite";
export default defineConfig({
  plugins: [
    packageBin({
      outDir: "dist/bin",
      emptyOutDir: false,
      builds: [
        {
          input: discoverEntries({
            pattern: "src/**/*-bin.ts",
            name: "*-bin",
          }),
          external: ["oxc-parser", /^@changesets\//],
        },
      ],
    }),
  ],
});
