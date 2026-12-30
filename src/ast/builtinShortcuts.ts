import {
  createSlot,
  createTextNode,
  FormulaNode,
  nextId,
} from "../ast/formulaAst";

export interface BuiltinShortcut {
  trigger: string;
  label: string;
  category: "结构" | "微积分" | "希腊字母" | "符号";
  /** If true, consumes the node immediately before the trigger as base (e.g. sr -> x^2) */
  wrapsPrevious?: boolean;
  create: (prevNode?: FormulaNode) => FormulaNode;
}

/**
 * Built-in LaTeX Suite-style shorthand triggers that work out of the box
 * inside any dashed-box slot without requiring the external LaTeX Suite plugin.
 *
 * Prefix-free guarantee: NO trigger is a prefix of any other trigger, so
 * real-time per-keystroke expansion never shadows a longer shortcut.
 */
export const BUILTIN_SHORTCUTS: BuiltinShortcut[] = [
  // Structures (short non-conflicting triggers + standard \command triggers)
  {
    trigger: "//",
    label: "分数 a/b",
    category: "结构",
    create: () => ({
      type: "fraction",
      id: nextId("frac"),
      numerator: createSlot("a"),
      denominator: createSlot("b"),
      style: "frac",
    }),
  },
  {
    trigger: "\\frac",
    label: "分数 a/b",
    category: "结构",
    create: () => ({
      type: "fraction",
      id: nextId("frac"),
      numerator: createSlot("a"),
      denominator: createSlot("b"),
      style: "frac",
    }),
  },
  {
    trigger: "sq",
    label: "平方根 √x",
    category: "结构",
    create: () => ({
      type: "root",
      id: nextId("root"),
      radicand: createSlot("x"),
    }),
  },
  {
    trigger: "\\sqrt",
    label: "平方根 √x",
    category: "结构",
    create: () => ({
      type: "root",
      id: nextId("root"),
      radicand: createSlot("x"),
    }),
  },
  {
    trigger: "\\nrt",
    label: "n次根 ⁿ√x",
    category: "结构",
    create: () => ({
      type: "root",
      id: nextId("root"),
      index: createSlot("n"),
      radicand: createSlot("x"),
    }),
  },
  {
    trigger: "sr",
    label: "平方 x²",
    category: "结构",
    wrapsPrevious: true,
    create: (prev) => ({
      type: "power",
      id: nextId("pow"),
      base: createSlot("x", prev ? [prev] : []),
      exponent: createSlot("y", [createTextNode("2", "2")]),
    }),
  },
  {
    trigger: "cb",
    label: "立方 x³",
    category: "结构",
    wrapsPrevious: true,
    create: (prev) => ({
      type: "power",
      id: nextId("pow"),
      base: createSlot("x", prev ? [prev] : []),
      exponent: createSlot("y", [createTextNode("3", "3")]),
    }),
  },
  {
    trigger: "@_",
    label: "上下标 xᵢⁿ",
    category: "结构",
    wrapsPrevious: true,
    create: (prev) => ({
      type: "subsuper",
      id: nextId("ss"),
      base: createSlot("x", prev ? [prev] : []),
      subscript: createSlot("i"),
      superscript: createSlot("n"),
    }),
  },
  {
    trigger: "\\ss",
    label: "上下标 xᵢⁿ",
    category: "结构",
    wrapsPrevious: true,
    create: (prev) => ({
      type: "subsuper",
      id: nextId("ss"),
      base: createSlot("x", prev ? [prev] : []),
      subscript: createSlot("i"),
      superscript: createSlot("n"),
    }),
  },
  {
    trigger: "@(",
    label: "自适应括号 ( )",
    category: "结构",
    create: () => ({
      type: "bracket",
      id: nextId("brk"),
      kind: "paren",
      content: createSlot("x"),
    }),
  },
  {
    trigger: "@[",
    label: "自适应方括号 [ ]",
    category: "结构",
    create: () => ({
      type: "bracket",
      id: nextId("brk"),
      kind: "bracket",
      content: createSlot("x"),
    }),
  },
  {
    trigger: "@{",
    label: "集合花括号 { }",
    category: "结构",
    create: () => ({
      type: "bracket",
      id: nextId("brk"),
      kind: "brace",
      content: createSlot("x"),
    }),
  },
  {
    trigger: "@|",
    label: "绝对值 |x|",
    category: "结构",
    create: () => ({
      type: "bracket",
      id: nextId("brk"),
      kind: "abs",
      content: createSlot("x"),
    }),
  },
  {
    trigger: "\\vec",
    label: "向量 x⃗",
    category: "结构",
    create: () => ({
      type: "accent",
      id: nextId("acc"),
      kind: "vec",
      content: createSlot("x"),
    }),
  },
  {
    trigger: "\\hat",
    label: "帽符 x̂",
    category: "结构",
    create: () => ({
      type: "accent",
      id: nextId("acc"),
      kind: "hat",
      content: createSlot("x"),
    }),
  },
  {
    trigger: "\\bar",
    label: "上横线 x̄",
    category: "结构",
    create: () => ({
      type: "accent",
      id: nextId("acc"),
      kind: "bar",
      content: createSlot("x"),
    }),
  },
  {
    trigger: "\\ce",
    label: "化学式 \\ce{}",
    category: "结构",
    create: () => ({
      type: "chem",
      id: nextId("ce"),
      variant: "expr",
      primary: createSlot("H2O"),
    }),
  },
  {
    trigger: "\\cancel",
    label: "约分划掉",
    category: "结构",
    create: () => ({
      type: "cancel",
      id: nextId("can"),
      content: createSlot("x"),
    }),
  },

  // Calculus (using standard \command syntax — zero conflict with @greek)
  {
    trigger: "\\dd",
    label: "微分算子 \\mathrm{d}",
    category: "微积分",
    create: () => createTextNode("\\mathrm{d}", "d"),
  },
  {
    trigger: "\\dv",
    label: "导数 dy/dx",
    category: "微积分",
    create: () => ({
      type: "derivative",
      id: nextId("der"),
      partial: false,
      variable: createSlot("x"),
      expression: createSlot("y"),
    }),
  },
  {
    trigger: "\\pv",
    label: "偏导数 ∂f/∂x",
    category: "微积分",
    create: () => ({
      type: "derivative",
      id: nextId("pder"),
      partial: true,
      variable: createSlot("x"),
      expression: createSlot("f"),
    }),
  },
  {
    trigger: "\\pa",
    label: "偏微符 ∂",
    category: "微积分",
    create: () => createTextNode("\\partial", "∂"),
  },
  {
    trigger: "\\int",
    label: "积分 ∫（上下界留空自动省略）",
    category: "微积分",
    create: () => ({
      type: "integral",
      id: nextId("int"),
      kind: "int",
      hasLimits: true,
      lower: createSlot("a"),
      upper: createSlot("b"),
      integrand: createSlot("被积式"),
    }),
  },
  {
    trigger: "\\oint",
    label: "封闭积分 ∮",
    category: "微积分",
    create: () => ({
      type: "integral",
      id: nextId("oint"),
      kind: "oint",
      hasLimits: true,
      lower: createSlot("C"),
      upper: createSlot(""),
      integrand: createSlot("被积式"),
    }),
  },
  {
    trigger: "\\iint",
    label: "二重积分 ∬",
    category: "微积分",
    create: () => ({
      type: "integral",
      id: nextId("iint"),
      kind: "iint",
      hasLimits: true,
      lower: createSlot("D"),
      upper: createSlot(""),
      integrand: createSlot("被积式"),
    }),
  },
  {
    trigger: "\\iiint",
    label: "三重积分 ∭",
    category: "微积分",
    create: () => ({
      type: "integral",
      id: nextId("iiint"),
      kind: "iiint",
      hasLimits: true,
      lower: createSlot("Ω"),
      upper: createSlot(""),
      integrand: createSlot("被积式"),
    }),
  },
  {
    trigger: "\\sum",
    label: "求和 ∑",
    category: "微积分",
    create: () => ({
      type: "bigop",
      id: nextId("sum"),
      kind: "sum",
      lower: createSlot("i=1"),
      upper: createSlot("n"),
      body: createSlot("a_i"),
    }),
  },
  {
    trigger: "\\prod",
    label: "连乘 ∏",
    category: "微积分",
    create: () => ({
      type: "bigop",
      id: nextId("prod"),
      kind: "prod",
      lower: createSlot("i=1"),
      upper: createSlot("n"),
      body: createSlot("a_i"),
    }),
  },
  {
    trigger: "\\lim",
    label: "极限 lim",
    category: "微积分",
    create: () => ({
      type: "limit",
      id: nextId("lim"),
      variable: createSlot("x"),
      target: createSlot("a"),
      body: createSlot("f(x)"),
    }),
  },

  // Greek letters (@ + single letter, strictly prefix-free)
  ...(
    [
      ["@a", "\\alpha", "α"],
      ["@b", "\\beta", "β"],
      ["@g", "\\gamma", "γ"],
      ["@d", "\\delta", "δ"],
      ["@e", "\\varepsilon", "ε"],
      ["@z", "\\zeta", "ζ"],
      ["@t", "\\theta", "θ"],
      ["@l", "\\lambda", "λ"],
      ["@m", "\\mu", "μ"],
      ["@p", "\\pi", "π"],
      ["@r", "\\rho", "ρ"],
      ["@s", "\\sigma", "σ"],
      ["@f", "\\varphi", "φ"],
      ["@y", "\\psi", "ψ"],
      ["@w", "\\omega", "ω"],
      ["@G", "\\Gamma", "Γ"],
      ["@D", "\\Delta", "Δ"],
      ["@T", "\\Theta", "Θ"],
      ["@L", "\\Lambda", "Λ"],
      ["@S", "\\Sigma", "Σ"],
      ["@O", "\\Omega", "Ω"],
    ] as Array<[string, string, string]>
  ).map(([trigger, latex, glyph]): BuiltinShortcut => ({
    trigger,
    label: glyph,
    category: "希腊字母",
    create: () => createTextNode(latex, glyph),
  })),

  // Operators & Relations (strictly prefix-free)
  ...(
    [
      ["oo", "\\infty", "∞"],
      ["!=", "\\neq", "≠"],
      ["!<", "\\nless", "≮ 不小于"],
      ["!>", "\\ngtr", "≯ 不大于"],
      ["<=", "\\le", "≤"],
      [">=", "\\ge", "≥"],
      ["<<", "\\ll", "≪ 远小于"],
      [">>", "\\gg", "≫ 远大于"],
      ["===", "\\equiv", "≡ 恒等于"],
      ["->", "\\to", "→"],
      ["=>", "\\implies", "⇒"],
      ["<->", "\\iff", "⇔"],
      ["+-", "\\pm", "±"],
      ["-+", "\\mp", "∓"],
      ["xx", "\\times", "× 叉乘"],
      ["**", "\\cdot", "· 点乘"],
      ["\\times", "\\times", "× 叉乘"],
      ["\\cdot", "\\cdot", "· 点乘"],
      ["~~", "\\approx", "≈"],
    ] as Array<[string, string, string]>
  ).map(([trigger, latex, glyph]): BuiltinShortcut => ({
    trigger,
    label: glyph,
    category: "符号",
    create: () => createTextNode(latex, glyph.split(" ")[0]),
  })),
];
