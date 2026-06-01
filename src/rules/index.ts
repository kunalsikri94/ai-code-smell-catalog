import type { Rule } from "../types.js";
import { deadUiStateRule } from "./dead-ui-state.js";
import { fakeErrorHandlingRule } from "./fake-error-handling.js";
import { hallucinatedConfigKeyRule } from "./hallucinated-config-key.js";
import { overbroadCatchRule } from "./overbroad-catch.js";
import { unusedAbstractionRule } from "./unused-abstraction.js";

export const allRules: Rule[] = [
  fakeErrorHandlingRule,
  overbroadCatchRule,
  unusedAbstractionRule,
  hallucinatedConfigKeyRule,
  deadUiStateRule,
];

export const ruleById = new Map(allRules.map((rule) => [rule.id, rule]));
