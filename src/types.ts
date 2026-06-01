export type Severity = "info" | "warning" | "error";

export type RuleSetting = Severity | "off" | false;

export type OutputFormat = "human" | "json" | "sarif";

export interface Finding {
  ruleId: string;
  severity: Severity;
  message: string;
  filePath: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  snippet?: string;
  suggestion?: string;
}

export interface RuleMeta {
  name: string;
  description: string;
  category: "error-handling" | "abstraction" | "configuration" | "ui-state";
  defaultSeverity: Severity;
}

export interface Rule {
  id: string;
  meta: RuleMeta;
  run(context: RuleContext): Finding[];
}

export interface RuleContext {
  filePath: string;
  absolutePath: string;
  source: string;
  ast?: unknown;
  jsonAst?: unknown;
  jsonValue?: unknown;
  config: ResolvedConfig;
  severity: Severity;
}

export interface UserConfig {
  include?: string[];
  ignore?: string[];
  rules?: Record<string, RuleSetting>;
  knownConfigKeys?: Record<string, string[]>;
}

export interface ResolvedConfig {
  cwd: string;
  include: string[];
  ignore: string[];
  rules: Record<string, RuleSetting>;
  knownConfigKeys: Record<string, string[]>;
}

export interface ScanOptions {
  cwd?: string;
  paths?: string[];
  configPath?: string;
  ignore?: string[];
  maxFindings?: number;
}

export interface ScanResult {
  cwd: string;
  filesScanned: number;
  findings: Finding[];
  durationMs: number;
}
