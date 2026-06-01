import pc from "picocolors";
import type { Finding, ScanResult, Severity } from "../types.js";

export function formatHuman(result: ScanResult): string {
  const lines: string[] = [];

  if (result.findings.length === 0) {
    return pc.green(`No AI code smells found in ${result.filesScanned} files (${result.durationMs}ms).`);
  }

  lines.push(
    pc.bold(
      `${result.findings.length} finding${result.findings.length === 1 ? "" : "s"} in ${result.filesScanned} files (${result.durationMs}ms)`,
    ),
  );
  lines.push("");

  for (const finding of result.findings) {
    lines.push(formatFinding(finding));
  }

  lines.push("");
  lines.push(pc.dim("Use --format json for machine-readable output or --format sarif for code scanning uploads."));
  return lines.join("\n");
}

function formatFinding(finding: Finding): string {
  const severity = colorSeverity(finding.severity);
  const location = `${finding.filePath}:${finding.line}:${finding.column}`;
  const lines = [`${pc.dim(location)}  ${severity}  ${pc.bold(finding.ruleId)}  ${finding.message}`];

  if (finding.snippet) {
    lines.push(`  ${pc.dim(finding.snippet.trim())}`);
  }

  if (finding.suggestion) {
    lines.push(`  ${pc.dim("suggestion:")} ${finding.suggestion}`);
  }

  lines.push("");
  return lines.join("\n");
}

function colorSeverity(severity: Severity): string {
  switch (severity) {
    case "error":
      return pc.red(severity);
    case "warning":
      return pc.yellow(severity);
    case "info":
      return pc.cyan(severity);
  }
}
