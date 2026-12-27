import {
  App,
  finishRenderMath,
  loadMathJax,
  Modal,
  Notice,
  renderMath,
} from "obsidian";
import { PALETTE_CATEGORIES } from "../ast/templates";
import {
  LatexSuiteAdapter,
  LatexSuiteStatus,
} from "../integration/latexSuiteAdapter";
import { VisualFormulaEditor } from "./visualFormulaEditor";

export type OutputWrapMode = "inline" | "block" | "raw";

export interface LatexInputModalOptions {
  initialLatex?: string;
  initialMode: OutputWrapMode;
  enableLatexSuiteIntegration: boolean;
  latexSuiteAdapter: LatexSuiteAdapter;
  onSubmit: (latex: string, mode: OutputWrapMode) => void;
}

export class LatexInputModal extends Modal {
  private visualEditor!: VisualFormulaEditor;
  private previewContainer!: HTMLElement;
  private rawInputEl!: HTMLInputElement;
  private currentLatex = "";
  private currentMode: OutputWrapMode;
  private activeTabId = PALETTE_CATEGORIES[0].id;
  private paletteGridEl!: HTMLElement;
  private tabButtons = new Map<string, HTMLButtonElement>();
  private mathJaxReady = false;
  private suiteStatus: LatexSuiteStatus;

  constructor(app: App, private readonly options: LatexInputModalOptions) {
    super(app);
    this.currentMode = options.initialMode;
    this.currentLatex = options.initialLatex ?? "";
    this.suiteStatus = options.latexSuiteAdapter.getStatus();
  }

  async onOpen(): Promise<void> {
    const { contentEl, modalEl } = this;
    modalEl.addClass("lvi-modal");
    contentEl.empty();
    contentEl.addClass("lvi-modal-content");

    // Preload Obsidian's built-in MathJax for live rendering
    try {
      await loadMathJax();
      this.mathJaxReady = true;
    } catch {
      this.mathJaxReady = false;
    }

    // 1. Header bar
    const header = contentEl.createDiv({ cls: "lvi-header" });
    const titleGroup = header.createDiv({ cls: "lvi-title-group" });
    titleGroup.createEl("h3", { text: "LaTeX 可视化公式输入器", cls: "lvi-title" });

    if (this.options.enableLatexSuiteIntegration) {
      const badge = titleGroup.createSpan({
        cls: this.suiteStatus.enabled
          ? "lvi-badge lvi-badge-connected"
          : "lvi-badge lvi-badge-standalone",
        text: this.suiteStatus.enabled
          ? `LaTeX Suite 已适配 (${this.suiteStatus.snippetCount} 片段)`
          : "LaTeX Suite 兼容模式",
      });
      badge.title = this.suiteStatus.enabled
        ? `已检测到 obsidian-latex-suite v${this.suiteStatus.version ?? ""}`
        : "未启用 obsidian-latex-suite，已启用内置快捷词";
    }

    // Output mode switcher
    const modeSwitch = header.createDiv({ cls: "lvi-mode-switch" });
    const modes: Array<{ id: OutputWrapMode; label: string }> = [
      { id: "inline", label: "$ 行内 $" },
      { id: "block", label: "$$ 行间 $$" },
      { id: "raw", label: "纯 LaTeX" },
    ];
    const modeBtns: Record<OutputWrapMode, HTMLButtonElement> = {} as any;
    for (const m of modes) {
      const btn = modeSwitch.createEl("button", {
        text: m.label,
        cls: `lvi-mode-btn ${this.currentMode === m.id ? "is-active" : ""}`,
      });
      btn.type = "button";
      btn.addEventListener("click", () => {
        this.currentMode = m.id;
        for (const k of Object.keys(modeBtns) as OutputWrapMode[]) {
          modeBtns[k].toggleClass("is-active", k === m.id);
        }
        this.renderPreview();
      });
      modeBtns[m.id] = btn;
    }

    // 2. Visual dashed-box formula canvas + quick slot navigation bar
    const editorSection = contentEl.createDiv({ cls: "lvi-editor-section" });
    const editorToolbar = editorSection.createDiv({ cls: "lvi-editor-toolbar" });
    editorToolbar.createSpan({
      cls: "lvi-hint",
      text: "点击或轻触虚线方框即可输入，支持嵌套与 Tab 切换",
    });

    const navGroup = editorToolbar.createDiv({ cls: "lvi-nav-group" });
    this.createActionButton(navGroup, "◀ 上一框", () => this.visualEditor.moveSlot(-1));
    this.createActionButton(navGroup, "▶ 下一框", () => this.visualEditor.moveSlot(1));
    this.createActionButton(navGroup, "⌫ 删除", () => this.visualEditor.deleteBackward());
    this.createActionButton(navGroup, "↩ 撤销", () => this.visualEditor.undo());
    this.createActionButton(navGroup, "清空", () => this.visualEditor.clear());

    const canvasHost = editorSection.createDiv({ cls: "lvi-canvas-host" });

    // 3. Live MathJax Preview + Standard LaTeX code bar
    const previewSection = contentEl.createDiv({ cls: "lvi-preview-section" });
    this.previewContainer = previewSection.createDiv({ cls: "lvi-preview-box" });

    const codeRow = previewSection.createDiv({ cls: "lvi-code-row" });
    codeRow.createSpan({ cls: "lvi-code-label", text: "LaTeX" });
    this.rawInputEl = codeRow.createEl("input", {
      type: "text",
      cls: "lvi-code-input",
      placeholder: "生成的规范 LaTeX 代码将显示在此处...",
    });
    this.rawInputEl.value = this.currentLatex;

    this.createActionButton(codeRow, "同步画布", () => {
      this.visualEditor.setLatex(this.rawInputEl.value);
    });
    this.createActionButton(codeRow, "复制", async () => {
      const formatted = this.formatFinalOutput();
      try {
        await navigator.clipboard.writeText(formatted);
        new Notice("已复制规范 LaTeX 公式");
      } catch {
        new Notice("复制失败，请手动选择复制");
      }
    });

    // Initialize visual editor now that preview & rawInputEl exist
    this.visualEditor = new VisualFormulaEditor(canvasHost, {
      initialLatex: this.options.initialLatex,
      enableLatexSuiteSnippets: this.options.enableLatexSuiteIntegration,
      latexSuiteAdapter: this.options.latexSuiteAdapter,
      onChange: (latex) => {
        this.currentLatex = latex;
        if (document.activeElement !== this.rawInputEl) {
          this.rawInputEl.value = latex;
        }
        this.renderPreview();
      },
      onSubmit: () => this.handleSubmit(),
    });

    // 4. Categorized Visual Symbol & Function Palette
    const paletteSection = contentEl.createDiv({ cls: "lvi-palette-section" });
    const tabsBar = paletteSection.createDiv({ cls: "lvi-tabs" });

    for (const cat of PALETTE_CATEGORIES) {
      const tabBtn = tabsBar.createEl("button", {
        text: cat.name,
        cls: `lvi-tab-btn ${this.activeTabId === cat.id ? "is-active" : ""}`,
      });
      tabBtn.type = "button";
      tabBtn.addEventListener("click", () => this.selectTab(cat.id));
      this.tabButtons.set(cat.id, tabBtn);
    }

    // Only show LaTeX Suite tab when adaptation is enabled in Settings
    if (this.options.enableLatexSuiteIntegration) {
      const suiteTabBtn = tabsBar.createEl("button", {
        text: "LaTeX Suite",
        cls: "lvi-tab-btn",
      });
      suiteTabBtn.type = "button";
      suiteTabBtn.addEventListener("click", () => this.selectTab("latex-suite"));
      this.tabButtons.set("latex-suite", suiteTabBtn);
    }

    this.paletteGridEl = paletteSection.createDiv({ cls: "lvi-palette-grid" });
    this.renderPaletteTab(this.activeTabId);

    // 5. Footer actions
    const footer = contentEl.createDiv({ cls: "lvi-footer" });
    const cancelBtn = footer.createEl("button", {
      text: "取消",
      cls: "lvi-btn",
    });
    cancelBtn.type = "button";
    cancelBtn.addEventListener("click", () => this.close());

    const insertBtn = footer.createEl("button", {
      text: "插入规范 LaTeX (Ctrl+Enter)",
      cls: "lvi-btn mod-cta",
    });
    insertBtn.type = "button";
    insertBtn.addEventListener("click", () => this.handleSubmit());

    this.renderPreview();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private createActionButton(
    parent: HTMLElement,
    text: string,
    onClick: () => void
  ): HTMLButtonElement {
    const btn = parent.createEl("button", { text, cls: "lvi-action-btn" });
    btn.type = "button";
    // Prevent losing focus from the active dashed box unnecessarily
    btn.addEventListener("pointerdown", (e) => e.preventDefault());
    btn.addEventListener("click", onClick);
    return btn;
  }

  private selectTab(tabId: string): void {
    this.activeTabId = tabId;
    for (const [id, btn] of this.tabButtons.entries()) {
      btn.toggleClass("is-active", id === tabId);
    }
    this.renderPaletteTab(tabId);
  }

  private renderPaletteTab(tabId: string): void {
    this.paletteGridEl.empty();

    if (tabId === "latex-suite") {
      const snippets = this.options.latexSuiteAdapter.getSnippets(true);
      for (const snip of snippets) {
        const btn = this.paletteGridEl.createEl("button", {
          cls: "lvi-palette-btn lvi-suite-btn",
        });
        btn.type = "button";
        btn.title = `${snip.trigger} → ${snip.replacement}`;
        btn.createSpan({ cls: "lvi-palette-preview", text: snip.trigger });
        btn.createSpan({
          cls: "lvi-palette-label",
          text: snip.description ?? snip.replacement,
        });
        btn.addEventListener("pointerdown", (e) => e.preventDefault());
        btn.addEventListener("click", () => {
          const nodes = this.options.latexSuiteAdapter.snippetToNodes(snip);
          this.visualEditor.insertNodes(nodes);
        });
      }
      return;
    }

    const category = PALETTE_CATEGORIES.find((c) => c.id === tabId);
    if (!category) return;

    for (const item of category.items) {
      const btn = this.paletteGridEl.createEl("button", {
        cls: "lvi-palette-btn",
      });
      btn.type = "button";
      btn.title = item.tooltip;
      btn.createSpan({ cls: "lvi-palette-preview", text: item.preview });
      btn.createSpan({ cls: "lvi-palette-label", text: item.label });
      btn.addEventListener("pointerdown", (e) => e.preventDefault());
      btn.addEventListener("click", () => {
        this.visualEditor.insertNode(item.create());
      });
    }
  }

  private renderPreview(): void {
    this.previewContainer.empty();
    const latex = this.currentLatex.trim();
    if (!latex) {
      this.previewContainer.createSpan({
        cls: "lvi-preview-empty",
        text: "实时公式预览区",
      });
      return;
    }

    if (this.mathJaxReady) {
      try {
        const displayMode = this.currentMode === "block";
        const rendered = renderMath(latex, displayMode);
        this.previewContainer.appendChild(rendered);
        finishRenderMath();
        return;
      } catch {
        // Fallback to raw code if MathJax fails to render partial expression
      }
    }

    this.previewContainer.createEl("code", { text: latex });
  }

  private formatFinalOutput(): string {
    const raw = (this.rawInputEl?.value ?? this.currentLatex).trim();
    if (!raw) return "";
    if (this.currentMode === "inline") {
      return `$${raw}$`;
    }
    if (this.currentMode === "block") {
      return `$$\n${raw}\n$$`;
    }
    return raw;
  }

  private handleSubmit(): void {
    const latex = (this.rawInputEl?.value ?? this.currentLatex).trim();
    if (!latex) {
      this.close();
      return;
    }
    this.options.onSubmit(latex, this.currentMode);
    this.close();
  }
}
