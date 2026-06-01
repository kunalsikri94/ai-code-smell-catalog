export type AnyNode = {
  type?: string;
  loc?: {
    start: { line: number; column: number };
    end?: { line: number; column: number };
  };
  range?: [number, number];
  [key: string]: unknown;
};

const SKIP_KEYS = new Set(["parent", "loc", "range", "tokens", "comments"]);

export function traverse(
  node: unknown,
  visitor: (node: AnyNode, parent?: AnyNode) => void,
  parent?: AnyNode,
): void {
  if (!isNode(node)) {
    return;
  }

  visitor(node, parent);

  for (const [key, value] of Object.entries(node)) {
    if (SKIP_KEYS.has(key)) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const child of value) {
        if (isNode(child)) {
          traverse(child, visitor, node);
        }
      }
      continue;
    }

    if (isNode(value)) {
      traverse(value, visitor, node);
    }
  }
}

export function containsNode(node: unknown, predicate: (node: AnyNode) => boolean): boolean {
  let found = false;
  traverse(node, (current) => {
    if (!found && predicate(current)) {
      found = true;
    }
  });
  return found;
}

export function isNode(value: unknown): value is AnyNode {
  return Boolean(value && typeof value === "object" && typeof (value as AnyNode).type === "string");
}

export function locOf(node: { loc?: unknown }): { line: number; column: number; endLine?: number; endColumn?: number } {
  const loc = isLocation(node.loc) ? node.loc : undefined;
  return {
    line: loc?.start.line ?? 1,
    column: (loc?.start.column ?? 0) + 1,
    endLine: loc?.end?.line,
    endColumn: loc?.end ? loc.end.column + 1 : undefined,
  };
}

function isLocation(value: unknown): value is NonNullable<AnyNode["loc"]> {
  if (!value || typeof value !== "object") {
    return false;
  }

  const loc = value as NonNullable<AnyNode["loc"]>;
  return Boolean(
    loc.start &&
      typeof loc.start.line === "number" &&
      typeof loc.start.column === "number" &&
      (!loc.end || (typeof loc.end.line === "number" && typeof loc.end.column === "number")),
  );
}

export function sourceLine(source: string, line: number): string | undefined {
  return source.split(/\r?\n/)[line - 1]?.trimEnd();
}

export function nodeText(source: string, node: AnyNode): string {
  if (!node.range) {
    return "";
  }
  return source.slice(node.range[0], node.range[1]);
}

export function identifierName(node: unknown): string | undefined {
  return isNode(node) && node.type === "Identifier" && typeof node.name === "string" ? node.name : undefined;
}

export function memberPropertyName(node: unknown): string | undefined {
  if (!isNode(node) || node.type !== "MemberExpression") {
    return undefined;
  }

  if (node.computed) {
    return literalString(node.property);
  }

  return identifierName(node.property) ?? literalString(node.property);
}

export function keyName(key: unknown): string | undefined {
  return identifierName(key) ?? literalString(key);
}

export function literalString(node: unknown): string | undefined {
  if (!isNode(node)) {
    return undefined;
  }
  if (node.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node.type === "TemplateLiteral") {
    const quasis = node.quasis;
    if (Array.isArray(quasis) && quasis.length === 1) {
      const first = quasis[0] as AnyNode;
      const value = first.value as { cooked?: unknown } | undefined;
      return typeof value?.cooked === "string" ? value.cooked : undefined;
    }
  }
  return undefined;
}

export function literalBoolean(node: unknown): boolean | undefined {
  return isNode(node) && node.type === "Literal" && typeof node.value === "boolean" ? node.value : undefined;
}

export function literalNumber(node: unknown): number | undefined {
  return isNode(node) && node.type === "Literal" && typeof node.value === "number" ? node.value : undefined;
}

export function isNullishOrSilentLiteral(node: unknown): boolean {
  if (!isNode(node)) {
    return true;
  }

  if (node.type === "Identifier" && node.name === "undefined") {
    return true;
  }

  if (node.type === "Literal") {
    return node.value === null || node.value === false || node.value === "";
  }

  if (node.type === "ArrayExpression") {
    return Array.isArray(node.elements) && node.elements.length === 0;
  }

  if (node.type === "ObjectExpression") {
    return Array.isArray(node.properties) && node.properties.length === 0;
  }

  return false;
}

export function isConsoleOrLoggerCall(node: unknown): boolean {
  if (!isNode(node) || node.type !== "CallExpression") {
    return false;
  }

  const callee = node.callee;
  if (!isNode(callee) || callee.type !== "MemberExpression") {
    return false;
  }

  const objectName = identifierName(callee.object);
  const methodName = memberPropertyName(callee);

  if (objectName === "console") {
    return true;
  }

  return objectName === "logger" && ["debug", "info", "warn", "warning", "error"].includes(methodName ?? "");
}

export function isThrowOrReject(node: unknown): boolean {
  if (!isNode(node)) {
    return false;
  }

  if (node.type === "ThrowStatement") {
    return true;
  }

  if (node.type === "CallExpression") {
    const callee = node.callee;
    if (isNode(callee) && callee.type === "MemberExpression") {
      return identifierName(callee.object) === "Promise" && memberPropertyName(callee) === "reject";
    }
  }

  if (node.type === "ReturnStatement") {
    return isThrowOrReject(node.argument);
  }

  return false;
}

export function unwrapExpression(node: unknown): AnyNode | undefined {
  let current = isNode(node) ? node : undefined;

  while (
    current &&
    ["TSAsExpression", "TSTypeAssertion", "TSNonNullExpression", "ChainExpression"].includes(current.type ?? "")
  ) {
    current = isNode(current.expression) ? current.expression : undefined;
  }

  return current;
}

export function getCallName(node: unknown): string | undefined {
  if (!isNode(node) || node.type !== "CallExpression") {
    return undefined;
  }

  const callee = unwrapExpression(node.callee);
  if (!callee) {
    return undefined;
  }

  return identifierName(callee) ?? memberPropertyName(callee);
}

export function isFunctionLike(node: unknown): node is AnyNode {
  return (
    isNode(node) &&
    [
      "ArrowFunctionExpression",
      "FunctionExpression",
      "FunctionDeclaration",
      "MethodDefinition",
      "PropertyDefinition",
    ].includes(node.type ?? "")
  );
}

export function functionBodyStatements(node: AnyNode): AnyNode[] {
  const body = isNode(node.body) ? node.body : undefined;
  if (!body) {
    return [];
  }
  return body.type === "BlockStatement" && Array.isArray(body.body) ? (body.body as AnyNode[]) : [body];
}

export function isIdentifierReference(node: AnyNode, parent?: AnyNode): boolean {
  if (node.type !== "Identifier") {
    return false;
  }

  if (!parent) {
    return true;
  }

  if (
    (parent.type === "MemberExpression" && parent.property === node && !parent.computed) ||
    (parent.type === "Property" && parent.key === node && !parent.computed) ||
    (parent.type === "MethodDefinition" && parent.key === node && !parent.computed) ||
    (parent.type === "PropertyDefinition" && parent.key === node && !parent.computed) ||
    (parent.type === "ImportSpecifier" || parent.type === "ImportDefaultSpecifier" || parent.type === "ImportNamespaceSpecifier")
  ) {
    return false;
  }

  return true;
}
