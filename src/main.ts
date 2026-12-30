import { Editor, MarkdownView, Notice, Plugin } from "obsidian";
import { LatexSuiteAdapter } from "./integration/latexSuiteAdapter";
import {
  DEFAULT_SETTINGS,
  LatexInputerSettings,
  LatexInputerSettingTab,
} from "./settings";
import { LatexTriggerSuggest } from "./triggers/latexTriggerSuggest";
import { LatexInputModal, OutputWrapMode } from "./ui/latexInputModal";

export interface OpenInputerOptions {
  forcedMode?: OutputWrapMode;
  editExistingUnderCursor?: boolean;
}

export default class LatexVisualInputerPlugin extends Plugin {
  settings!: LatexInputerSettings;
  latexSuiteAdapter!: LatexSuiteAdapter;
  private isHandlingTrigger = false;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.latexSuiteAdapter = new LatexSuiteAdapter(this.app);

    // 1. Register settings tab
    this.addSettingTab(new LatexInputerSettingTab(this.app, this));

    // 2. Register official Obsidian commands (searchable via Ctrl+P and bindable in Settings -> Hotkeys)
    this.addCommand({
      id: "open-latex-visual-inputer",
      name: "打开 LaTeX 可视化输入器 (Open Visual Inputer)",
      editorCallback: (editor: Editor) => {
        this.openVisualInputer(editor);
      },
    });

    this.addCommand({
      id: "open-latex-visual-inputer-inline",
      name: "打开 LaTeX 可视化输入器 - 行内公式 ($...$)",
      editorCallback: (editor: Editor) => {
        this.openVisualInputer(editor, { forcedMode: "inline" });
      },
    });

    this.addCommand({
      id: "open-latex-visual-inputer-block",
      name: "打开 LaTeX 可视化输入器 - 行间公式 ($$...$$)",
      editorCallback: (editor: Editor) => {
        this.openVisualInputer(editor, { forcedMode: "block" });
      },
    });

    this.addCommand({
      id: "edit-latex-under-cursor",
      name: "可视化编辑光标处的 LaTeX 公式",
      editorCallback: (editor: Editor) => {
        this.openVisualInputer(editor, { editExistingUnderCursor: true });
      },
    });

    // 3. Register Ribbon Icon (works on Desktop sidebar & Mobile drawer)
    if (this.settings.showRibbonIcon) {
      this.addRibbonIcon("sigma", "打开 LaTeX 可视化输入器", () => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view) {
          new Notice("请先打开一篇 Markdown 笔记再使用 LaTeX 可视化输入器。");
          return;
        }
        this.openVisualInputer(view.editor);
      });
    }

    // 4. Register EditorSuggest for \Latex trigger command (desktop & mobile)
    this.registerEditorSuggest(new LatexTriggerSuggest(this.app, this));

    // 5. Register auto-open on "\Latex " (trigger + Space)
    this.registerEvent(
      this.app.workspace.on("editor-change", (editor: Editor) => {
        if (!this.settings.autoOpenOnSpace || this.isHandlingTrigger) return;
        this.checkSpaceTrigger(editor);
      })
    );
  }

  onunload(): void {
    // Obsidian automatically cleans up registered commands, events, ribbon icons, and editor suggests.
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private checkSpaceTrigger(editor: Editor): void {
    const trigger = this.settings.triggerCommand.trim();
    if (!trigger) return;

    const cursor = editor.getCursor();
    const lineBefore = editor.getLine(cursor.line).slice(0, cursor.ch);
    const target = `${trigger} `;

    const compareLine = this.settings.caseInsensitiveTrigger
      ? lineBefore.toLowerCase()
      : lineBefore;
    const compareTarget = this.settings.caseInsensitiveTrigger
      ? target.toLowerCase()
      : target;

    if (!compareLine.endsWith(compareTarget)) return;

    const startCh = cursor.ch - target.length;
    this.isHandlingTrigger = true;
    try {
      editor.replaceRange(
        "",
        { line: cursor.line, ch: startCh },
        cursor
      );
      this.openVisualInputer(editor);
    } finally {
      window.setTimeout(() => {
        this.isHandlingTrigger = false;
      }, 100);
    }
  }

  public openVisualInputer(
    editor: Editor,
    options: OpenInputerOptions = {}
  ): void {
    const mathCtx = this.latexSuiteAdapter.detectMathContext(editor);

    // Determine initial output mode
    let initialMode: OutputWrapMode =
      options.forcedMode ?? this.settings.defaultWrapMode;

    if (
      !options.forcedMode &&
      this.settings.respectExistingMathMode &&
      mathCtx.inMath &&
      !options.editExistingUnderCursor
    ) {
      initialMode = "raw";
    }

    // Determine initial LaTeX if editing existing formula or selected text
    let initialLatex = "";
    const selectedText = editor.getSelection().trim();
    let replaceRange: { from: ReturnType<Editor["getCursor"]>; to: ReturnType<Editor["getCursor"]> } | null = null;

    if (options.editExistingUnderCursor && mathCtx.inMath && mathCtx.from && mathCtx.to) {
      initialLatex = mathCtx.existingLatex ?? "";
      initialMode = mathCtx.mode === "block" ? "block" : "inline";
      replaceRange = { from: mathCtx.from, to: mathCtx.to };
    } else if (selectedText) {
      // Strip enclosing $ or $$ from selection if present
      if (selectedText.startsWith("$$") && selectedText.endsWith("$$")) {
        initialLatex = selectedText.slice(2, -2).trim();
        initialMode = options.forcedMode ?? "block";
      } else if (selectedText.startsWith("$") && selectedText.endsWith("$")) {
        initialLatex = selectedText.slice(1, -1).trim();
        initialMode = options.forcedMode ?? "inline";
      } else {
        initialLatex = selectedText;
      }
    }

    const modal = new LatexInputModal(this.app, {
      initialLatex,
      initialMode,
      enableBuiltinShortcuts: this.settings.enableBuiltinShortcuts,
      inequalityStyle: this.settings.inequalityStyle,
      enableLatexSuiteIntegration: this.settings.enableLatexSuiteIntegration,
      latexSuiteAdapter: this.latexSuiteAdapter,
      onSubmit: (latex: string, mode: OutputWrapMode) => {
        const output = formatLatexOutput(latex, mode);
        if (replaceRange) {
          editor.replaceRange(output, replaceRange.from, replaceRange.to);
        } else {
          editor.replaceSelection(output);
        }
        editor.focus();
      },
    });

    modal.open();
  }
}

function formatLatexOutput(latex: string, mode: OutputWrapMode): string {
  const clean = latex.trim();
  if (!clean) return "";
  if (mode === "inline") {
    return `$${clean}$`;
  }
  if (mode === "block") {
    return `$$\n${clean}\n$$`;
  }
  return clean;
}
