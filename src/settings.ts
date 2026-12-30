import { App, PluginSettingTab, Setting } from "obsidian";
import type LatexVisualInputerPlugin from "./main";

export interface LatexInputerSettings {
  /** Fixed trigger command typed in the editor, e.g. \Latex */
  triggerCommand: string;
  /** Match trigger command case-insensitively (\Latex / \latex) */
  caseInsensitiveTrigger: boolean;
  /** Show EditorSuggest popup when typing trigger command */
  enableTriggerSuggest: boolean;
  /** Automatically open modal when typing trigger command + Space */
  autoOpenOnSpace: boolean;
  /** Default formula output mode when outside math blocks */
  defaultWrapMode: "inline" | "block";
  /** Enable built-in LaTeX Suite-style shorthand shortcuts (//, sq, ^, _, @a, @int, etc.) */
  enableBuiltinShortcuts: boolean;
  /** Output style for <= and >= shortcuts: standard (\le/\ge) or slanted (\leqslant/\geqslant) */
  inequalityStyle: "standard" | "slanted";
  /** Enable LaTeX Suite snippet expansion & palette sync */
  enableLatexSuiteIntegration: boolean;
  /** Automatically avoid duplicating $ / $$ when cursor is already in math mode */
  respectExistingMathMode: boolean;
  /** Show ribbon icon on left sidebar / mobile drawer */
  showRibbonIcon: boolean;
}

export const DEFAULT_SETTINGS: LatexInputerSettings = {
  triggerCommand: "\\Latex",
  caseInsensitiveTrigger: true,
  enableTriggerSuggest: true,
  autoOpenOnSpace: true,
  defaultWrapMode: "inline",
  enableBuiltinShortcuts: true,
  inequalityStyle: "standard",
  enableLatexSuiteIntegration: false,
  respectExistingMathMode: true,
  showRibbonIcon: true,
};

export class LatexInputerSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: LatexVisualInputerPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "LaTeX Visual Inputer 设置" });

    // LaTeX Suite live status banner (only shown when adaptation is enabled)
    if (this.plugin.settings.enableLatexSuiteIntegration) {
      const status = this.plugin.latexSuiteAdapter.getStatus();
      const statusBox = containerEl.createDiv({
        cls: status.enabled
          ? "lvi-settings-status is-connected"
          : "lvi-settings-status is-standalone",
      });
      statusBox.createEl("strong", {
        text: status.enabled
          ? `✓ 已检测到并适配 obsidian-latex-suite (v${status.version ?? "unknown"})`
          : status.installed
            ? "⚠ 已安装 obsidian-latex-suite，但当前未启用"
            : "ℹ 未检测到 obsidian-latex-suite（已启用内置兼容快捷词）",
      });
      statusBox.createEl("div", {
        cls: "lvi-settings-status-sub",
        text: status.enabled
          ? `已同步 ${status.snippetCount} 条 LaTeX Suite 文本片段，并自动协调数学环境定界符。`
          : "安装并启用 LaTeX Suite 后，本插件会自动读取其文本片段协同工作。",
      });
    }

    // Hotkey shortcut helper
    new Setting(containerEl)
      .setName("快捷键设置（Ctrl+P 命令面板）")
      .setDesc(
        "可在 Obsidian 的「设置 → 快捷键」中为本插件的命令绑定任意快捷键，或在 Ctrl+P 中搜索「LaTeX 可视化输入器」调用。"
      )
      .addButton((btn) =>
        btn
          .setButtonText("打开快捷键设置")
          .setCta()
          .onClick(() => {
            const settingManager = (this.app as any).setting;
            if (settingManager?.openTabById) {
              settingManager.openTabById("hotkeys");
            }
          })
      );

    containerEl.createEl("h3", { text: "指令触发设置" });

    new Setting(containerEl)
      .setName("触发指令")
      .setDesc("在编辑器中输入该指令即可唤出可视化公式界面（默认 \\Latex）。")
      .addText((text) =>
        text
          .setPlaceholder("\\Latex")
          .setValue(this.plugin.settings.triggerCommand)
          .onChange(async (value) => {
            this.plugin.settings.triggerCommand = value.trim() || "\\Latex";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("忽略触发指令大小写")
      .setDesc("开启后，输入 \\Latex 或 \\latex 均可触发。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.caseInsensitiveTrigger)
          .onChange(async (value) => {
            this.plugin.settings.caseInsensitiveTrigger = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("输入触发指令时显示补全菜单")
      .setDesc("在移动端与桌面端输入 \\Latex 时，弹出快捷选项菜单（支持点选行内/行间公式）。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableTriggerSuggest)
          .onChange(async (value) => {
            this.plugin.settings.enableTriggerSuggest = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("输入触发指令 + 空格自动弹出")
      .setDesc("输入 \\Latex 后按空格键，立即清除指令并弹出可视化输入界面。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.autoOpenOnSpace)
          .onChange(async (value) => {
            this.plugin.settings.autoOpenOnSpace = value;
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl("h3", { text: "LaTeX Suite 适配与输出格式" });

    new Setting(containerEl)
      .setName("默认公式包裹格式")
      .setDesc("当光标不在数学块内时，默认输出的 LaTeX 定界符格式。")
      .addDropdown((dd) =>
        dd
          .addOption("inline", "行内公式 ($ ... $)")
          .addOption("block", "行间公式 ($$ ... $$)")
          .setValue(this.plugin.settings.defaultWrapMode)
          .onChange(async (value) => {
            this.plugin.settings.defaultWrapMode = value as "inline" | "block";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("启用内置快捷输入（类 LaTeX Suite）")
      .setDesc(
        "无需安装 LaTeX Suite，在任意虚线方框内输入 //（分数）、sq（根号）、^ / _ / sr / cb（上下标/平方/立方）、@(（括号）、\\int / \\sum / \\prod / \\lim / \\ce、@a~@w（希腊字母）、oo / <= / -> 等即可无冲突自动展开。"
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableBuiltinShortcuts)
          .onChange(async (value) => {
            this.plugin.settings.enableBuiltinShortcuts = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("<= / >= 快捷输入样式")
      .setDesc("选择键入 <= 和 >= 时输出的符号风格：标准横线（≤ / ≥）或国内教材斜线（⩽ / ⩾）。")
      .addDropdown((dd) =>
        dd
          .addOption("standard", "横线标准样式 (\\le / \\ge  ≤ ≥)")
          .addOption("slanted", "斜线教材样式 (\\leqslant / \\geqslant  ⩽ ⩾)")
          .setValue(this.plugin.settings.inequalityStyle)
          .onChange(async (value) => {
            this.plugin.settings.inequalityStyle = value as "standard" | "slanted";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("启用 LaTeX Suite 适配（可选）")
      .setDesc(
        "关闭后将完全隐藏界面中的 LaTeX Suite 状态徽标与标签页（不开启同样可完整使用所有可视化公式功能）；开启后将在界面中显示 LaTeX Suite 片段面板并支持槽位内快捷展开。"
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableLatexSuiteIntegration)
          .onChange(async (value) => {
            this.plugin.settings.enableLatexSuiteIntegration = value;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName("智能识别已有数学环境")
      .setDesc(
        "若光标已处于 $...$ 或 $$...$$ 中，默认输出纯 LaTeX，避免与 LaTeX Suite 的自动补全产生重复的 $ 符号。"
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.respectExistingMathMode)
          .onChange(async (value) => {
            this.plugin.settings.respectExistingMathMode = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
