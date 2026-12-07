# Gode Code

黑曜金主题、中文增强的 AI 编程工作台 VSCode 扩展。基于 Claude Code 2.1.317 的交互模型重写,
在还原基线上叠加多项定制功能。

## 功能特性

- **完整对话工作台**:会话列表/多标签、流式回复、工具调用卡片、权限审批、diff 审阅、子代理透视图
- **黑曜金全局主题**:黑曜石底色 + 香槟金点缀(`obsidian-gold-theme.ts`)
- **界面中文显示层**:DOM 显示层翻译(1846 键词典),不触碰协议载荷(`i18n/`)
- **自定义模型供应商**:OpenAI 兼容/Anthropic 兼容供应商接入,内置预设 + 翻译代理(`src/modelProviders/`)
- **文件快照审阅**:首改前真实快照、跨轮累积变更条、逐块保留/撤回、Undo/Redo(`src/diff/`)
- **MCP 与 Hook 可视化配置**:常用 MCP 预设一键添加、Hook 事件中文导引

## 结构

```
restored/
├── src/            扩展宿主(会话桥接/权限/diff/模型供应商/CLI 运行时)
├── src-tests/      宿主单元测试(锁文件解析/脱敏/权限规则;自动发现)
├── webview-src/    面板 UI(React,51+ 组件)
├── scripts/        测试门禁与预检脚本
└── resources/      图标与引导资源
```

## 构建与测试

```bash
cd restored
npm install
npm run compile          # 宿主 → out/extension.js
npm run build:webview    # 面板 → webview/index.js
npm run test             # 全部门禁（清单以运行时输出为准：tsc 双门控 + 前后端测试 + 回放/协议/覆盖率）
npm run test:backend     # 仅宿主单元测试(src-tests/,CI 同款)
```

## 运行前提

扩展本身不捆绑 CLI 二进制,需要本机可用的 `claude` 命令(查找顺序:内置
`resources/native-binaries/<platform>-<arch>/` → `~/.claude/bin` → `~/.local/bin` → 系统 PATH)。

## 说明

- 维护者/智能体的判断性知识（缺陷分类学、转写陷阱、有意差异口径）见 `docs/agent-playbook.md`——按需阅读，不自动注入上下文
- 机械规则由 `scripts/doc-lint.mjs`（E1–E8）与 `scripts/release.mjs` 强制执行，不在文档里转述
- 本项目代码为独立重写,采用 MIT 许可;仓库不含任何原始二进制或原始代码文件
- `resources/` 下的图标与引导配图供界面展示使用,相关权利归其原作者所有
