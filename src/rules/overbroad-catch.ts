import type { Finding, Rule } from "../types.js";
import {
  containsNode,
  functionBodyStatements,
  identifierName,
  isNode,
  isThrowOrReject,
  locOf,
  memberPropertyName,
  sourceLine,
  traverse,
} from "../utils/ast.js";

export const overbroadCatchRule: Rule = {
  id: "overbroad-catch",
  meta: {
    name: "Overbroad catch",
    description: "Detects catches that handle every error without narrowing or rethrowing.",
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
        const paramName = identifierName(node.param);
        if (isOverbroad(node.body, paramName)) {
          findings.push(makeFinding(context, node, "Catch block handles every error without narrowing or rethrowing."));
        }
      }

      if (isPromiseCatchCall(node)) {
        const handler = Array.isArray(node.arguments) ? node.arguments[0] : undefined;
        if (isNode(handler)) {
          const paramName = Array.isArray(handler.params) ? identifierName(handler.params[0]) : undefined;
          const statements = functionBodyStatements(handler);
          if (statements.length > 0 && !containsNode(statements, isThrowOrReject) && !hasNarrowing(statements, paramName)) {
            findings.push(makeFinding(context, handler, ".catch() handler handles every error without narrowing or rejecting."));
          }
        }
      }
    });

    return findings;
  },
};

function isOverbroad(block: unknown, paramName: string | undefined): boolean {
  if (!isNode(block) || !Array.isArray(block.body) || block.body.length === 0) {
    return false;
  }

  return !containsNode(block, isThrowOrReject) && !hasNarrowing(block, paramName);
}

function hasNarrowing(node: unknown, paramName: string | undefined): boolean {
  if (!paramName) {
    return false;
  }

  return containsNode(node, (current) => {
    if (current.type === "BinaryExpression" && current.operator === "instanceof") {
      return containsIdentifier(current.left, paramName) || containsIdentifier(current.right, paramName);
    }

    if (current.type === "SwitchStatement") {
      return containsErrorDiscriminant(current.discriminant, paramName);
    }

    if (current.type === "IfStatement") {
      return containsErrorDiscriminant(current.test, paramName) || containsGuardCall(current.test, paramName);
    }

    return false;
  });
}

function containsErrorDiscriminant(node: unknown, paramName: string): boolean {
  return containsNode(node, (current) => {
    if (current.type !== "MemberExpression") {
      return false;
    }

    return (
      identifierName(current.object) === paramName &&
      ["code", "name", "status", "statusCode", "cause"].includes(memberPropertyName(current) ?? "")
    );
  });
}

function containsGuardCall(node: unknown, paramName: string): boolean {
  return containsNode(node, (current) => {
    if (current.type !== "CallExpression") {
      return false;
    }

    const calleeName = identifierName(current.callee);
    const args = Array.isArray(current.arguments) ? current.arguments : [];
    return Boolean(calleeName && /^(is|has|assert)[A-Z_]/.test(calleeName) && args.some((arg) => containsIdentifier(arg, paramName)));
  });
}

function containsIdentifier(node: unknown, name: string): boolean {
  return containsNode(node, (current) => current.type === "Identifier" && current.name === name);
}

function makeFinding(context: Parameters<Rule["run"]>[0], node: { loc?: unknown }, message: string): Finding {
  const location = locOf(node);
  return {
    ruleId: overbroadCatchRule.id,
    severity: context.severity,
    message,
    filePath: context.filePath,
    ...location,
    snippet: sourceLine(context.source, location.line),
    suggestion: "Narrow expected error types, rethrow unknown errors, or convert failures into an explicit result type.",
  };
}

function isPromiseCatchCall(node: unknown): node is { arguments?: unknown[] } {
  if (!isNode(node) || node.type !== "CallExpression" || !isNode(node.callee) || node.callee.type !== "MemberExpression") {
    return false;
  }

  return memberPropertyName(node.callee) === "catch";
}
