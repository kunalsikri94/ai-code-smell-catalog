import type { Finding, Severity } from "../types.js";

const ORDER: Record<Severity, number> = {
  info: 0,
  warning: 1,
  error: 2,
};

export function isSeverity(value: unknown): value is Severity {
  return value === "info" || value === "warning" || value === "error";
}

export function atLeast(actual: Severity, threshold: Severity): boolean {
  return ORDER[actual] >= ORDER[threshold];
}

export function filterBySeverity(findings: Finding[], minSeverity: Severity): Finding[] {
  return findings.filter((finding) => atLeast(finding.severity, minSeverity));
}
