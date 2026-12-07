# 智能体手册（按需阅读，不自动注入）

本文件**不会**进入每次会话的上下文。只有在需要判断"这是缺陷还是有意差异"、或要逐字转写原版代码时才打开。

机械规则不在本文件：违反它们会被 `node scripts/run-tests.mjs`（doc-lint E1–E8）与 `node scripts/release.mjs` 直接挡住。
有意差异清单是数据：`restored/intentional-divergences.json`（E7 校验符号仍存在）。

## 判断性知识

- **连接层 vs 会话层**：`connection.ts` 不解包响应信封，`store.ts` 才解包；只有 `StoreSignal` 参与 `useSignals` 订阅追踪。
- **缺陷分类学**（新偏差大概率落在其中）：
  | 缺陷类 | 症状 | 检测手法 |
  |---|---|---|
  | 门面键名错配 | 二级功能静默失效（try/catch 吞） | 出站类型全集 vs 原版 sender 字节锚点对拍 |
  | 杜撰请求类型 | Unknown request type 被吞 | webview 出站清单 vs 宿主 case 清单 |
  | 反向推送漏处理 | 侧栏/状态面不刷新 | 原版 processRequestInner case 全集 vs onReverseRequest 注册 |
  | 假信号（普通 `{value}` 冒充 StoreSignal） | 读面正常、写面全哑 | 审每会话状态仓字段是否真信号 |
  | 门面方法缺失/占位 | 调用即 TypeError 或静默死路径 | 组件调用点 vs session 对象成员 |
  | 解包缺失 | 对话框"形状不符"恒错 | 见上"连接层 vs 会话层" |
  | 可选链静默吞 | 点击零出站零报错 | 调用点可选链审计 |
  | 宿主守卫偏差 | webview 形状偏差在真机 reject | 宿主守卫与 webview 发送形状成对审计 |
  | jsdom 检不出（WeakMap 键校验等） | 只在真 Chromium 崩 | `scripts/webview-chrome-crash-gate.cjs` |
- **pretty.js 逐字转写陷阱**：逗号序列副作用不能摊平（`return (a(), b(), cleanup)`）；`Ojt =\nfunction wN(){}` 会把函数声明吞成命名函数表达式；var 链平衡扫描遇正则字面量 `[]` 会失衡；python 多段 patch 中途 assert 失败会让前段静默丢弃；SVG path 手抄必错，用脚本机器提取。
- **"UI 样式坏"必须真浏览器对照**：jsdom 的 CSS 是假象。中文显示层开启后，ours 对英文原版像素必然全量 diff，属预期差异；要英文基线就临时注释掉 `main.tsx` 的 `installUiI18n()` 重建。
- **部署后必须 reload window**：面板是常驻 JS 上下文，重载早于部署 = 仍是旧包。
- **失败恢复**：配额/网络中断的 workflow 用 ResumeWorkflowRun 续跑，不重建。
- **多代理并行按文件所有权划分**：一个文件同时只归一个代理，跨文件发现写 needsFollowup，不抢改。

## 取证

- 真机日志：`node scripts/log-path.mjs [--errors]`（扩展目录名随发布身份变，勿写死路径）。
- 已知无害噪声：`Channel not found for logEvent`、`No handler for response with requestId`、`Failed to connect to remote server`。工具已自动分类，无需记忆。
- 原版锚点：`node scripts/anchor.mjs @锚点`（行号/字节自动判别）。
