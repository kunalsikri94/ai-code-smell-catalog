import type { ScanResult, Severity } from "../types.js";
import { allRules } from "../rules/index.js";

export function formatSarif(result: ScanResult): string {
  return `${JSON.stringify(
    {
      version: "2.1.0",
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      runs: [
        {
          tool: {
            driver: {
              name: "AI Code Smell Catalog",
              informationUri: "https://github.com/kunalsikri94/ai-code-smell-catalog",
              rules: allRules.map((rule) => ({
                id: rule.id,
                name: rule.meta.name,
                shortDescription: {
                  text: rule.meta.description,
                },
                defaultConfiguration: {
                  level: sarifLevel(rule.meta.defaultSeverity),
                },
              })),
            },
          },
          results: result.findings.map((finding) => ({
            ruleId: finding.ruleId,
            level: sarifLevel(finding.severity),
            message: {
              text: finding.message,
            },
            locations: [
              {
                physicalLocation: {
                  artifactLocation: {
                    uri: finding.filePath,
                  },
                  region: {
                    startLine: finding.line,
                    startColumn: finding.column,
                    endLine: finding.endLine,
                    endColumn: finding.endColumn,
                  },
                },
              },
            ],
          })),
        },
      ],
    },
    null,
    2,
  )}\n`;
}

function sarifLevel(severity: Severity): "note" | "warning" | "error" {
  switch (severity) {
    case "error":
      return "error";
    case "warning":
      return "warning";
    case "info":
      return "note";
  }
}
