import type { ScanResult } from "../types.js";

export function formatJson(result: ScanResult): string {
  return `${JSON.stringify(
    {
      tool: {
        name: "ai-code-smell-catalog",
        command: "ai-smell",
      },
      summary: {
        filesScanned: result.filesScanned,
        findings: result.findings.length,
        durationMs: result.durationMs,
      },
      findings: result.findings,
    },
    null,
    2,
  )}\n`;
}
