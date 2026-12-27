# LaTeX Visual Inputer for Obsidian

一个严格遵循 [Obsidian 官方插件开发规范](https://docs.obsidian.md/) 构建的**多端可用（Windows / macOS / Linux / iOS / Android）** LaTeX 可视化公式输入插件，支持**虚线方框槽位点击/触控编辑**，并原生适配 **LaTeX Suite (`obsidian-latex-suite`)**。

## 核心功能

1. **多种灵活唤出方式**
   - **快捷键与命令面板 (`Ctrl+P`)**：在 Obsidian `设置 → 快捷键` 中为本插件命令绑定任意快捷键，或在 `Ctrl+P` 中搜索 `LaTeX 可视化输入器`。
   - **固定指令触发**：在编辑器中输入 `\Latex`（可在设置中自定义，支持忽略大小写），即可弹出补全菜单或按空格直接唤出可视化界面。
   - **侧边栏图标**：支持桌面端左侧栏与移动端抽屉一键打开。
   - **反向可视化编辑**：支持将光标所在处的现有 `$...$` 或 `$$...$$` 公式解析回可视化虚线方框进行修改。

2. **完备的可视化公式编辑器与虚线方框交互**
   - 内置常用数学结构与符号分类面板：
     - **常用**：$x^y$ 幂次、$x_i$ 下标、$x_i^n$ 上下标、分数 $\frac{a}{b}$、平方根 $\sqrt{x}$、$n$ 次根 $\sqrt[n]{x}$、定积分 $\int_a^b$、求和 $\sum$、极限 $\lim$、自适应括号与绝对值。
     - **微积分**：不定积分 $\int$、带上下界定积分 $\int_a^b$、封闭积分 $\oint$、二重积分 $\iint$、三重积分 $\iiint$、封闭曲面积分 $\oiint$、导数 $\frac{d}{dx}$、偏导数 $\frac{\partial}{\partial x}$、连乘 $\prod$、梯度 $\nabla$。
     - **矩阵与修饰**：圆括号/方括号矩阵、行列式、分段函数 `cases`（支持动态 `+行`/`+列`）、组合数、向量、帽符、上划线等。
     - **函数 / 希腊字母 / 运算与关系**：完整覆盖常见数学符号。
     - **物理**：一阶/二阶时间导数 $\dot{x},\ddot{x}$、物理矢量与粗体矢量、正体物理单位 `\mathrm{}`、公式内中文说明 `\text{}`、量子力学狄拉克括号（右矢 $| \psi \rangle$、左矢 $\langle \phi |$、内积 $\langle \phi | \psi \rangle$、期望值 $\langle \phi | \hat{H} | \psi \rangle$）、$\hbar$、$\nabla^2$、℃、Å、$\perp$、$\parallel$、$\propto$ 等。
     - **化学 (`\ce`)**：基于 Obsidian 内置 MathJax `mhchem` 扩展，支持化学式 `\ce{H2O}`、带单/双条件化学反应方程、可逆反应、离子价态、同位素/核素（$^{A}_{Z}\text{X}$）、沉淀 ↓、气体 ↑、加热 Δ 等可视化虚线方框模板。
   - **虚线方框槽位**：所有可自定义输入区域均用虚线方框标出，支持**鼠标点击**或**手指轻触**直接定位光标输入（移动端自动唤起软键盘），支持任意多层嵌套、`Tab` / `Shift+Tab` 跳转，以及实时 MathJax 渲染预览。

3. **深度适配 LaTeX Suite (`obsidian-latex-suite`)**
   - 自动检测 Vault 中是否启用了 `obsidian-latex-suite`，可作为其可视化外壳协同使用。
   - 自动读取并同步用户的 LaTeX Suite 片段至面板，在虚线方框内直接输入 `//`、`sq`、`int`、`oint`、`sum`、`@a`、`oo`、`<=`、`->` 等快捷词即可自动展开为可视化组件。
   - 智能检测光标是否已处于 `$...$` 或 `$$...$$` 数学环境中，自动避免重复包裹 `$` 定界符，并输出干净规范的 LaTeX 代码。

## 开发与构建

```bash
npm install
npm run build
```

构建完成后，将根目录下的以下三个文件复制到你的 Obsidian 库目录 `.obsidian/plugins/obsidian-latex-inputer/` 中，然后在 Obsidian 的「设置 → 第三方插件」中启用 **LaTeX Visual Inputer** 即可：

- `manifest.json`
- `main.js`
- `styles.css`
