import type { Finding, Rule } from "../types.js";
import {
  containsNode,
  functionBodyStatements,
  isConsoleOrLoggerCall,
  isNode,
  isNullishOrSilentLiteral,
  isThrowOrReject,
  locOf,
  memberPropertyName,
  sourceLine,
  traverse,
} from "../utils/ast.js";

export const fakeErrorHandlingRule: Rule = {
  id: "fake-error-handling",
  meta: {
    name: "Fake error handling",
    description: "Detects empty catches, log-only catches, and silent fallback returns.",
    category: "error-handling",
    defaultSeverity: "warning",
  },
  run(context) {
    if (!context.ast) {
      return [];
    }

    const findings: Finding[] = [];

    traverse(context.ast, (node) => {
      if (node.type === "CatchClause" && isNode(node.body)) {
        const finding = analyzeStatements(node.body.body, context, node, "catch block");
        if (finding) {
          findings.push(finding);
        }
      }

      if (isPromiseCatchCall(node)) {
        const handler = Array.isArray(node.arguments) ? node.arguments[0] : undefined;
        if (isNode(handler)) {
          const finding = analyzeStatements(functionBodyStatements(handler), context, handler, ".catch() handler");
          if (finding) {
            findings.push(finding);
          }
        }
      }
    });

    return findings;
  },
};

function analyzeStatements(
  statements: unknown,
  context: Parameters<Rule["run"]>[0],
  reportNode: { loc?: FindingLocation },
  label: string,
): Finding | undefined {
  const body = Array.isArray(statements) ? statements.filter(isNode) : [];
  const location = locOf(reportNode);

  if (body.length === 0) {
    return finding(context, reportNode, `Empty ${label} swallows errors without recovery or context.`);
  }

  if (containsNode(body, isThrowOrReject)) {
    return undefined;
  }

  if (body.every(isLoggingStatement)) {
    return finding(context, reportNode, `This ${label} only logs the error and then continues.`);
  }

  const last = body.at(-1);
  if (last?.type === "ReturnStatement" && isNullishOrSilentLiteral(last.argument)) {
    return {
      ...finding(context, reportNode, `This ${label} returns a silent fallback after an error.`),
      line: location.line,
      column: location.column,
    };
  }

  return undefined;
}

function finding(context: Parameters<Rule["run"]>[0], node: { loc?: FindingLocation }, message: string): Finding {
  const location = locOf(node);
  return {
    ruleId: fakeErrorHandlingRule.id,
    severity: context.severity,
    message,
    filePath: context.filePath,
    ...location,
    snippet: sourceLine(context.source, location.line),
    suggestion: "Handle the expected failure explicitly, rethrow, or return a typed error result with context.",
  };
}

function isLoggingStatement(node: unknown): boolean {
  if (!isNode(node)) {
    return false;
  }

  if (node.type === "ExpressionStatement") {
    return isConsoleOrLoggerCall(node.expression);
  }

  if (node.type === "ReturnStatement") {
    return isNullishOrSilentLiteral(node.argument);
  }

  return false;
}

function isPromiseCatchCall(node: unknown): node is { arguments?: unknown[] } {
  if (!isNode(node) || node.type !== "CallExpression" || !isNode(node.callee) || node.callee.type !== "MemberExpression") {
    return false;
  }

  return memberPropertyName(node.callee) === "catch";
}

interface FindingLocation {
  start: { line: number; column: number };
  end?: { line: number; column: number };
}
