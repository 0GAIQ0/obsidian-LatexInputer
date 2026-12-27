import {
  App,
  Editor,
  EditorPosition,
  EditorSuggest,
  EditorSuggestContext,
  EditorSuggestTriggerInfo,
  TFile,
} from "obsidian";
import type LatexVisualInputerPlugin from "../main";
import { OutputWrapMode } from "../ui/latexInputModal";

interface TriggerSuggestionItem {
  title: string;
  subtitle: string;
  mode: OutputWrapMode;
}

/**
 * EditorSuggest that activates when typing the configured trigger command (default: \Latex).
 * Works seamlessly on both Desktop and Mobile (touch-friendly popup).
 */
export class LatexTriggerSuggest extends EditorSuggest<TriggerSuggestionItem> {
  constructor(app: App, private readonly plugin: LatexVisualInputerPlugin) {
    super(app);
  }

  onTrigger(
    cursor: EditorPosition,
    editor: Editor,
    _file: TFile | null
  ): EditorSuggestTriggerInfo | null {
    if (!this.plugin.settings.enableTriggerSuggest) return null;

    const trigger = this.plugin.settings.triggerCommand.trim();
    if (!trigger) return null;

    const lineBefore = editor.getLine(cursor.line).slice(0, cursor.ch);
    const compareLine = this.plugin.settings.caseInsensitiveTrigger
      ? lineBefore.toLowerCase()
      : lineBefore;
    const compareTrigger = this.plugin.settings.caseInsensitiveTrigger
      ? trigger.toLowerCase()
      : trigger;

    if (!compareLine.endsWith(compareTrigger)) {
      return null;
    }

    const startCh = cursor.ch - trigger.length;
    // Avoid triggering in the middle of an alphabetic word if trigger doesn't start with '\'
    if (startCh > 0 && !trigger.startsWith("\\")) {
      const prevChar = lineBefore[startCh - 1];
      if (/[a-zA-Z0-9_]/.test(prevChar)) return null;
    }

    return {
      start: { line: cursor.line, ch: startCh },
      end: cursor,
      query: lineBefore.slice(startCh),
    };
  }

  getSuggestions(_context: EditorSuggestContext): TriggerSuggestionItem[] {
    return [
      {
        title: "打开 LaTeX 可视化输入器（行内 $...$）",
        subtitle: "可视化虚线框编辑，插入行内公式",
        mode: "inline",
      },
      {
        title: "打开 LaTeX 可视化输入器（行间 $$...$$）",
        subtitle: "可视化虚线框编辑，插入居中公式块",
        mode: "block",
      },
      {
        title: "打开 LaTeX 可视化输入器（纯 LaTeX）",
        subtitle: "仅插入规范 LaTeX 代码（适配 LaTeX Suite 数学块内使用）",
        mode: "raw",
      },
    ];
  }

  renderSuggestion(item: TriggerSuggestionItem, el: HTMLElement): void {
    const wrap = el.createDiv({ cls: "lvi-suggest-item" });
    wrap.createDiv({ cls: "lvi-suggest-title", text: item.title });
    wrap.createDiv({ cls: "lvi-suggest-sub", text: item.subtitle });
  }

  selectSuggestion(item: TriggerSuggestionItem): void {
    const ctx = this.context;
    if (!ctx) return;

    const editor = ctx.editor;
    // Remove the typed \Latex trigger text
    editor.replaceRange("", ctx.start, ctx.end);
    this.close();

    // Open visual formula modal
    this.plugin.openVisualInputer(editor, {
      forcedMode: item.mode,
    });
  }
}
