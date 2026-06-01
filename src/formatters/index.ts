import type { OutputFormat, ScanResult } from "../types.js";
import { formatHuman } from "./human.js";
import { formatJson } from "./json.js";
import { formatSarif } from "./sarif.js";

export function formatResult(result: ScanResult, format: OutputFormat): string {
  switch (format) {
    case "human":
      return formatHuman(result);
    case "json":
      return formatJson(result);
    case "sarif":
      return formatSarif(result);
  }
}
