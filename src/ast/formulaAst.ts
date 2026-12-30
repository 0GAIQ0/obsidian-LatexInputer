/**
 * Core AST for the visual LaTeX formula editor.
 * Every editable region is represented as a SlotNode (rendered as a dashed box).
 */

export interface SlotNode {
  id: string;
  placeholder?: string;
  children: FormulaNode[];
}

export type TextNode = {
  type: "text";
  id: string;
  /** Raw LaTeX token, e.g. "x", "\\alpha", "\\le", "+" */
  latex: string;
  /** Visual glyph rendered inside the editor, e.g. "x", "α", "≤", "+" */
  display: string;
};

export type FractionNode = {
  type: "fraction";
  id: string;
  numerator: SlotNode;
  denominator: SlotNode;
  style?: "frac" | "dfrac" | "binom";
};

export type PowerNode = {
  type: "power";
  id: string;
  base: SlotNode;
  exponent: SlotNode;
};

export type SubscriptNode = {
  type: "subscript";
  id: string;
  base: SlotNode;
  subscript: SlotNode;
};

export type SubSuperNode = {
  type: "subsuper";
  id: string;
  base: SlotNode;
  subscript: SlotNode;
  superscript: SlotNode;
};

export type RootNode = {
  type: "root";
  id: string;
  radicand: SlotNode;
  /** Optional index slot for nth root (\sqrt[n]{x}) */
  index?: SlotNode;
};

export type IntegralKind = "int" | "oint" | "iint" | "iiint" | "oiint";

export type IntegralNode = {
  type: "integral";
  id: string;
  kind: IntegralKind;
  hasLimits: boolean;
  lower?: SlotNode;
  upper?: SlotNode;
  integrand: SlotNode;
  differential?: SlotNode;
};

export type BigOpKind = "sum" | "prod" | "bigcup" | "bigcap";

export type BigOpNode = {
  type: "bigop";
  id: string;
  kind: BigOpKind;
  lower: SlotNode;
  upper: SlotNode;
  body: SlotNode;
};

export type LimitNode = {
  type: "limit";
  id: string;
  variable: SlotNode;
  target: SlotNode;
  body: SlotNode;
};

export type DerivativeNode = {
  type: "derivative";
  id: string;
  partial: boolean;
  variable: SlotNode;
  expression: SlotNode;
};

export type BracketKind = "paren" | "bracket" | "brace" | "abs" | "norm" | "angle";

export type BracketNode = {
  type: "bracket";
  id: string;
  kind: BracketKind;
  content: SlotNode;
};

export type AccentKind =
  | "vec"
  | "hat"
  | "bar"
  | "tilde"
  | "dot"
  | "ddot"
  | "overline"
  | "underline";

export type AccentNode = {
  type: "accent";
  id: string;
  kind: AccentKind;
  content: SlotNode;
};

export type MatrixEnv = "pmatrix" | "bmatrix" | "vmatrix" | "Bmatrix" | "cases";

export type MatrixNode = {
  type: "matrix";
  id: string;
  env: MatrixEnv;
  rows: SlotNode[][];
};

export type FunctionNode = {
  type: "function";
  id: string;
  name: string; // e.g. "sin", "cos", "log", "ln"
  subscript?: SlotNode;
  argument: SlotNode;
};

export type TextStyleKind = "mathrm" | "text" | "mathbf";

export type TextStyleNode = {
  type: "textStyle";
  id: string;
  kind: TextStyleKind;
  content: SlotNode;
};

export type BraketKind = "ket" | "bra" | "braket" | "expect";

export type BraketNode = {
  type: "braket";
  id: string;
  kind: BraketKind;
  left: SlotNode;
  middle?: SlotNode;
  right?: SlotNode;
};

export type ChemVariant = "expr" | "reaction" | "reversible" | "isotope" | "ion";

export type ChemNode = {
  type: "chem";
  id: string;
  variant: ChemVariant;
  primary: SlotNode;
  secondary?: SlotNode;
  above?: SlotNode;
  below?: SlotNode;
  extra?: SlotNode;
};

export type CancelNode = {
  type: "cancel";
  id: string;
  content: SlotNode;
  /** Optional target value for \cancelto{target}{content} */
  target?: SlotNode;
};

export type FormulaNode =
  | TextNode
  | FractionNode
  | PowerNode
  | SubscriptNode
  | SubSuperNode
  | RootNode
  | IntegralNode
  | BigOpNode
  | LimitNode
  | DerivativeNode
  | BracketNode
  | AccentNode
  | MatrixNode
  | FunctionNode
  | TextStyleNode
  | BraketNode
  | ChemNode
  | CancelNode;

let idCounter = 1;
export function nextId(prefix = "n"): string {
  idCounter += 1;
  return `${prefix}_${idCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createSlot(placeholder?: string, children: FormulaNode[] = []): SlotNode {
  return {
    id: nextId("slot"),
    placeholder,
    children,
  };
}

export function createTextNode(latex: string, display?: string): TextNode {
  return {
    type: "text",
    id: nextId("txt"),
    latex,
    display: display ?? latex,
  };
}

/**
 * Collect all slots in visual reading order (depth-first) for Tab / Shift+Tab navigation.
 */
export function collectSlots(root: SlotNode): SlotNode[] {
  const result: SlotNode[] = [root];

  const visitSlot = (slot: SlotNode) => {
    for (const child of slot.children) {
      for (const childSlot of getNodeSlots(child)) {
        result.push(childSlot);
        visitSlot(childSlot);
      }
    }
  };

  visitSlot(root);
  return result;
}

/**
 * Return direct child slots of a FormulaNode in logical visual order.
 */
export function getNodeSlots(node: FormulaNode): SlotNode[] {
  switch (node.type) {
    case "text":
      return [];
    case "fraction":
      return [node.numerator, node.denominator];
    case "power":
      return [node.base, node.exponent];
    case "subscript":
      return [node.base, node.subscript];
    case "subsuper":
      return [node.base, node.subscript, node.superscript];
    case "root":
      return node.index ? [node.index, node.radicand] : [node.radicand];
    case "integral": {
      const slots: SlotNode[] = [];
      if (node.lower) slots.push(node.lower);
      if (node.upper) slots.push(node.upper);
      slots.push(node.integrand);
      if (node.differential) slots.push(node.differential);
      return slots;
    }
    case "bigop":
      return [node.lower, node.upper, node.body];
    case "limit":
      return [node.variable, node.target, node.body];
    case "derivative":
      return [node.expression, node.variable];
    case "bracket":
      return [node.content];
    case "accent":
      return [node.content];
    case "matrix":
      return node.rows.flat();
    case "function":
      return node.subscript ? [node.subscript, node.argument] : [node.argument];
    case "textStyle":
      return [node.content];
    case "braket": {
      const slots: SlotNode[] = [node.left];
      if (node.middle) slots.push(node.middle);
      if (node.right) slots.push(node.right);
      return slots;
    }
    case "chem": {
      const slots: SlotNode[] = [];
      if (node.variant === "isotope") {
        if (node.above) slots.push(node.above);
        if (node.below) slots.push(node.below);
        slots.push(node.primary);
        return slots;
      }
      slots.push(node.primary);
      if (node.above) slots.push(node.above);
      if (node.below) slots.push(node.below);
      if (node.secondary) slots.push(node.secondary);
      if (node.extra) slots.push(node.extra);
      return slots;
    }
    case "cancel":
      return node.target ? [node.content, node.target] : [node.content];
  }
}

export function findSlotById(root: SlotNode, slotId: string): SlotNode | null {
  if (root.id === slotId) return root;
  for (const child of root.children) {
    for (const childSlot of getNodeSlots(child)) {
      const found = findSlotById(childSlot, slotId);
      if (found) return found;
    }
  }
  return null;
}

export function findParentSlotOfSlot(root: SlotNode, targetSlotId: string): {
  parentSlot: SlotNode;
  nodeIndex: number;
} | null {
  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i];
    const childSlots = getNodeSlots(child);
    for (const childSlot of childSlots) {
      if (childSlot.id === targetSlotId) {
        return { parentSlot: root, nodeIndex: i };
      }
      const nested = findParentSlotOfSlot(childSlot, targetSlotId);
      if (nested) return nested;
    }
  }
  return null;
}

export function isSlotEmpty(slot: SlotNode): boolean {
  return slot.children.length === 0;
}

/**
 * Serialize a SlotNode to clean, standard LaTeX.
 */
export function serializeSlot(slot: SlotNode): string {
  let out = "";
  for (let i = 0; i < slot.children.length; i++) {
    const chunk = serializeNode(slot.children[i]);
    if (!chunk) continue;
    // Prevent merging a command like \alpha with a following letter like x -> \alphax
    if (
      out.length > 0 &&
      /\\[a-zA-Z]+$/.test(out) &&
      /^[a-zA-Z]/.test(chunk)
    ) {
      out += " ";
    }
    out += chunk;
  }
  return out;
}

function wrapBaseIfNeeded(baseLatex: string): string {
  const trimmed = baseLatex.trim();
  if (!trimmed) return "";
  // Single alphanumeric or single LaTeX command like \alpha doesn't need extra braces
  if (/^[a-zA-Z0-9]$/.test(trimmed) || /^\\[a-zA-Z]+$/.test(trimmed)) {
    return trimmed;
  }
  return `{${trimmed}}`;
}

export function serializeNode(node: FormulaNode): string {
  switch (node.type) {
    case "text":
      return node.latex;

    case "fraction": {
      const cmd =
        node.style === "dfrac"
          ? "\\dfrac"
          : node.style === "binom"
            ? "\\binom"
            : "\\frac";
      return `${cmd}{${serializeSlot(node.numerator)}}{${serializeSlot(node.denominator)}}`;
    }

    case "power": {
      const base = wrapBaseIfNeeded(serializeSlot(node.base));
      const exp = serializeSlot(node.exponent);
      return `${base}^{${exp}}`;
    }

    case "subscript": {
      const base = wrapBaseIfNeeded(serializeSlot(node.base));
      const sub = serializeSlot(node.subscript);
      return `${base}_{${sub}}`;
    }

    case "subsuper": {
      const base = wrapBaseIfNeeded(serializeSlot(node.base));
      const sub = serializeSlot(node.subscript);
      const sup = serializeSlot(node.superscript);
      return `${base}_{${sub}}^{${sup}}`;
    }

    case "root": {
      const rad = serializeSlot(node.radicand);
      if (node.index) {
        const idx = serializeSlot(node.index);
        return idx ? `\\sqrt[${idx}]{${rad}}` : `\\sqrt{${rad}}`;
      }
      return `\\sqrt{${rad}}`;
    }

    case "integral": {
      const cmdMap: Record<IntegralKind, string> = {
        int: "\\int",
        oint: "\\oint",
        iint: "\\iint",
        iiint: "\\iiint",
        oiint: "\\oiint",
      };
      let res = cmdMap[node.kind];
      const lower = node.lower ? serializeSlot(node.lower).trim() : "";
      const upper = node.upper ? serializeSlot(node.upper).trim() : "";
      if (lower) res += `_{${lower}}`;
      if (upper) res += `^{${upper}}`;
      const integrand = serializeSlot(node.integrand).trim();
      if (integrand) res += ` ${integrand}`;
      if (node.differential) {
        const diff = serializeSlot(node.differential).trim();
        if (diff) {
          res += ` \\, d${diff}`;
        }
      }
      return res;
    }

    case "bigop": {
      let res = `\\${node.kind}`;
      const lower = serializeSlot(node.lower).trim();
      const upper = serializeSlot(node.upper).trim();
      if (lower) res += `_{${lower}}`;
      if (upper) res += `^{${upper}}`;
      const body = serializeSlot(node.body).trim();
      if (body) res += ` ${body}`;
      return res;
    }

    case "limit": {
      const v = serializeSlot(node.variable).trim();
      const t = serializeSlot(node.target).trim();
      const body = serializeSlot(node.body).trim();
      const sub = v || t ? `_{${v} \\to ${t}}` : "";
      return `\\lim${sub}${body ? ` ${body}` : ""}`;
    }

    case "derivative": {
      const sym = node.partial ? "\\partial" : "\\mathrm{d}";
      const v = serializeSlot(node.variable).trim();
      const expr = serializeSlot(node.expression).trim();
      const num = expr ? `${sym}${node.partial ? " " : ""}${expr}` : sym;
      const den = v ? `${sym}${node.partial ? " " : ""}${v}` : sym;
      return `\\frac{${num}}{${den}}`;
    }

    case "bracket": {
      const inner = serializeSlot(node.content);
      const pairs: Record<BracketKind, [string, string]> = {
        paren: ["\\left(", "\\right)"],
        bracket: ["\\left[", "\\right]"],
        brace: ["\\left\\{", "\\right\\}"],
        abs: ["\\left|", "\\right|"],
        norm: ["\\left\\|", "\\right\\|"],
        angle: ["\\left\\langle", "\\right\\rangle"],
      };
      const [l, r] = pairs[node.kind];
      return `${l} ${inner} ${r}`;
    }

    case "accent": {
      const inner = serializeSlot(node.content);
      return `\\${node.kind}{${inner}}`;
    }

    case "matrix": {
      const body = node.rows
        .map((row) => row.map((cell) => serializeSlot(cell)).join(" & "))
        .join(" \\\\ ");
      return `\\begin{${node.env}} ${body} \\end{${node.env}}`;
    }

    case "function": {
      const sub = node.subscript ? serializeSlot(node.subscript).trim() : "";
      const arg = serializeSlot(node.argument).trim();
      const fn = `\\${node.name}${sub ? `_{${sub}}` : ""}`;
      if (!arg) return fn;
      return `${fn}\\left(${arg}\\right)`;
    }

    case "textStyle": {
      const inner = serializeSlot(node.content);
      return `\\${node.kind}{${inner}}`;
    }

    case "braket": {
      const l = serializeSlot(node.left).trim();
      const m = node.middle ? serializeSlot(node.middle).trim() : "";
      const r = node.right ? serializeSlot(node.right).trim() : "";
      if (node.kind === "ket") return `\\left| ${l} \\right\\rangle`;
      if (node.kind === "bra") return `\\left\\langle ${l} \\right|`;
      if (node.kind === "braket") return `\\left\\langle ${l} \\middle| ${r} \\right\\rangle`;
      return `\\left\\langle ${l} \\middle| ${m} \\middle| ${r} \\right\\rangle`;
    }

    case "chem": {
      if (node.variant === "expr") {
        return `\\ce{${serializeSlot(node.primary).trim()}}`;
      }
      if (node.variant === "ion") {
        const base = serializeSlot(node.primary).trim();
        const charge = node.secondary ? serializeSlot(node.secondary).trim() : "";
        return charge ? `\\ce{${base}^{${charge}}}` : `\\ce{${base}}`;
      }
      if (node.variant === "isotope") {
        const mass = node.above ? serializeSlot(node.above).trim() : "";
        const atomic = node.below ? serializeSlot(node.below).trim() : "";
        const elem = serializeSlot(node.primary).trim();
        const sup = mass ? `^{${mass}}` : "";
        const sub = atomic ? `_{${atomic}}` : "";
        return `\\ce{${sup}${sub}${elem}}`;
      }
      // reaction or reversible
      const arrow = node.variant === "reversible" ? "<=>" : "->";
      const lhs = serializeSlot(node.primary).trim();
      const rhs = node.secondary ? serializeSlot(node.secondary).trim() : "";
      const up = node.above ? serializeSlot(node.above).trim() : "";
      const down = node.below ? serializeSlot(node.below).trim() : "";
      let cond = "";
      if (up && down) {
        cond = `[${up}][${down}]`;
      } else if (up) {
        cond = `[${up}]`;
      } else if (down) {
        cond = `[][${down}]`;
      }
      return `\\ce{${lhs} ${arrow}${cond} ${rhs}}`;
    }

    case "cancel": {
      const inner = serializeSlot(node.content);
      if (node.target) {
        const t = serializeSlot(node.target).trim();
        return `\\cancelto{${t}}{${inner}}`;
      }
      return `\\cancel{${inner}}`;
    }
  }
}

export function normalizeLatex(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/\{\s+\}/g, "{}")
    .trim();
}
