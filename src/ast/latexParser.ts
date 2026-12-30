import {
  AccentKind,
  BigOpKind,
  BracketKind,
  createSlot,
  createTextNode,
  FormulaNode,
  IntegralKind,
  MatrixEnv,
  nextId,
  SlotNode,
} from "./formulaAst";

/**
 * Map of common LaTeX commands to friendly visual glyphs in the editor.
 */
export const LATEX_DISPLAY_MAP: Record<string, string> = {
  "\\alpha": "α",
  "\\beta": "β",
  "\\gamma": "γ",
  "\\delta": "δ",
  "\\epsilon": "ϵ",
  "\\varepsilon": "ε",
  "\\zeta": "ζ",
  "\\eta": "η",
  "\\theta": "θ",
  "\\vartheta": "ϑ",
  "\\iota": "ι",
  "\\kappa": "κ",
  "\\lambda": "λ",
  "\\mu": "μ",
  "\\nu": "ν",
  "\\xi": "ξ",
  "\\pi": "π",
  "\\rho": "ρ",
  "\\sigma": "σ",
  "\\tau": "τ",
  "\\upsilon": "υ",
  "\\phi": "ϕ",
  "\\varphi": "φ",
  "\\chi": "χ",
  "\\psi": "ψ",
  "\\omega": "ω",
  "\\Gamma": "Γ",
  "\\Delta": "Δ",
  "\\Theta": "Θ",
  "\\Lambda": "Λ",
  "\\Xi": "Ξ",
  "\\Pi": "Π",
  "\\Sigma": "Σ",
  "\\Upsilon": "Υ",
  "\\Phi": "Φ",
  "\\Psi": "Ψ",
  "\\Omega": "Ω",
  "\\pm": "±",
  "\\mp": "∓",
  "\\times": "×",
  "\\div": "÷",
  "\\cdot": "·",
  "\\ast": "∗",
  "\\circ": "∘",
  "\\bullet": "•",
  "\\oplus": "⊕",
  "\\otimes": "⊗",
  "\\neq": "≠",
  "\\ne": "≠",
  "\\approx": "≈",
  "\\equiv": "≡",
  "\\sim": "∼",
  "\\simeq": "≃",
  "\\cong": "≅",
  "\\propto": "∝",
  "\\le": "≤",
  "\\leq": "≤",
  "\\ge": "≥",
  "\\geq": "≥",
  "\\ll": "≪",
  "\\gg": "≫",
  "\\in": "∈",
  "\\notin": "∉",
  "\\subset": "⊂",
  "\\subseteq": "⊆",
  "\\supset": "⊃",
  "\\supseteq": "⊇",
  "\\cup": "∪",
  "\\cap": "∩",
  "\\emptyset": "∅",
  "\\varnothing": "∅",
  "\\forall": "∀",
  "\\exists": "∃",
  "\\neg": "¬",
  "\\land": "∧",
  "\\lor": "∨",
  "\\implies": "⇒",
  "\\iff": "⇔",
  "\\to": "→",
  "\\rightarrow": "→",
  "\\leftarrow": "←",
  "\\mapsto": "↦",
  "\\infty": "∞",
  "\\partial": "∂",
  "\\nabla": "∇",
  "\\therefore": "∴",
  "\\because": "∵",
  "\\dots": "…",
  "\\cdots": "⋯",
  "\\ldots": "…",
  "\\mathbb{R}": "ℝ",
  "\\mathbb{N}": "ℕ",
  "\\mathbb{Z}": "ℤ",
  "\\mathbb{Q}": "ℚ",
  "\\mathbb{C}": "ℂ",
  "\\hbar": "ħ",
  "\\perp": "⊥",
  "\\parallel": "∥",
  "\\downarrow": "↓",
  "\\uparrow": "↑",
  "\\rightleftharpoons": "⇌",
  "\\AA": "Å",
  "\\leqslant": "⩽",
  "\\geqslant": "⩾",
  "\\blacksquare": "■",
  "\\square": "□",
  "\\triangleq": "≜",
  "\\nless": "≮",
  "\\ngtr": "≯",
  "\\nsubseteq": "⊈",
  "\\subsetneq": "⊊",
  "\\supsetneq": "⊋",
  "\\mid": "∣",
  "\\nmid": "∤",
  "\\setminus": "∖",
  "\\leftrightarrow": "↔",
  "\\Leftarrow": "⇐",
  "\\Rightarrow": "⇒",
  "\\hookrightarrow": "↪",
  "\\twoheadrightarrow": "↠",
  "\\angle": "∠",
  "\\measuredangle": "∡",
  "\\triangle": "△",
  "\\star": "⋆",
  "\\odot": "⊙",
  "\\dagger": "†",
  "\\ddagger": "‡",
  "\\aleph": "ℵ",
  "\\ell": "ℓ",
  "\\Re": "ℜ",
  "\\Im": "ℑ",
  "\\wp": "℘",
  "\\mathbb{P}": "ℙ",
  "\\mathbb{E}": "𝔼",
};

const INTEGRAL_COMMANDS: Record<string, IntegralKind> = {
  int: "int",
  oint: "oint",
  iint: "iint",
  iiint: "iiint",
  oiint: "oiint",
};

const BIGOP_COMMANDS: Record<string, BigOpKind> = {
  sum: "sum",
  prod: "prod",
  bigcup: "bigcup",
  bigcap: "bigcap",
};

const ACCENT_COMMANDS: Record<string, AccentKind> = {
  vec: "vec",
  hat: "hat",
  bar: "bar",
  tilde: "tilde",
  dot: "dot",
  ddot: "ddot",
  overline: "overline",
  underline: "underline",
};

const MATRIX_ENVS = new Set<string>(["pmatrix", "bmatrix", "vmatrix", "Bmatrix", "cases"]);

/**
 * Lightweight recursive-descent parser that converts common standard LaTeX into our visual AST.
 * Any unrecognized commands are safely preserved as TextNode so no LaTeX is ever lost.
 */
export function parseLatexToSlot(input: string): SlotNode {
  const trimmed = input.trim();
  const parser = new LatexParser(trimmed);
  return createSlot("", parser.parseNodes());
}

class LatexParser {
  private pos = 0;
  private readonly len: number;

  constructor(private readonly src: string) {
    this.len = src.length;
  }

  private peek(): string {
    return this.src[this.pos] ?? "";
  }

  private skipSpaces(): void {
    while (this.pos < this.len && /\s/.test(this.src[this.pos])) {
      this.pos++;
    }
  }

  private readGroup(open = "{", close = "}"): string {
    this.skipSpaces();
    if (this.peek() !== open) {
      // Single token fallback
      if (this.peek() === "\\") {
        return this.readCommand();
      }
      const ch = this.src[this.pos] ?? "";
      this.pos++;
      return ch;
    }
    this.pos++; // consume open
    let depth = 1;
    const start = this.pos;
    while (this.pos < this.len && depth > 0) {
      const ch = this.src[this.pos];
      if (ch === "\\") {
        this.pos += 2;
        continue;
      }
      if (ch === open) depth++;
      else if (ch === close) depth--;
      this.pos++;
    }
    return this.src.slice(start, this.pos - 1);
  }

  private readOptionalBracket(): string | null {
    this.skipSpaces();
    if (this.peek() !== "[") return null;
    return this.readGroup("[", "]");
  }

  private readCommand(): string {
    const start = this.pos;
    this.pos++; // consume '\'
    if (this.pos >= this.len) return "\\";
    if (!/[a-zA-Z]/.test(this.src[this.pos])) {
      this.pos++;
      return this.src.slice(start, this.pos);
    }
    while (this.pos < this.len && /[a-zA-Z]/.test(this.src[this.pos])) {
      this.pos++;
    }
    return this.src.slice(start, this.pos);
  }

  parseNodes(stopAt?: string): FormulaNode[] {
    const nodes: FormulaNode[] = [];

    while (this.pos < this.len) {
      this.skipSpaces();
      if (this.pos >= this.len) break;
      if (stopAt && this.src.startsWith(stopAt, this.pos)) {
        break;
      }

      const ch = this.peek();

      // Handle postfix ^ and _ attached to previous node
      if (ch === "^" || ch === "_") {
        const prev = nodes.pop();
        const baseSlot = createSlot("x", prev ? [prev] : []);
        let subSlot: SlotNode | undefined;
        let supSlot: SlotNode | undefined;

        while (this.pos < this.len) {
          this.skipSpaces();
          const c = this.peek();
          if (c === "_" && !subSlot) {
            this.pos++;
            const raw = this.readGroup();
            subSlot = parseLatexToSlot(raw);
            subSlot.placeholder = "i";
          } else if (c === "^" && !supSlot) {
            this.pos++;
            const raw = this.readGroup();
            supSlot = parseLatexToSlot(raw);
            supSlot.placeholder = "y";
          } else {
            break;
          }
        }

        if (subSlot && supSlot) {
          nodes.push({
            type: "subsuper",
            id: nextId("ss"),
            base: baseSlot,
            subscript: subSlot,
            superscript: supSlot,
          });
        } else if (supSlot) {
          nodes.push({
            type: "power",
            id: nextId("pow"),
            base: baseSlot,
            exponent: supSlot,
          });
        } else if (subSlot) {
          nodes.push({
            type: "subscript",
            id: nextId("sub"),
            base: baseSlot,
            subscript: subSlot,
          });
        }
        continue;
      }

      if (ch === "{") {
        const inner = this.readGroup();
        const parsed = new LatexParser(inner).parseNodes();
        // If followed immediately by ^ or _, keep as single group by collapsing into base on next iteration
        if (parsed.length === 1) {
          nodes.push(parsed[0]);
        } else {
          nodes.push(...parsed);
        }
        continue;
      }

      if (ch === "\\") {
        const cmd = this.readCommand();
        const name = cmd.slice(1);

        if (name === "frac" || name === "dfrac" || name === "binom") {
          const numRaw = this.readGroup();
          const denRaw = this.readGroup();
          const numSlot = parseLatexToSlot(numRaw);
          numSlot.placeholder = "a";
          const denSlot = parseLatexToSlot(denRaw);
          denSlot.placeholder = "b";
          nodes.push({
            type: "fraction",
            id: nextId("frac"),
            numerator: numSlot,
            denominator: denSlot,
            style: name === "dfrac" ? "dfrac" : name === "binom" ? "binom" : "frac",
          });
          continue;
        }

        if (name === "sqrt") {
          const opt = this.readOptionalBracket();
          const radRaw = this.readGroup();
          const radSlot = parseLatexToSlot(radRaw);
          radSlot.placeholder = "x";
          let idxSlot: SlotNode | undefined;
          if (opt !== null) {
            idxSlot = parseLatexToSlot(opt);
            idxSlot.placeholder = "n";
          }
          nodes.push({
            type: "root",
            id: nextId("root"),
            radicand: radSlot,
            index: idxSlot,
          });
          continue;
        }

        if (name in INTEGRAL_COMMANDS) {
          const kind = INTEGRAL_COMMANDS[name];
          let lower: SlotNode | undefined;
          let upper: SlotNode | undefined;
          while (this.pos < this.len) {
            this.skipSpaces();
            const c = this.peek();
            if (c === "_" && !lower) {
              this.pos++;
              lower = parseLatexToSlot(this.readGroup());
              lower.placeholder = "a";
            } else if (c === "^" && !upper) {
              this.pos++;
              upper = parseLatexToSlot(this.readGroup());
              upper.placeholder = "b";
            } else {
              break;
            }
          }
          const hasLimits = Boolean(lower || upper);
          nodes.push({
            type: "integral",
            id: nextId("int"),
            kind,
            hasLimits,
            lower: hasLimits ? (lower ?? createSlot("a")) : undefined,
            upper: hasLimits ? (upper ?? createSlot("b")) : undefined,
            integrand: createSlot("f(x)"),
          });
          continue;
        }

        if (name in BIGOP_COMMANDS) {
          const kind = BIGOP_COMMANDS[name];
          let lower: SlotNode | undefined;
          let upper: SlotNode | undefined;
          while (this.pos < this.len) {
            this.skipSpaces();
            const c = this.peek();
            if (c === "_" && !lower) {
              this.pos++;
              lower = parseLatexToSlot(this.readGroup());
              lower.placeholder = "i=1";
            } else if (c === "^" && !upper) {
              this.pos++;
              upper = parseLatexToSlot(this.readGroup());
              upper.placeholder = "n";
            } else {
              break;
            }
          }
          nodes.push({
            type: "bigop",
            id: nextId("big"),
            kind,
            lower: lower ?? createSlot("i=1"),
            upper: upper ?? createSlot("n"),
            body: createSlot("a_i"),
          });
          continue;
        }

        if (name === "lim") {
          let vSlot = createSlot("x");
          let tSlot = createSlot("\\infty");
          this.skipSpaces();
          if (this.peek() === "_") {
            this.pos++;
            const sub = this.readGroup();
            const parts = sub.split(/\\to|\\rightarrow/);
            if (parts.length >= 2) {
              vSlot = parseLatexToSlot(parts[0]);
              tSlot = parseLatexToSlot(parts.slice(1).join("\\to"));
            } else {
              vSlot = parseLatexToSlot(sub);
            }
          }
          nodes.push({
            type: "limit",
            id: nextId("lim"),
            variable: vSlot,
            target: tSlot,
            body: createSlot("f(x)"),
          });
          continue;
        }

        if (name in ACCENT_COMMANDS) {
          const inner = this.readGroup();
          const content = parseLatexToSlot(inner);
          content.placeholder = "x";
          nodes.push({
            type: "accent",
            id: nextId("acc"),
            kind: ACCENT_COMMANDS[name],
            content,
          });
          continue;
        }

        if (name === "left") {
          this.skipSpaces();
          const delim = this.readDelimiter();
          const kind = delimiterToBracketKind(delim);
          const rightIdx = this.findMatchingRight();
          if (kind && rightIdx !== -1) {
            const innerRaw = this.src.slice(this.pos, rightIdx);
            this.pos = rightIdx + 6; // skip "\right"
            this.skipSpaces();
            this.readDelimiter();
            const content = parseLatexToSlot(innerRaw);
            content.placeholder = "x";
            nodes.push({
              type: "bracket",
              id: nextId("brk"),
              kind,
              content,
            });
            continue;
          }
        }

        if (name === "begin") {
          const env = this.readGroup().trim();
          const endTag = `\\end{${env}}`;
          const endIdx = this.src.indexOf(endTag, this.pos);
          if (MATRIX_ENVS.has(env) && endIdx !== -1) {
            const body = this.src.slice(this.pos, endIdx);
            this.pos = endIdx + endTag.length;
            const rows = body
              .split("\\\\")
              .map((rowStr) =>
                rowStr.split("&").map((cell) => {
                  const slot = parseLatexToSlot(cell);
                  slot.placeholder = "·";
                  return slot;
                })
              );
            nodes.push({
              type: "matrix",
              id: nextId("mat"),
              env: env as MatrixEnv,
              rows: rows.length > 0 ? rows : [[createSlot("a"), createSlot("b")]],
            });
            continue;
          }
        }

        if (name === "mathbb") {
          const arg = this.readGroup().trim();
          const full = `\\mathbb{${arg}}`;
          nodes.push(createTextNode(full, LATEX_DISPLAY_MAP[full] ?? arg));
          continue;
        }

        if (name === "mathrm" || name === "text" || name === "mathbf") {
          const inner = this.readGroup();
          const content = parseLatexToSlot(inner);
          content.placeholder = "文本";
          nodes.push({
            type: "textStyle",
            id: nextId("ts"),
            kind: name,
            content,
          });
          continue;
        }

        if (name === "ce") {
          const inner = this.readGroup();
          const content = parseLatexToSlot(inner);
          content.placeholder = "H2O";
          nodes.push({
            type: "chem",
            id: nextId("ce"),
            variant: "expr",
            primary: content,
          });
          continue;
        }

        if (name === "cancel") {
          const inner = this.readGroup();
          const content = parseLatexToSlot(inner);
          content.placeholder = "x";
          nodes.push({
            type: "cancel",
            id: nextId("can"),
            content,
          });
          continue;
        }

        if (name === "cancelto") {
          const targetRaw = this.readGroup();
          const inner = this.readGroup();
          const target = parseLatexToSlot(targetRaw);
          target.placeholder = "0";
          const content = parseLatexToSlot(inner);
          content.placeholder = "x";
          nodes.push({
            type: "cancel",
            id: nextId("can"),
            content,
            target,
          });
          continue;
        }

        // Ignore thin spacing commands like \,
        if (name === "," || name === ";" || name === "!") {
          continue;
        }

        nodes.push(createTextNode(cmd, LATEX_DISPLAY_MAP[cmd] ?? cmd));
        continue;
      }

      // Regular character
      this.pos++;
      nodes.push(createTextNode(ch, ch));
    }

    return nodes;
  }

  private readDelimiter(): string {
    if (this.peek() === "\\") {
      return this.readCommand();
    }
    const ch = this.src[this.pos] ?? "";
    this.pos++;
    return ch;
  }

  private findMatchingRight(): number {
    let depth = 1;
    let i = this.pos;
    while (i < this.len) {
      if (this.src.startsWith("\\left", i)) {
        depth++;
        i += 5;
        continue;
      }
      if (this.src.startsWith("\\right", i)) {
        depth--;
        if (depth === 0) return i;
        i += 6;
        continue;
      }
      i++;
    }
    return -1;
  }
}

function delimiterToBracketKind(delim: string): BracketKind | null {
  switch (delim) {
    case "(":
      return "paren";
    case "[":
      return "bracket";
    case "\\{":
      return "brace";
    case "|":
      return "abs";
    case "\\|":
      return "norm";
    case "\\langle":
      return "angle";
    default:
      return null;
  }
}
