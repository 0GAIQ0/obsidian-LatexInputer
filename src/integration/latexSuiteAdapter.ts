import { App, Editor, EditorPosition } from "obsidian";
import {
  createSlot,
  createTextNode,
  FormulaNode,
  nextId,
} from "../ast/formulaAst";
import { LATEX_DISPLAY_MAP, parseLatexToSlot } from "../ast/latexParser";

export interface LatexSuiteSnippet {
  trigger: string;
  replacement: string;
  options?: string;
  description?: string;
}

export interface LatexSuiteStatus {
  installed: boolean;
  enabled: boolean;
  version?: string;
  snippetCount: number;
}

export interface MathContext {
  inMath: boolean;
  mode: "none" | "inline" | "block";
  /** Full range including delimiters if cursor is inside an existing math span */
  from?: EditorPosition;
  to?: EditorPosition;
  /** Existing inner LaTeX content without $ / $$ delimiters */
  existingLatex?: string;
}

/**
 * Built-in LaTeX Suite compatible shorthand triggers for visual slot expansion.
 */
export const DEFAULT_LATEX_SUITE_SNIPPETS: LatexSuiteSnippet[] = [
  { trigger: "//", replacement: "\\frac{$0}{$1}", description: "分数" },
  { trigger: "sq", replacement: "\\sqrt{$0}", description: "平方根" },
  { trigger: "rt", replacement: "\\sqrt[$0]{$1}", description: "n次根" },
  { trigger: "int", replacement: "\\int_{$0}^{$1}", description: "定积分" },
  { trigger: "oint", replacement: "\\oint_{$0}^{$1}", description: "封闭积分" },
  { trigger: "iint", replacement: "\\iint_{$0}", description: "二重积分" },
  { trigger: "iiint", replacement: "\\iiint_{$0}", description: "三重积分" },
  { trigger: "sum", replacement: "\\sum_{$0}^{$1}", description: "求和" },
  { trigger: "prod", replacement: "\\prod_{$0}^{$1}", description: "连乘" },
  { trigger: "lim", replacement: "\\lim_{$0 \\to $1}", description: "极限" },
  { trigger: "@a", replacement: "\\alpha", description: "α" },
  { trigger: "@b", replacement: "\\beta", description: "β" },
  { trigger: "@g", replacement: "\\gamma", description: "γ" },
  { trigger: "@d", replacement: "\\delta", description: "δ" },
  { trigger: "@e", replacement: "\\varepsilon", description: "ε" },
  { trigger: "@t", replacement: "\\theta", description: "θ" },
  { trigger: "@l", replacement: "\\lambda", description: "λ" },
  { trigger: "@m", replacement: "\\mu", description: "μ" },
  { trigger: "@p", replacement: "\\pi", description: "π" },
  { trigger: "@s", replacement: "\\sigma", description: "σ" },
  { trigger: "@w", replacement: "\\omega", description: "ω" },
  { trigger: "@G", replacement: "\\Gamma", description: "Γ" },
  { trigger: "@D", replacement: "\\Delta", description: "Δ" },
  { trigger: "@O", replacement: "\\Omega", description: "Ω" },
  { trigger: "oo", replacement: "\\infty", description: "∞" },
  { trigger: "!=", replacement: "\\neq", description: "≠" },
  { trigger: "<=", replacement: "\\le", description: "≤" },
  { trigger: ">=", replacement: "\\ge", description: "≥" },
  { trigger: "->", replacement: "\\to", description: "→" },
  { trigger: "=>", replacement: "\\implies", description: "⇒" },
  { trigger: "<=>", replacement: "\\iff", description: "⇔" },
  { trigger: "+-", replacement: "\\pm", description: "±" },
  { trigger: "xx", replacement: "\\times", description: "×" },
  { trigger: "~~", replacement: "\\approx", description: "≈" },
];

export class LatexSuiteAdapter {
  private readonly pluginId = "obsidian-latex-suite";

  constructor(private readonly app: App) {}

  private getPluginsManager(): {
    plugins?: Record<string, any>;
    enabledPlugins?: Set<string>;
    manifests?: Record<string, { version?: string }>;
  } | null {
    return (this.app as any).plugins ?? null;
  }

  getStatus(): LatexSuiteStatus {
    const pm = this.getPluginsManager();
    if (!pm) {
      return { installed: false, enabled: false, snippetCount: 0 };
    }
    const manifest = pm.manifests?.[this.pluginId];
    const enabled = Boolean(pm.enabledPlugins?.has(this.pluginId));
    const instance = pm.plugins?.[this.pluginId];
    const snippets = enabled && instance ? this.readPluginSnippets(instance) : [];
    return {
      installed: Boolean(manifest || instance),
      enabled: enabled && Boolean(instance),
      version: manifest?.version ?? instance?.manifest?.version,
      snippetCount: snippets.length,
    };
  }

  /**
   * Read snippets exposed by obsidian-latex-suite if installed & enabled,
   * then merge with built-in LaTeX Suite compatible defaults.
   */
  getSnippets(includeDefaults = true): LatexSuiteSnippet[] {
    const pm = this.getPluginsManager();
    const instance = pm?.plugins?.[this.pluginId];
    const userSnippets = instance ? this.readPluginSnippets(instance) : [];

    if (!includeDefaults) return userSnippets;

    const seen = new Set(userSnippets.map((s) => s.trigger));
    const merged = [...userSnippets];
    for (const def of DEFAULT_LATEX_SUITE_SNIPPETS) {
      if (!seen.has(def.trigger)) {
        merged.push(def);
      }
    }
    return merged;
  }

  private isUsableLiteralSnippet(
    trigger: string,
    replacement: string,
    options?: string
  ): boolean {
    if (!trigger || trigger.length > 10) return false;
    // Skip regex snippets (options contains "r") or regex-like triggers/backreferences
    if (options && options.includes("r")) return false;
    if (/[()[\]{}*?^$|]/.test(trigger)) return false;
    if (/\[\[\d+\]\]/.test(replacement)) return false;
    return true;
  }

  private readPluginSnippets(instance: any): LatexSuiteSnippet[] {
    const results: LatexSuiteSnippet[] = [];
    try {
      // 1. Check already-parsed snippets array on plugin instance (used in recent LaTeX Suite versions)
      const candidates = [
        instance?.snippets,
        instance?.settings?.parsedSnippets,
      ];
      for (const list of candidates) {
        if (Array.isArray(list)) {
          for (const item of list) {
            const opts = typeof item?.options === "string" ? item.options : undefined;
            if (
              item &&
              typeof item.trigger === "string" &&
              typeof item.replacement === "string" &&
              this.isUsableLiteralSnippet(item.trigger, item.replacement, opts)
            ) {
              results.push({
                trigger: item.trigger,
                replacement: item.replacement,
                options: opts,
                description:
                  typeof item.description === "string"
                    ? item.description
                    : item.replacement,
              });
            }
          }
          if (results.length > 0) return results.slice(0, 60);
        }
      }

      // 2. Fallback: extract simple literal snippets from settings.snippets string
      const raw = instance?.settings?.snippets;
      if (typeof raw === "string" && raw.trim().length > 0) {
        const regex =
          /\{\s*trigger\s*:\s*["'`]([^"'`]{1,16})["'`]\s*,\s*replacement\s*:\s*["'`]([^"'`]{1,80})["'`](?:\s*,\s*options\s*:\s*["'`]([^"'`]*)["'`])?/g;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(raw)) !== null && results.length < 60) {
          const trigger = match[1];
          const replacement = match[2].replace(/\\\\/g, "\\");
          const opts = match[3];
          if (!this.isUsableLiteralSnippet(trigger, replacement, opts)) continue;
          results.push({
            trigger,
            replacement,
            options: opts,
            description: replacement,
          });
        }
      }
    } catch {
      // Never break the visual editor if LaTeX Suite's internal structure differs
    }
    return results;
  }

  /**
   * Convert a LaTeX Suite snippet replacement string (e.g. "\\frac{$0}{$1}" or "\\alpha")
   * into one or more visual AST FormulaNodes with dashed-box slots.
   */
  snippetToNodes(snippet: LatexSuiteSnippet): FormulaNode[] {
    const rep = snippet.replacement.trim();

    // Common structured templates for best visual dashed-box fidelity
    if (rep.startsWith("\\frac{")) {
      return [
        {
          type: "fraction",
          id: nextId("frac"),
          numerator: createSlot("a"),
          denominator: createSlot("b"),
          style: "frac",
        },
      ];
    }
    if (rep.startsWith("\\sqrt[")) {
      return [
        {
          type: "root",
          id: nextId("root"),
          index: createSlot("n"),
          radicand: createSlot("x"),
        },
      ];
    }
    if (rep.startsWith("\\sqrt{")) {
      return [
        {
          type: "root",
          id: nextId("root"),
          radicand: createSlot("x"),
        },
      ];
    }
    if (/^\\(int|oint|iint|iiint|oiint)/.test(rep)) {
      const m = rep.match(/^\\(int|oint|iint|iiint|oiint)/);
      const kind = (m?.[1] ?? "int") as "int" | "oint" | "iint" | "iiint" | "oiint";
      const hasLimits = rep.includes("_") || rep.includes("^");
      return [
        {
          type: "integral",
          id: nextId("int"),
          kind,
          hasLimits,
          lower: hasLimits ? createSlot("a") : undefined,
          upper: hasLimits ? createSlot("b") : undefined,
          integrand: createSlot("f(x)"),
          differential: createSlot("x"),
        },
      ];
    }
    if (/^\\(sum|prod)/.test(rep)) {
      const kind = rep.startsWith("\\prod") ? "prod" : "sum";
      return [
        {
          type: "bigop",
          id: nextId("big"),
          kind,
          lower: createSlot("i=1"),
          upper: createSlot("n"),
          body: createSlot("a_i"),
        },
      ];
    }
    if (rep.startsWith("\\lim")) {
      return [
        {
          type: "limit",
          id: nextId("lim"),
          variable: createSlot("x"),
          target: createSlot("a"),
          body: createSlot("f(x)"),
        },
      ];
    }

    // Strip LaTeX Suite tabstop placeholders ($0, $1, ${0:placeholder}) and parse into AST
    const cleaned = rep
      .replace(/\$\{\d+:([^}]*)\}/g, "$1")
      .replace(/\$\d+/g, "");

    if (cleaned in LATEX_DISPLAY_MAP) {
      return [createTextNode(cleaned, LATEX_DISPLAY_MAP[cleaned])];
    }

    const parsed = parseLatexToSlot(cleaned);
    if (parsed.children.length > 0) {
      return parsed.children;
    }

    return [createTextNode(cleaned, LATEX_DISPLAY_MAP[cleaned] ?? cleaned)];
  }

  /**
   * Detect whether the Obsidian editor cursor is currently inside $...$ or $$...$$.
   * Coordinates cleanly with LaTeX Suite so we never double-wrap $ delimiters.
   */
  detectMathContext(editor: Editor): MathContext {
    const cursor = editor.getCursor();
    const lineText = editor.getLine(cursor.line);

    // 1. Check inline/single-line $$...$$ or $...$
    const inlineMatch = findEnclosingMathOnLine(lineText, cursor.ch);
    if (inlineMatch) {
      return {
        inMath: true,
        mode: inlineMatch.isBlock ? "block" : "inline",
        from: { line: cursor.line, ch: inlineMatch.start },
        to: { line: cursor.line, ch: inlineMatch.end },
        existingLatex: inlineMatch.inner,
      };
    }

    // 2. Check multi-line $$ ... $$ block
    const lineCount = editor.lineCount();
    let openLine = -1;
    let countBefore = 0;
    for (let i = 0; i <= cursor.line; i++) {
      const text = editor.getLine(i).trim();
      if (text === "$$") {
        countBefore++;
        openLine = i;
      }
    }

    if (countBefore % 2 === 1 && openLine !== -1) {
      let closeLine = -1;
      for (let i = cursor.line + 1; i < lineCount; i++) {
        if (editor.getLine(i).trim() === "$$") {
          closeLine = i;
          break;
        }
      }
      if (closeLine !== -1) {
        const innerLines: string[] = [];
        for (let i = openLine + 1; i < closeLine; i++) {
          innerLines.push(editor.getLine(i));
        }
        return {
          inMath: true,
          mode: "block",
          from: { line: openLine, ch: 0 },
          to: { line: closeLine, ch: editor.getLine(closeLine).length },
          existingLatex: innerLines.join("\n").trim(),
        };
      }
      return { inMath: true, mode: "block" };
    }

    return { inMath: false, mode: "none" };
  }
}

function findEnclosingMathOnLine(
  line: string,
  ch: number
): { start: number; end: number; inner: string; isBlock: boolean } | null {
  // Scan for $$...$$ and $...$ spans on the current line
  let i = 0;
  while (i < line.length) {
    if (line[i] === "\\") {
      i += 2;
      continue;
    }
    if (line[i] === "$") {
      const isBlock = line[i + 1] === "$";
      const delimLen = isBlock ? 2 : 1;
      const start = i;
      i += delimLen;
      const innerStart = i;
      let foundEnd = -1;
      while (i < line.length) {
        if (line[i] === "\\") {
          i += 2;
          continue;
        }
        if (isBlock && line[i] === "$" && line[i + 1] === "$") {
          foundEnd = i + 2;
          break;
        }
        if (!isBlock && line[i] === "$") {
          foundEnd = i + 1;
          break;
        }
        i++;
      }
      if (foundEnd !== -1) {
        if (ch >= start && ch <= foundEnd) {
          return {
            start,
            end: foundEnd,
            inner: line.slice(innerStart, foundEnd - delimLen).trim(),
            isBlock,
          };
        }
        i = foundEnd;
        continue;
      }
    }
    i++;
  }
  return null;
}
