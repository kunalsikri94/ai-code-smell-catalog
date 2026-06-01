import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scanProject } from "../src/scanner.js";

let tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { force: true, recursive: true })));
  tempDirs = [];
});

describe("scanProject", () => {
  it("detects the initial AI-generated code smell catalog", async () => {
    const cwd = await fixture({
      "src/App.tsx": `
        import React, { useState } from "react";

        class UserService {}

        export function App() {
          const [isLoading, setIsLoading] = useState(false);
          return <main>{false && <span>Loading</span>}{isLoading ? "Loading" : "Done"}</main>;
        }
      `,
      "src/api.ts": `
        async function loadUser() {
          try {
            await fetch("/api/user");
          } catch (error) {
            console.error(error);
            return null;
          }
        }

        loadUser().catch((error) => console.error(error));
      `,
      "tsconfig.json": `
        {
          "compilerOptions": {
            "target": "ES2022",
            "strictness": true
          }
        }
      `,
      "vite.config.ts": `
        import { defineConfig } from "vite";

        export default defineConfig({
          plugins: [],
          autoRoutes: true
        });
      `,
    });

    const result = await scanProject({ cwd, paths: ["."] });
    const ruleIds = result.findings.map((finding) => finding.ruleId);

    expect(ruleIds).toContain("fake-error-handling");
    expect(ruleIds).toContain("overbroad-catch");
    expect(ruleIds).toContain("unused-abstraction");
    expect(ruleIds).toContain("hallucinated-config-key");
    expect(ruleIds).toContain("dead-ui-state");
  });

  it("honors rule disablement from config", async () => {
    const cwd = await fixture({
      ".ai-smellrc.json": JSON.stringify({
        rules: {
          "fake-error-handling": false,
        },
      }),
      "src/api.ts": `
        try {
          risky();
        } catch (error) {
          console.error(error);
        }
      `,
    });

    const result = await scanProject({ cwd, paths: ["."] });

    expect(result.findings.some((finding) => finding.ruleId === "fake-error-handling")).toBe(false);
    expect(result.findings.some((finding) => finding.ruleId === "overbroad-catch")).toBe(true);
  });
});

async function fixture(files: Record<string, string>): Promise<string> {
  const cwd = await mkdtemp(path.join(os.tmpdir(), "ai-smell-"));
  tempDirs.push(cwd);

  await Promise.all(
    Object.entries(files).map(async ([relativePath, contents]) => {
      const absolutePath = path.join(cwd, relativePath);
      await writeFileWithDirs(absolutePath, contents.trimStart());
    }),
  );

  return cwd;
}

async function writeFileWithDirs(filePath: string, contents: string): Promise<void> {
  await import("node:fs/promises").then(async ({ mkdir }) => {
    await mkdir(path.dirname(filePath), { recursive: true });
  });
  await writeFile(filePath, contents, "utf8");
}
