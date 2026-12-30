import { BUILTIN_SHORTCUTS } from "../ast/builtinShortcuts";
import {
  collectSlots,
  createSlot,
  createTextNode,
  findParentSlotOfSlot,
  findSlotById,
  FormulaNode,
  getNodeSlots,
  IntegralKind,
  MatrixNode,
  nextId,
  normalizeLatex,
  serializeSlot,
  SlotNode,
} from "../ast/formulaAst";
import { parseLatexToSlot } from "../ast/latexParser";
import {
  LatexSuiteAdapter,
  LatexSuiteSnippet,
} from "../integration/latexSuiteAdapter";

export interface VisualEditorOptions {
  initialLatex?: string;
  enableBuiltinShortcuts: boolean;
  inequalityStyle: "standard" | "slanted";
  enableLatexSuiteSnippets: boolean;
  latexSuiteAdapter: LatexSuiteAdapter;
  onChange: (latex: string) => void;
  onSubmit: () => void;
}

/**
 * Interactive AST-based visual formula editor.
 * Every customizable slot renders as a clickable/tappable dashed box (虚线方框),
 * and the cursor (activeSlotId + activeIndex) can be placed at any position
 * between characters or modules — never restricted to appending at the end.
 */
export class VisualFormulaEditor {
  private root: SlotNode;
  private activeSlotId: string;
  private activeIndex = 0;
  private history: string[] = [];
  private snippets: LatexSuiteSnippet[] = [];
  private activeInputEl: HTMLInputElement | null = null;
  private isComposing = false;

  constructor(
    private readonly container: HTMLElement,
    private readonly options: VisualEditorOptions
  ) {
    this.root = options.initialLatex
      ? parseLatexToSlot(options.initialLatex)
      : createSlot("点击此处输入或从下方选择函数");
    this.activeSlotId = this.root.id;
    this.activeIndex = this.root.children.length;
    this.snippets = options.enableLatexSuiteSnippets
      ? options.latexSuiteAdapter.getSnippets(false)
      : [];

    // If initial latex was parsed into nested slots, focus the first empty slot if any
    if (options.initialLatex) {
      const slots = collectSlots(this.root);
      const firstEmpty = slots.find((s) => s.id !== this.root.id && s.children.length === 0);
      if (firstEmpty) {
        this.activeSlotId = firstEmpty.id;
        this.activeIndex = 0;
      }
    }

    this.render(true);
    this.notifyChange();
  }

  public getLatex(): string {
    return normalizeLatex(serializeSlot(this.root));
  }

  public setLatex(rawLatex: string): void {
    this.pushHistory();
    this.root = parseLatexToSlot(rawLatex);
    if (!this.root.placeholder) {
      this.root.placeholder = "点击此处输入或从下方选择函数";
    }
    this.activeSlotId = this.root.id;
    this.activeIndex = this.root.children.length;
    this.render(true);
    this.notifyChange();
  }

  public clear(): void {
    this.pushHistory();
    this.root = createSlot("点击此处输入或从下方选择函数");
    this.activeSlotId = this.root.id;
    this.activeIndex = 0;
    this.render(true);
    this.notifyChange();
  }

  public undo(): void {
    const prev = this.history.pop();
    if (prev === undefined) return;
    this.root = parseLatexToSlot(prev);
    this.root.placeholder = "点击此处输入或从下方选择函数";
    this.activeSlotId = this.root.id;
    this.activeIndex = this.root.children.length;
    this.render(true);
    this.notifyChange();
  }

  public insertNode(node: FormulaNode): void {
    this.pushHistory();
    const slot = this.getActiveSlot();
    const idx = this.clampIndex(slot, this.activeIndex);
    slot.children.splice(idx, 0, node);

    // Automatically move cursor into the first dashed-box slot of the newly inserted template
    const childSlots = getNodeSlots(node);
    if (childSlots.length > 0) {
      this.activeSlotId = childSlots[0].id;
      this.activeIndex = childSlots[0].children.length;
    } else {
      this.activeIndex = idx + 1;
    }

    this.render(true);
    this.notifyChange();
  }

  public insertNodes(nodes: FormulaNode[]): void {
    if (nodes.length === 0) return;
    this.pushHistory();
    const slot = this.getActiveSlot();
    const idx = this.clampIndex(slot, this.activeIndex);
    slot.children.splice(idx, 0, ...nodes);

    let enteredNested = false;
    for (const n of nodes) {
      const childSlots = getNodeSlots(n);
      if (childSlots.length > 0) {
        this.activeSlotId = childSlots[0].id;
        this.activeIndex = childSlots[0].children.length;
        enteredNested = true;
        break;
      }
    }
    if (!enteredNested) {
      this.activeIndex = idx + nodes.length;
    }

    this.render(true);
    this.notifyChange();
  }

  public deleteBackward(): void {
    const slot = this.getActiveSlot();
    const idx = this.clampIndex(slot, this.activeIndex);

    if (idx > 0) {
      this.pushHistory();
      slot.children.splice(idx - 1, 1);
      this.activeIndex = idx - 1;
      this.render(true);
      this.notifyChange();
      return;
    }

    // At start of a nested slot: step out to parent slot right before this parent node
    const parentInfo = findParentSlotOfSlot(this.root, slot.id);
    if (parentInfo) {
      this.activeSlotId = parentInfo.parentSlot.id;
      this.activeIndex = parentInfo.nodeIndex;
      this.render(true);
    }
  }

  public deleteForward(): void {
    const slot = this.getActiveSlot();
    const idx = this.clampIndex(slot, this.activeIndex);

    if (idx < slot.children.length) {
      this.pushHistory();
      slot.children.splice(idx, 1);
      this.render(true);
      this.notifyChange();
    }
  }

  /**
   * Jump between dashed-box slots (Tab / Shift+Tab).
   */
  public moveSlot(direction: 1 | -1): void {
    const slots = collectSlots(this.root);
    if (slots.length <= 1) return;
    const idx = slots.findIndex((s) => s.id === this.activeSlotId);
    const nextIdx = (idx + direction + slots.length) % slots.length;
    this.activeSlotId = slots[nextIdx].id;
    this.activeIndex = slots[nextIdx].children.length;
    this.render(true);
  }

  /**
   * Fine-grained cursor movement (ArrowLeft / ArrowRight & mobile <- / -> buttons):
   * steps across every character, enters/exits nested dashed-box slots, and lands
   * cleanly before or after any earlier module so you can insert anywhere.
   */
  public stepCursor(direction: 1 | -1): void {
    const slot = this.getActiveSlot();
    const idx = this.clampIndex(slot, this.activeIndex);

    if (direction === -1) {
      if (idx > 0) {
        const prevNode = slot.children[idx - 1];
        const childSlots = getNodeSlots(prevNode);
        if (childSlots.length > 0) {
          const lastChild = childSlots[childSlots.length - 1];
          this.activeSlotId = lastChild.id;
          this.activeIndex = lastChild.children.length;
        } else {
          this.activeIndex = idx - 1;
        }
        this.render(true);
        return;
      }

      // idx === 0: move to previous sibling slot of parent node, or step out before parent node
      const parentInfo = findParentSlotOfSlot(this.root, slot.id);
      if (parentInfo) {
        const parentNode = parentInfo.parentSlot.children[parentInfo.nodeIndex];
        const siblings = getNodeSlots(parentNode);
        const sibIdx = siblings.findIndex((s) => s.id === slot.id);
        if (sibIdx > 0) {
          this.activeSlotId = siblings[sibIdx - 1].id;
          this.activeIndex = siblings[sibIdx - 1].children.length;
        } else {
          this.activeSlotId = parentInfo.parentSlot.id;
          this.activeIndex = parentInfo.nodeIndex;
        }
        this.render(true);
      }
      return;
    }

    // direction === 1
    if (idx < slot.children.length) {
      const nextNode = slot.children[idx];
      const childSlots = getNodeSlots(nextNode);
      if (childSlots.length > 0) {
        this.activeSlotId = childSlots[0].id;
        this.activeIndex = 0;
      } else {
        this.activeIndex = idx + 1;
      }
      this.render(true);
      return;
    }

    // idx === slot.children.length: move to next sibling slot of parent node, or step out after parent node
    const parentInfo = findParentSlotOfSlot(this.root, slot.id);
    if (parentInfo) {
      const parentNode = parentInfo.parentSlot.children[parentInfo.nodeIndex];
      const siblings = getNodeSlots(parentNode);
      const sibIdx = siblings.findIndex((s) => s.id === slot.id);
      if (sibIdx !== -1 && sibIdx < siblings.length - 1) {
        this.activeSlotId = siblings[sibIdx + 1].id;
        this.activeIndex = 0;
      } else {
        this.activeSlotId = parentInfo.parentSlot.id;
        this.activeIndex = parentInfo.nodeIndex + 1;
      }
      this.render(true);
    }
  }

  public focusActiveSlot(): void {
    if (this.activeInputEl) {
      this.activeInputEl.focus({ preventScroll: false });
    }
  }

  private getActiveSlot(): SlotNode {
    const found = findSlotById(this.root, this.activeSlotId);
    if (found) return found;
    this.activeSlotId = this.root.id;
    return this.root;
  }

  private clampIndex(slot: SlotNode, idx: number): number {
    return Math.max(0, Math.min(idx, slot.children.length));
  }

  private pushHistory(): void {
    this.history.push(this.getLatex());
    if (this.history.length > 40) {
      this.history.shift();
    }
  }

  private notifyChange(): void {
    this.options.onChange(this.getLatex());
  }

  /**
   * Match LaTeX Suite-style shorthand triggers immediately before activeIndex.
   * Works with built-in shortcuts (default ON) and optional LaTeX Suite user snippets.
   */
  private tryExpandShortcut(slot: SlotNode): boolean {
    if (!this.options.enableBuiltinShortcuts && !this.options.enableLatexSuiteSnippets) {
      return false;
    }
    const idx = this.clampIndex(slot, this.activeIndex);
    if (idx === 0) return false;

    // Collect plain single-character TextNodes immediately before activeIndex
    const trailingChars: string[] = [];
    for (let i = idx - 1; i >= 0 && trailingChars.length < 12; i--) {
      const node = slot.children[i];
      if (node.type === "text" && node.latex.length === 1) {
        trailingChars.unshift(node.latex);
      } else {
        break;
      }
    }
    if (trailingChars.length === 0) return false;

    const tail = trailingChars.join("");

    // 1. Built-in standalone shortcuts (longest match wins)
    if (this.options.enableBuiltinShortcuts) {
      const builtin = BUILTIN_SHORTCUTS
        .filter((s) => tail.endsWith(s.trigger))
        .sort((a, b) => b.trigger.length - a.trigger.length)[0];

      if (builtin) {
        const triggerStart = idx - builtin.trigger.length;
        slot.children.splice(triggerStart, builtin.trigger.length);

        let prevNode: FormulaNode | undefined;
        let insertAt = triggerStart;
        if (builtin.wrapsPrevious && triggerStart > 0) {
          prevNode = slot.children.splice(triggerStart - 1, 1)[0];
          insertAt = triggerStart - 1;
        }

        let newNode = builtin.create(prevNode);
        if (this.options.inequalityStyle === "slanted") {
          if (builtin.trigger === "<=") {
            newNode = createTextNode("\\leqslant", "⩽");
          } else if (builtin.trigger === ">=") {
            newNode = createTextNode("\\geqslant", "⩾");
          }
        }
        slot.children.splice(insertAt, 0, newNode);

        if (builtin.wrapsPrevious && prevNode && newNode.type === "power") {
          // For sr (x^2) / cb (x^3), exponent is already filled — keep cursor right after x^2
          this.activeIndex = insertAt + 1;
        } else {
          const childSlots = getNodeSlots(newNode);
          if (childSlots.length > 0) {
            // If wrapsPrevious filled the base slot, jump directly to the next empty slot
            const targetSlot =
              builtin.wrapsPrevious && prevNode && childSlots.length > 1
                ? childSlots[1]
                : childSlots[0];
            this.activeSlotId = targetSlot.id;
            this.activeIndex = targetSlot.children.length;
          } else {
            this.activeIndex = insertAt + 1;
          }
        }
        return true;
      }
    }

    // 2. Optional user LaTeX Suite snippets
    if (this.options.enableLatexSuiteSnippets && this.snippets.length > 0) {
      const matched = this.snippets
        .filter((s) => tail.endsWith(s.trigger))
        .sort((a, b) => b.trigger.length - a.trigger.length)[0];

      if (matched) {
        const triggerStart = idx - matched.trigger.length;
        slot.children.splice(triggerStart, matched.trigger.length);
        const newNodes = this.options.latexSuiteAdapter.snippetToNodes(matched);
        slot.children.splice(triggerStart, 0, ...newNodes);

        let entered = false;
        for (const n of newNodes) {
          const childSlots = getNodeSlots(n);
          if (childSlots.length > 0) {
            this.activeSlotId = childSlots[0].id;
            this.activeIndex = childSlots[0].children.length;
            entered = true;
            break;
          }
        }
        if (!entered) {
          this.activeIndex = triggerStart + newNodes.length;
        }
        return true;
      }
    }

    return false;
  }

  private handleTextInput(text: string): void {
    if (!text) return;
    this.pushHistory();

    // Normalize common full-width symbols from Chinese/mobile IMEs for shortcut keys
    const normalized = text
      .replace(/＠/g, "@")
      .replace(/＿/g, "_")
      .replace(/＾/g, "^");

    for (const ch of normalized) {
      const slot = this.getActiveSlot();
      const idx = this.clampIndex(slot, this.activeIndex);

      if (ch === "^" && this.options.enableBuiltinShortcuts) {
        const prev = idx > 0 ? slot.children.splice(idx - 1, 1)[0] : undefined;
        const insertAt = prev ? idx - 1 : idx;
        const powNode: FormulaNode = {
          type: "power",
          id: nextId("pow"),
          base: createSlot("x", prev ? [prev] : []),
          exponent: createSlot("y"),
        };
        slot.children.splice(insertAt, 0, powNode);
        this.activeSlotId = prev ? powNode.exponent.id : powNode.base.id;
        this.activeIndex = 0;
        continue;
      }

      if (ch === "_" && this.options.enableBuiltinShortcuts) {
        const prev = idx > 0 ? slot.children[idx - 1] : undefined;

        // Support "@_" -> subsuper (x_i^n) cleanly in both 1-char and multi-char IME input
        if (prev && prev.type === "text" && prev.latex === "@") {
          slot.children.splice(idx - 1, 1); // remove "@"
          const baseNode = idx - 1 > 0 ? slot.children.splice(idx - 2, 1)[0] : undefined;
          const insertAt = baseNode ? idx - 2 : idx - 1;
          const ssNode: FormulaNode = {
            type: "subsuper",
            id: nextId("ss"),
            base: createSlot("x", baseNode ? [baseNode] : []),
            subscript: createSlot("i"),
            superscript: createSlot("n"),
          };
          slot.children.splice(insertAt, 0, ssNode);
          this.activeSlotId = baseNode ? ssNode.subscript.id : ssNode.base.id;
          this.activeIndex = 0;
          continue;
        }

        const base = idx > 0 ? slot.children.splice(idx - 1, 1)[0] : undefined;
        const insertAt = base ? idx - 1 : idx;
        const subNode: FormulaNode = {
          type: "subscript",
          id: nextId("sub"),
          base: createSlot("x", base ? [base] : []),
          subscript: createSlot("i"),
        };
        slot.children.splice(insertAt, 0, subNode);
        this.activeSlotId = base ? subNode.subscript.id : subNode.base.id;
        this.activeIndex = 0;
        continue;
      }

      slot.children.splice(idx, 0, createTextNode(ch, ch));
      this.activeIndex = idx + 1;
      if (ch !== " ") {
        this.tryExpandShortcut(slot);
      }
    }

    this.render(true);
    this.notifyChange();
  }

  private render(shouldFocus: boolean): void {
    this.container.empty();
    this.activeInputEl = null;

    const canvas = this.container.createDiv({ cls: "lvi-canvas" });
    canvas.addEventListener("pointerdown", (e) => {
      if (e.target === canvas) {
        this.activeSlotId = this.root.id;
        this.activeIndex = this.root.children.length;
        this.render(true);
      }
    });

    canvas.appendChild(this.renderSlot(this.root, true));

    const inputToFocus = this.activeInputEl as HTMLInputElement | null;
    if (shouldFocus && inputToFocus) {
      // Delay slightly to ensure DOM attachment on mobile WebView
      window.requestAnimationFrame(() => {
        inputToFocus.focus({ preventScroll: false });
      });
    }
  }

  private createActiveInput(slot: SlotNode, isRoot: boolean, isEmpty: boolean): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "lvi-slot-input";
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.spellcheck = false;
    input.setAttribute("inputmode", "text");
    input.setAttribute("aria-label", "公式槽位输入框");
    if (isEmpty && slot.placeholder) {
      input.placeholder = isRoot ? slot.placeholder : slot.placeholder;
    }

    input.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
    });
    input.addEventListener("compositionstart", () => {
      this.isComposing = true;
    });
    input.addEventListener("compositionend", () => {
      this.isComposing = false;
      const val = input.value;
      input.value = "";
      this.handleTextInput(val);
    });
    input.addEventListener("input", () => {
      if (this.isComposing) return;
      const val = input.value;
      if (!val) return;
      input.value = "";
      this.handleTextInput(val);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && input.value === "") {
        e.preventDefault();
        this.deleteBackward();
      } else if (e.key === "Delete" && input.value === "") {
        e.preventDefault();
        this.deleteForward();
      } else if (e.key === "Tab") {
        e.preventDefault();
        this.moveSlot(e.shiftKey ? -1 : 1);
      } else if (e.key === "ArrowRight" && input.value === "") {
        e.preventDefault();
        this.stepCursor(1);
      } else if (e.key === "ArrowLeft" && input.value === "") {
        e.preventDefault();
        this.stepCursor(-1);
      } else if (e.key === "Home" && input.value === "") {
        e.preventDefault();
        this.activeIndex = 0;
        this.render(true);
      } else if (e.key === "End" && input.value === "") {
        e.preventDefault();
        this.activeIndex = this.getActiveSlot().children.length;
        this.render(true);
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.options.onSubmit();
      }
    });

    this.activeInputEl = input;
    return input;
  }

  private renderSlot(slot: SlotNode, isRoot = false): HTMLElement {
    const isActive = slot.id === this.activeSlotId;
    const isEmpty = slot.children.length === 0;
    const caretIdx = isActive ? this.clampIndex(slot, this.activeIndex) : -1;

    const el = document.createElement("span");
    el.className = [
      "lvi-slot",
      isRoot ? "lvi-slot-root" : "lvi-slot-box",
      isActive ? "is-active" : "",
      isEmpty ? "is-empty" : "has-content",
    ]
      .filter(Boolean)
      .join(" ");
    el.dataset.slotId = slot.id;

    const childElements: HTMLElement[] = [];

    // Click / tap on the slot container itself places the cursor at the closest gap
    el.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      let targetIndex = slot.children.length;
      for (let i = 0; i < childElements.length; i++) {
        const rect = childElements[i].getBoundingClientRect();
        if (e.clientX < rect.left + rect.width / 2) {
          targetIndex = i;
          break;
        }
      }
      if (this.activeSlotId !== slot.id || this.activeIndex !== targetIndex) {
        this.activeSlotId = slot.id;
        this.activeIndex = targetIndex;
        this.render(true);
      } else {
        this.focusActiveSlot();
      }
    });

    if (isEmpty && !isActive && slot.placeholder) {
      const ph = document.createElement("span");
      ph.className = "lvi-slot-placeholder";
      ph.textContent = slot.placeholder;
      el.appendChild(ph);
    }

    for (let i = 0; i <= slot.children.length; i++) {
      if (isActive && i === caretIdx) {
        const input = this.createActiveInput(slot, isRoot, isEmpty);
        if (!isEmpty) {
          const caretWrap = document.createElement("span");
          caretWrap.className = "lvi-caret-anchor";
          caretWrap.appendChild(input);
          el.appendChild(caretWrap);
        } else {
          el.appendChild(input);
        }
      }

      if (i < slot.children.length) {
        const childEl = this.renderNode(slot.children[i]);
        const nodeIdx = i;
        // Clicking/tapping on any character or outer chrome of a module places cursor before/after it
        childEl.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          const rect = childEl.getBoundingClientRect();
          const placeAfter = e.clientX >= rect.left + rect.width / 2;
          const targetIdx = placeAfter ? nodeIdx + 1 : nodeIdx;
          if (this.activeSlotId !== slot.id || this.activeIndex !== targetIdx) {
            this.activeSlotId = slot.id;
            this.activeIndex = targetIdx;
            this.render(true);
          } else {
            this.focusActiveSlot();
          }
        });
        childElements.push(childEl);
        el.appendChild(childEl);
      }
    }

    return el;
  }

  private renderNode(node: FormulaNode): HTMLElement {
    switch (node.type) {
      case "text": {
        const span = document.createElement("span");
        span.className = "lvi-token";
        span.textContent = node.display;
        return span;
      }

      case "fraction": {
        const wrap = document.createElement("span");
        wrap.className =
          node.style === "binom" ? "lvi-node lvi-binom" : "lvi-node lvi-fraction";
        if (node.style === "binom") {
          const left = document.createElement("span");
          left.className = "lvi-bracket-glyph";
          left.textContent = "(";
          wrap.appendChild(left);
        }
        const stack = document.createElement("span");
        stack.className = "lvi-frac-stack";
        const num = document.createElement("span");
        num.className = "lvi-frac-num";
        num.appendChild(this.renderSlot(node.numerator));
        stack.appendChild(num);

        if (node.style !== "binom") {
          const bar = document.createElement("span");
          bar.className = "lvi-frac-bar";
          stack.appendChild(bar);
        }

        const den = document.createElement("span");
        den.className = "lvi-frac-den";
        den.appendChild(this.renderSlot(node.denominator));
        stack.appendChild(den);
        wrap.appendChild(stack);

        if (node.style === "binom") {
          const right = document.createElement("span");
          right.className = "lvi-bracket-glyph";
          right.textContent = ")";
          wrap.appendChild(right);
        }
        return wrap;
      }

      case "power": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-script-group";
        wrap.appendChild(this.renderSlot(node.base));
        const sup = document.createElement("span");
        sup.className = "lvi-sup";
        sup.appendChild(this.renderSlot(node.exponent));
        wrap.appendChild(sup);
        return wrap;
      }

      case "subscript": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-script-group";
        wrap.appendChild(this.renderSlot(node.base));
        const sub = document.createElement("span");
        sub.className = "lvi-sub";
        sub.appendChild(this.renderSlot(node.subscript));
        wrap.appendChild(sub);
        return wrap;
      }

      case "subsuper": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-script-group";
        wrap.appendChild(this.renderSlot(node.base));
        const col = document.createElement("span");
        col.className = "lvi-subsuper-col";
        const sup = document.createElement("span");
        sup.className = "lvi-sup";
        sup.appendChild(this.renderSlot(node.superscript));
        const sub = document.createElement("span");
        sub.className = "lvi-sub";
        sub.appendChild(this.renderSlot(node.subscript));
        col.appendChild(sup);
        col.appendChild(sub);
        wrap.appendChild(col);
        return wrap;
      }

      case "root": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-root";
        if (node.index) {
          const idx = document.createElement("span");
          idx.className = "lvi-root-index";
          idx.appendChild(this.renderSlot(node.index));
          wrap.appendChild(idx);
        }
        const radical = document.createElement("span");
        radical.className = "lvi-root-sign";
        radical.textContent = "√";
        wrap.appendChild(radical);

        const body = document.createElement("span");
        body.className = "lvi-root-body";
        body.appendChild(this.renderSlot(node.radicand));
        wrap.appendChild(body);
        return wrap;
      }

      case "integral": {
        const glyphMap: Record<IntegralKind, string> = {
          int: "∫",
          oint: "∮",
          iint: "∬",
          iiint: "∭",
          oiint: "∯",
        };
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-integral";

        const opCol = document.createElement("span");
        opCol.className = "lvi-bigop-col";

        if (node.hasLimits && node.upper) {
          const up = document.createElement("span");
          up.className = "lvi-limit-slot";
          up.appendChild(this.renderSlot(node.upper));
          opCol.appendChild(up);
        }

        const sym = document.createElement("span");
        sym.className = "lvi-integral-glyph";
        sym.textContent = glyphMap[node.kind];
        opCol.appendChild(sym);

        if (node.hasLimits && node.lower) {
          const low = document.createElement("span");
          low.className = "lvi-limit-slot";
          low.appendChild(this.renderSlot(node.lower));
          opCol.appendChild(low);
        }

        wrap.appendChild(opCol);
        wrap.appendChild(this.renderSlot(node.integrand));

        if (node.differential) {
          const diffWrap = document.createElement("span");
          diffWrap.className = "lvi-differential";
          const dChar = document.createElement("span");
          dChar.className = "lvi-token lvi-diff-d";
          dChar.textContent = "d";
          diffWrap.appendChild(dChar);
          diffWrap.appendChild(this.renderSlot(node.differential));
          wrap.appendChild(diffWrap);
        }

        return wrap;
      }

      case "bigop": {
        const glyphMap = {
          sum: "∑",
          prod: "∏",
          bigcup: "⋃",
          bigcap: "⋂",
        };
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-bigop";

        const col = document.createElement("span");
        col.className = "lvi-bigop-col";

        const up = document.createElement("span");
        up.className = "lvi-limit-slot";
        up.appendChild(this.renderSlot(node.upper));
        col.appendChild(up);

        const sym = document.createElement("span");
        sym.className = "lvi-bigop-glyph";
        sym.textContent = glyphMap[node.kind];
        col.appendChild(sym);

        const low = document.createElement("span");
        low.className = "lvi-limit-slot";
        low.appendChild(this.renderSlot(node.lower));
        col.appendChild(low);

        wrap.appendChild(col);
        wrap.appendChild(this.renderSlot(node.body));
        return wrap;
      }

      case "limit": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-limit";

        const col = document.createElement("span");
        col.className = "lvi-bigop-col";

        const limLabel = document.createElement("span");
        limLabel.className = "lvi-lim-label";
        limLabel.textContent = "lim";
        col.appendChild(limLabel);

        const subRow = document.createElement("span");
        subRow.className = "lvi-lim-sub";
        subRow.appendChild(this.renderSlot(node.variable));
        const arrow = document.createElement("span");
        arrow.className = "lvi-token";
        arrow.textContent = "→";
        subRow.appendChild(arrow);
        subRow.appendChild(this.renderSlot(node.target));
        col.appendChild(subRow);

        wrap.appendChild(col);
        wrap.appendChild(this.renderSlot(node.body));
        return wrap;
      }

      case "derivative": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-deriv";

        const stack = document.createElement("span");
        stack.className = "lvi-frac-stack";

        const top = document.createElement("span");
        top.className = "lvi-frac-num lvi-deriv-den";
        const dTop = document.createElement("span");
        dTop.className = node.partial ? "" : "lvi-deriv-upright";
        dTop.textContent = node.partial ? "∂" : "d";
        top.appendChild(dTop);
        top.appendChild(this.renderSlot(node.expression));
        stack.appendChild(top);

        const bar = document.createElement("span");
        bar.className = "lvi-frac-bar";
        stack.appendChild(bar);

        const bot = document.createElement("span");
        bot.className = "lvi-frac-den lvi-deriv-den";
        const dSym = document.createElement("span");
        dSym.className = node.partial ? "" : "lvi-deriv-upright";
        dSym.textContent = node.partial ? "∂" : "d";
        bot.appendChild(dSym);
        bot.appendChild(this.renderSlot(node.variable));
        stack.appendChild(bot);

        wrap.appendChild(stack);
        return wrap;
      }

      case "bracket": {
        const pairs = {
          paren: ["(", ")"],
          bracket: ["[", "]"],
          brace: ["{", "}"],
          abs: ["|", "|"],
          norm: ["‖", "‖"],
          angle: ["⟨", "⟩"],
        };
        const [l, r] = pairs[node.kind];
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-bracket";

        const left = document.createElement("span");
        left.className = "lvi-bracket-glyph";
        left.textContent = l;
        wrap.appendChild(left);

        wrap.appendChild(this.renderSlot(node.content));

        const right = document.createElement("span");
        right.className = "lvi-bracket-glyph";
        right.textContent = r;
        wrap.appendChild(right);
        return wrap;
      }

      case "accent": {
        const wrap = document.createElement("span");
        wrap.className = `lvi-node lvi-accent lvi-accent-${node.kind}`;
        const markMap: Record<string, string> = {
          vec: "→",
          hat: "^",
          bar: "—",
          tilde: "~",
          dot: "·",
          ddot: "··",
          overline: "———",
          underline: "",
        };
        if (node.kind !== "underline") {
          const mark = document.createElement("span");
          mark.className = "lvi-accent-mark";
          mark.textContent = markMap[node.kind] ?? "";
          wrap.appendChild(mark);
        }
        wrap.appendChild(this.renderSlot(node.content));
        return wrap;
      }

      case "matrix": {
        return this.renderMatrixNode(node);
      }

      case "function": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-function";

        const fnName = document.createElement("span");
        fnName.className = "lvi-fn-name";
        fnName.textContent = node.name;
        wrap.appendChild(fnName);

        if (node.subscript) {
          const sub = document.createElement("span");
          sub.className = "lvi-sub";
          sub.appendChild(this.renderSlot(node.subscript));
          wrap.appendChild(sub);
        }

        const lp = document.createElement("span");
        lp.className = "lvi-bracket-glyph";
        lp.textContent = "(";
        wrap.appendChild(lp);

        wrap.appendChild(this.renderSlot(node.argument));

        const rp = document.createElement("span");
        rp.className = "lvi-bracket-glyph";
        rp.textContent = ")";
        wrap.appendChild(rp);
        return wrap;
      }

      case "textStyle": {
        const wrap = document.createElement("span");
        wrap.className = `lvi-node lvi-textstyle lvi-textstyle-${node.kind}`;
        wrap.appendChild(this.renderSlot(node.content));
        return wrap;
      }

      case "braket": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-braket";

        const addGlyph = (ch: string) => {
          const g = document.createElement("span");
          g.className = "lvi-bracket-glyph";
          g.textContent = ch;
          wrap.appendChild(g);
        };

        if (node.kind === "ket") {
          addGlyph("|");
          wrap.appendChild(this.renderSlot(node.left));
          addGlyph("⟩");
        } else if (node.kind === "bra") {
          addGlyph("⟨");
          wrap.appendChild(this.renderSlot(node.left));
          addGlyph("|");
        } else if (node.kind === "braket") {
          addGlyph("⟨");
          wrap.appendChild(this.renderSlot(node.left));
          addGlyph("|");
          if (node.right) wrap.appendChild(this.renderSlot(node.right));
          addGlyph("⟩");
        } else {
          addGlyph("⟨");
          wrap.appendChild(this.renderSlot(node.left));
          addGlyph("|");
          if (node.middle) wrap.appendChild(this.renderSlot(node.middle));
          addGlyph("|");
          if (node.right) wrap.appendChild(this.renderSlot(node.right));
          addGlyph("⟩");
        }
        return wrap;
      }

      case "chem": {
        const wrap = document.createElement("span");
        wrap.className = `lvi-node lvi-chem lvi-chem-${node.variant}`;

        const tag = document.createElement("span");
        tag.className = "lvi-chem-tag";
        tag.textContent = "ce";
        wrap.appendChild(tag);

        if (node.variant === "expr") {
          wrap.appendChild(this.renderSlot(node.primary));
          return wrap;
        }

        if (node.variant === "ion") {
          wrap.appendChild(this.renderSlot(node.primary));
          if (node.secondary) {
            const sup = document.createElement("span");
            sup.className = "lvi-sup";
            sup.appendChild(this.renderSlot(node.secondary));
            wrap.appendChild(sup);
          }
          return wrap;
        }

        if (node.variant === "isotope") {
          const leftScripts = document.createElement("span");
          leftScripts.className = "lvi-isotope-scripts";
          if (node.above) {
            const sup = document.createElement("span");
            sup.className = "lvi-sup";
            sup.appendChild(this.renderSlot(node.above));
            leftScripts.appendChild(sup);
          }
          if (node.below) {
            const sub = document.createElement("span");
            sub.className = "lvi-sub";
            sub.appendChild(this.renderSlot(node.below));
            leftScripts.appendChild(sub);
          }
          wrap.appendChild(leftScripts);
          wrap.appendChild(this.renderSlot(node.primary));
          return wrap;
        }

        // reaction or reversible
        wrap.appendChild(this.renderSlot(node.primary));

        const arrowCol = document.createElement("span");
        arrowCol.className = "lvi-chem-arrow-col";
        if (node.above) {
          const up = document.createElement("span");
          up.className = "lvi-chem-cond";
          up.appendChild(this.renderSlot(node.above));
          arrowCol.appendChild(up);
        }
        const arrowGlyph = document.createElement("span");
        arrowGlyph.className = "lvi-chem-arrow-glyph";
        arrowGlyph.textContent = node.variant === "reversible" ? "⇌" : "⟶";
        arrowCol.appendChild(arrowGlyph);
        if (node.below) {
          const down = document.createElement("span");
          down.className = "lvi-chem-cond";
          down.appendChild(this.renderSlot(node.below));
          arrowCol.appendChild(down);
        }
        wrap.appendChild(arrowCol);

        if (node.secondary) {
          wrap.appendChild(this.renderSlot(node.secondary));
        }
        return wrap;
      }

      case "cancel": {
        const wrap = document.createElement("span");
        wrap.className = "lvi-node lvi-cancel";

        const body = document.createElement("span");
        body.className = "lvi-cancel-body";
        body.appendChild(this.renderSlot(node.content));
        wrap.appendChild(body);

        if (node.target) {
          const toWrap = document.createElement("span");
          toWrap.className = "lvi-cancel-to";
          const arrow = document.createElement("span");
          arrow.className = "lvi-cancel-arrow";
          arrow.textContent = "↗";
          toWrap.appendChild(arrow);
          toWrap.appendChild(this.renderSlot(node.target));
          wrap.appendChild(toWrap);
        }
        return wrap;
      }
    }
  }

  private renderMatrixNode(node: MatrixNode): HTMLElement {
    const wrap = document.createElement("span");
    wrap.className = `lvi-node lvi-matrix lvi-matrix-${node.env}`;

    const leftMap = {
      pmatrix: "(",
      bmatrix: "[",
      vmatrix: "|",
      Bmatrix: "{",
      cases: "{",
    };
    const rightMap = {
      pmatrix: ")",
      bmatrix: "]",
      vmatrix: "|",
      Bmatrix: "}",
      cases: "",
    };

    const left = document.createElement("span");
    left.className = "lvi-matrix-delim";
    left.textContent = leftMap[node.env];
    wrap.appendChild(left);

    const gridWrap = document.createElement("span");
    gridWrap.className = "lvi-matrix-body";

    const grid = document.createElement("span");
    grid.className = "lvi-matrix-grid";
    grid.style.gridTemplateColumns = `repeat(${node.rows[0]?.length ?? 1}, auto)`;

    for (const row of node.rows) {
      for (const cell of row) {
        const cellEl = document.createElement("span");
        cellEl.className = "lvi-matrix-cell";
        cellEl.appendChild(this.renderSlot(cell));
        grid.appendChild(cellEl);
      }
    }
    gridWrap.appendChild(grid);

    // Inline mini controls to add row / col on desktop & mobile
    const controls = document.createElement("span");
    controls.className = "lvi-matrix-controls";
    const addRowBtn = document.createElement("button");
    addRowBtn.type = "button";
    addRowBtn.className = "lvi-mini-btn";
    addRowBtn.textContent = "+行";
    addRowBtn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.pushHistory();
      const cols = node.rows[0]?.length ?? 2;
      const newRow = Array.from({ length: cols }, () => createSlot("·"));
      node.rows.push(newRow);
      this.activeSlotId = newRow[0].id;
      this.render(true);
      this.notifyChange();
    });
    controls.appendChild(addRowBtn);

    if (node.env !== "cases") {
      const addColBtn = document.createElement("button");
      addColBtn.type = "button";
      addColBtn.className = "lvi-mini-btn";
      addColBtn.textContent = "+列";
      addColBtn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.pushHistory();
        for (const r of node.rows) {
          r.push(createSlot("·"));
        }
        this.activeSlotId = node.rows[0][node.rows[0].length - 1].id;
        this.render(true);
        this.notifyChange();
      });
      controls.appendChild(addColBtn);
    }

    gridWrap.appendChild(controls);
    wrap.appendChild(gridWrap);

    if (rightMap[node.env]) {
      const right = document.createElement("span");
      right.className = "lvi-matrix-delim";
      right.textContent = rightMap[node.env];
      wrap.appendChild(right);
    }

    return wrap;
  }
}
