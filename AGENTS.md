# AGENTS.md — Claude Code VSCode 扩展 2.1.317 逆向还原树工作指南

> 本文件给在本仓库工作的自动化代理(与人类)提供必需的操作知识:项目地图、自动化测试体系、1:1 修复方法论、构建部署、真机诊断、协作铁律。
> 长期状态与 40+ 轮事故史:记忆文件 `~/.zcode/cli/memories/projects/anthropic.claude-code-2.1.317-darwin-arm64-fef42e36ce47e133/memory/restoration-project-state.md`(每轮教训都在里面,动手前值得先读)。
> 可强制执行的规则已机械化,勿凭记忆手工执行:`scripts/doc-lint.mjs`(已挂 run-tests 门禁第 0 步:测试登记/CSS 一致性/产物新鲜度)、`scripts/release.mjs`(构建→部署→预检→VSIX 顺序编排)、`scripts/anchor.mjs`(原版锚点读取)、`webview-src/test/_TEMPLATE-protocol.ts`(协议测试骨架,复制改名即用)。

## 1. 项目地图

| 路径 | 是什么 |
|---|---|
| `restored/webview-src/` | 还原的 webview 源码(main.tsx + store.ts + connection.ts + obsidian-gold-theme.ts + components/,51+ 组件真身) |
| `restored/src/` | 还原的扩展宿主(cliBridgeManager.ts ~8500 行 + controller/ + diff/ + modelProviders/ + schema/ 等) |
| `restored/webview/index.js` | 构建产物:esbuild 打包的 webview bundle(280K 行,非压缩) |
| `restored/out/extension.js` | 构建产物:esbuild 打包的宿主 bundle |
| `restored/webview/index.pretty.js` | 原版 webview 的 prettier 美化版(310,867 行)——**行号锚点权威①**,代码注释里的 `@265866` 类行号指它(`recovered-BMt.test.ts` 依赖) |
| `restored/webview/index.original.js` | 原版压缩文件备份(`run-tests.mjs` 活类覆盖率门禁依赖) |
| `restored/webview/index.original.css` | 原版 CSS 备份(release.mjs 构建时自动恢复到 index.css) |
| `restored/webview/harness.html` + `replay-*.json` | Chrome headless 像素对照与回放资产(见 §4) |
| 部署目录 | `~/.antigravity-ide/extensions/claude-restored.claude-code-restored-2.1.317/` 与 `~/.trae-cn/extensions/claude-restored.claude-code-restored-2.1.317/`(三件:out/extension.js + webview/index.js + webview/index.css) |

*(注: 2026-11-28 已清理仓库根目录原版对照件 `webview/`、`extension.js`、`resources/`、`docs/`、`.zcode/` 及 `restored/vendor/`、`restored/docs/`、拆包清单，工程本体完全自包含于 `restored/`。)*

**双坐标系**:代码注释里的锚点有两种——`@265866` 类**行号**指 pretty.js;`@3457052` 类**字节偏移**指压缩原版。读取一律用 `node scripts/anchor.mjs @锚点 [--file 路径] [--bytes] [--context N]`,勿手写 dd/sed。

## 2. 自动化测试(门禁)

**一条命令跑全部**:`cd restored && node scripts/run-tests.mjs` —— 9 道门禁,当前 **758+ 测试**(webview 734 + 后端 24),exit 0 = 全绿。产物陈旧会让预检测旧包:**改源后先重建(build:webview + compile)再跑门禁**(顺序铁律,见 §5)。

| # | 门禁 | 覆盖什么 |
|---|---|---|
| 1 | 后端 tsc(src/)| 宿主编译零错误 |
| 2 | webview tsc(webview-src/tsconfig.json)| webview 编译零错误(不豁免任何文件) |
| 3 | webview 测试(esbuild 打包 → node --test,entry 固定清单见 run-tests.mjs:88 起)| 渲染烟雾/协议桥/注册表/全语义钉死(含 audit-fixes 50 条) |
| 4 | 运行时烟雾 | 真实 bundle jsdom 启动:CLAUDE_PANEL_STARTED、init 出站、root 存活、无致命错 |
| 5 | 回放扫描 | 8 种对话形状真实 bundle 回放零崩溃(权限卡/工具卡/子代理/中文富文本…) |
| 6 | 后端单元测试 + 产物一致性 | `src-tests/*.test.ts` 真实执行(锁文件解析/脱敏/权限规则)+ 测试自身 tsc + 产物字符串断言 |
| 7 | 激活预检 + E2E + E2E-PHASE5 | 真实 CLI spawn 的 activate/init 握手 + write paths(edit_hook、set_memory_setting 真读写后复原) |
| 8 | 协议键名对拍 | webview 出站载荷键名 vs 原版(花括号配平截窗,82+ 载荷) |
| 9 | 活类覆盖率 ≥90% | 组件/方法面被测试触达(1222+/1223) |

**后端测试**(`src-tests/`,2026-12-05 建立):文件名自动发现、执行顺序按名排序,**新增测试无需登记**;单独入口 `node scripts/run-backend-tests.mjs`(含 `src-tests/tsconfig.json` 类型检查),CI 里跑这一条(不依赖 gitignore 的原版参照件)。测试只依赖 `src/` 与 node 内置模块——不要在其中 import `webview-src/` 或读 `index.pretty.js`。

扩展门禁脚本(不在 9 道内,按需跑):`scripts/webview-chrome-crash-gate.cjs`(headless Chrome + 真实 bundle 加载 harness,专杀 jsdom 检不出的真 Chromium 崩溃类——如 WeakMap 键类型校验)、`scripts/smoke-activate.mjs`(mock vscode 三阶段)。

### 测试分层与适用场景

1. **协议形状测试(审计回归主力)**——`webview-src/test/audit-fixes.test.ts`(50 条)/`bookmark-history.test.ts`(4 条)模式:真实 `createStores()` 会话门面 + `api.postMessage` 捕获出站信封 + window "message" 回放原版宿主响应。验两件事:①出站载荷与原版 wire **逐字节一致**(JSON.stringify 严格相等);②响应解包与原版会话门面语义一致。**凡修协议/门面/请求形状,必须在此层补钉死用例**。
2. **语义钉死测试**——`recovered-*.test.ts` / `store-*.test.ts`:createRoot+act 真挂载组件或直跑 store 方法断言行为。**红→绿才算钉住**(先在缺陷版上跑红)。
3. **渲染烟雾/回放**——bundle 级零崩溃防整树卸载类。
4. **预检 E2E**——真实 CLI 子进程端到端。

### 协议形状测试契约

骨架直接复制 `webview-src/test/_TEMPLATE-protocol.ts`(可运行、含全部硬性契约:jsdom 自带 MessageEvent/flush 时序/信封捕获/JSON.stringify 逐字节断言/engineSurface dispose/通道动态 id)。**凡修协议/门面/请求形状,必须在此层补钉死用例**;新测试文件必须登记进 scripts/run-tests.mjs 的 entry 清单(doc-lint gate 0 强制检查,漏登记即红)。红→绿才算钉住(先在缺陷版上跑红)。

### 已钉死语义索引(回归时先查这里)

已钉死语义以测试文件自身为真值——`audit-fixes.test.ts`(50)/`bookmark-history.test.ts`(4)/其余 `recovered-*.test.ts`/`store-*.test.ts` 头注释都带原版锚点,回归时直接 grep 测试目录,勿信本文档转述。

## 3. 1:1 修复方法论(闭环)

**审计 → 修复 → 钉死 → 门禁 → 部署 → 真机日志验证** 的完整循环。第 40 轮审计(690 行为面/102 发现)沉淀的**缺陷分类学与检测手法**——新偏差大概率落在这几类里:

| 缺陷类 | 症状 | 检测手法 |
|---|---|---|
| 门面键名错配(store.ts 发 {name,…},原版 {pluginId,…}) | 二级功能静默失效(try/catch 吞) | 出站类型全集 vs 原版 sender 字节锚点对拍;jsdom 全绿测不出 |
| 杜撰请求类型(宿主无 case) | Unknown request type 被吞 | webview 出站类型清单 comm 宿主 case 清单 |
| 反向推送漏处理 | 侧栏/状态面不刷新 | 原版 processRequestInner case 全集 vs onReverseRequest 注册对拍 |
| 假信号(原版 Le() 被转写成普通 {value} 对象) | 读面正常、**写面全哑**(面板冻结/点击无反应) | useSignals 只订阅 StoreSignal 实例;审读每会话状态仓字段是否真信号 |
| 门面方法缺失/占位为 sig | 调用即 TypeError 或静默死路径 | 组件调用点 vs session/context 对象成员对拍 |
| 解包缺失(返回信封不取 .dialog/.sections) | 对话框"形状不符"恒错 | 原版会话门面(connection 层 Lt 不解包,**会话层才解包**——两层别混) |
| 可选链静默吞 | 点击零出站零报错 | 调用点可选链审计 |
| 宿主守卫偏差(vTe 类逐字) | webview 侧形状偏差在真机触发 reject | 宿主守卫与 webview 发送形状**成对审计** |
| jsdom 检不出(WeakMap 键校验等) | 只在真 Chromium 崩 | Chrome harness(webview-chrome-crash-gate.cjs) |

**pretty.js 转写陷阱**(逐字转写时):逗号序列副作用(`return (a(), b(), cleanup)` 不能摊平);`Ojt =\nfunction wN(){}` 会把函数声明吞成命名函数表达式;var 链平衡扫描遇正则字面量 `[]` 失衡→显式行号;python 多段 patch 中途 assert 失败让前段丢弃→逐段独立提交;SVG path 手抄必错→脚本机器提取。

## 4. 像素对照与 Chrome harness(round 18 管线)

`restored/webview/harness.html`(480x760 + Dark 主题 258 变量映射 + 伪造宿主喂 real-host-capture.json)+ 参数 `?bundle=ours|orig&norun=1&seed=1&replay=1` + `python3 -m http.server 8765` + Chrome headless `--virtual-time-budget=5000 --user-data-dir=$(mktemp -d)`(冷缓存,subresource 无 buster 会吃陈旧缓存)+ PIL 逐行像素 diff。交互态(弹窗/菜单)用 REA capture_browser_scenario 点击场景截图对照。随机 UI(提示语)先 seed 确定性化。jsdom 的 CSS 是假象——**"UI 样式坏"类问题必须真浏览器对照**。

## 5. 构建与部署(门禁绿之后的收尾)

**一律用 `node scripts/release.mjs`**(构建→CSS 恢复→编译→部署→预检→VSIX 顺序由脚本结构保证,支持 `--no-deploy`/`--no-vsix`/`--skip-preflight`)——勿手工逐步执行,顺序铁律(重建先于门禁,否则预检拿旧包)已由 doc-lint E3 与脚本结构双重强制。

**部署后必须 reload window**——面板是常驻 JS 上下文,原位换文件不影响已打开的面板;`?v=<摘要>` 缓存击穿保证 reload 后拿到新包。**部署时间 vs 重载时间要对表**:重载早于部署 = 面板仍是旧包(第 41 轮实测踩过)。

## 6. 真机诊断(不依赖用户贴错误)

磁盘日志:`~/Library/Application Support/Antigravity IDE/logs/<session>/window*/exthost/claude-restored.claude-code-restored/Claude VSCode.log`——可直接自读。

- `css_health` 行:`bundleVersion` 是**部署摘要**——注意算法:历史上有 md5-10 与 sha256-10 两种口径混用,比对时两边都算。
- 崩溃堆栈:CrashBoundary → reportCrash → log_event(webview_uncaught_error)带完整 stack(message≤500/stack≤2000),`grep "webview_uncaught" 日志` 即得根因。
- `Channel not found for logEvent` / `No handler for response with requestId`:宿主 fire-and-forget 推送的 `{}` ack,历史确认无害。
- `Failed to connect to remote server`:list_remote_sessions 无 claude.ai 账号的噪声,无害。
- `grep -ac "\[error\]"` + 分段 awk 按行号过滤 = 用户活动时间线取证。

## 7. 协作铁律(多代理/多会话)

1. **动手前查在途**:`find webview-src src scripts -name "*.ts*" -newer webview/index.js`——有人比你新改的文件不要碰;并发会话活跃期暂缓部署。
2. **多代理并行修复按文件所有权划分**(一个文件同时只归一个代理),跨文件发现写 needsFollowup 而不是抢改;参考 dwfrun-44abe99f 的批次 S/C/H/W/X 划分。
3. **对照原版**:任何修复先在原版 bundle 找到锚点,修改处带 `原体 @<锚点>` 注释;门禁测试钉的错误形状以原版为准修测试并在摘要注明。
4. **有意裁剪不当缺陷清除**(清单):麦克风族(xPt/yPt/mPt 占位壳)、远程控制双层禁用、focusTabShowing 恒 false、notifyPanelTeleportAbandoned 无操作、qse onboarding 门控、webview_css_health 诊断通道(原版无,第 22 轮有意添加)、引擎面板骨架占位注释声明。
5. **有意添加的用户定制功能**(清单,审计轮勿判为缺陷):①`FilesWithChangesBar` 与真实快照 Checkpoint 审阅体系(`components/FilesWithChangesBar.tsx` + 宿主 `src/diff/fileCheckpointReview.ts` / `src/diff/inlineReviewController.ts` + `revert_file_changes`/`accept_file_changes`/`undo_file_review_action`/`redo_file_review_action`/`get_file_review_state`):支持首改前真实文件快照与跨轮累积、`lastAiContent` 逆向补丁保留用户手动修改、Undo/Redo 栈、编辑器内精确增删行高亮与逐块 `✓ 保留此块 / ✕ 撤回此块` CodeLens、底栏自动过滤 `is_error` 失败调用及 12s/busy/手动关闭恢复条(测试 `fileCheckpointReview.test.ts` 已入 entry);②**自定义模型供应商模块**(2026-11-22,移植自 ZCodium `本地 ZCodium 工程`):宿主 `src/modelProviders/`(领域层/路由/翻译代理)+ webview `components/ModelProviderSection/` + connection/store 14 门面方法 + cliBridgeManager 14 dispatch case(providers_list 等,顶层管理面不带通道)+ ChatArea "Customize → Model providers" 入口。**通道注入缝三处(channel.ts,均带"有意添加"注释)**:构造器 1070 种子 env / resolveClaudeBinary spawn env / spawnClaude options.model 路由覆盖;activate/deactivate 生命周期钩子在 extension.ts。移植裁决:zhipu-account OAuth 体系整体移除(zhipu-coding-plan-api-key 数据型保留)、Built-in 预设为随包静态 JSON(builtinProviders.json)、文件锁换进程内写链、翻译代理 openai-responses 方言未实现(TODO 走 chat-completions)。测试:providersDomain/providersProxy/providersUi 三文件已入 run-tests entry。③**UI 中文显示层**(2026-11-23,原版无 i18n,用户定制):`webview-src/i18n/engine.ts`(MutationObserver 兜底的 DOM 显示层翻译;幂等自愈=中文不在键集无重入循环,React 覆写后自动补翻;跳过 pre/code/monaco/textarea/input/contenteditable/[data-engine-markdown])+ `i18n/zh.ts` 词典(1846 键+31 模式,键=英文原文空白折叠+弯引号归一,ZH_PATTERNS 管相对时间/计数/`${$s} to focus…` 模板单节点)+ main.tsx 渲染后 installUiI18n()。**只改 DOM 显示,不碰出站载荷/协议键**(协议基线不受影响);语义测试走组件源码不经 main.tsx(英文原样,断言不受影响);i18n-engine.test.ts 8 用例已入 entry。补词条:短句进 ZH_TEXT,数字/模板单节点进 ZH_PATTERNS;提示词内部模板串有意不收(永不渲染进 DOM)。**像素对照语义变更:第 46 轮起 ours 对原版(英文)三场景像素必然全量 diff=有意差异,勿当回归;需要英文基线时注释掉 main.tsx 的 installUiI18n 调用重建即可。**④**MCP与Hook弹窗极简体验优化**(2026-11-23):`McpDialog` 顶部增加通俗场景导引与 4 大常用 MCP 预设(Fetch/Filesystem/Brave Search/GitHub 一键添加免配命令行);`HooksDialog` 顶部增加自动化场景导引与事件名称中文通俗映射(`PreToolUse`→`🛠️ 工具执行前`等),大幅降低认知复杂度与信息过载感。⑤**黑曜金全局主题**(2026-11-28):`webview-src/obsidian-gold-theme.ts`(`installObsidianGoldTheme` 在 `main.tsx` 注入 `<style id="claude-obsidian-gold-theme">`,用 `!important` 覆盖 `:root, html, body` 的 `--vscode-*` 变量为黑曜石底色 `#0d0e11` + 香槟金 `#c9a24d`/`#d4af37` + 象牙白 `#ece6da`,避免被 `cp index.original.css` 覆盖)。⑥**缓存命中率统计精准化**(2026-11-28):`store.ts` 新增 `usageByMessageId` 对同 `message.id` 流式起始/完成帧去重且在 `loadFromServer` 回放历史 `assistant` 用量;`ComposerStatsRow.tsx` 对非零小比例命中保留 1 位小数(测试 `store-usage-cache.test.tsx` 已入 entry)。
6. **失败恢复**:配额/网络中断的工作流用 ResumeWorkflowRun 原样续跑(日志回放零成本),不重建;诊断盲区靠 uiChannel 投影(eventData.message/stack 已穿透)。
7. **单一真身原则(2026-12-05 去重后)**:同一组件/函数只允许一份实现。`components/placeholders.tsx` 是**纯 barrel**(只 re-export,不定义实现),且**禁止 import 组件实现**——ChatComposer 在模块初始化期即绑定其转出的图标/横幅(`const Gy = gy`),反向 import 会形成初始化环、绑定值变 undefined。需要 ChatComposer 的运行时符号(`$y`/`ChatComposer`)请直接 `import ... from "./ChatComposer"`。历史上该文件内联过一份 5,700 行 ChatComposer 陈旧副本,修复只落一边即"改了没用",已在 2026-12-05 删除。

## 8. 挂账(未还原/待验证,勿当已完成)

- agentMap 药丸视觉验证(数据管道已通+mainAgentCalls 已通,需真机 agents>0 场景)
- ts worker 语义着色(monaco 语法着色已工作,差异仅色质;补 worker 需独立构建入口,暂缓)
- mainAgentCalls 空数据行为已核=原版空 mainSends 分支逐字;真机帧流 population 待观测
- mdastToHast 对 GFM footnote/definition 节点渲染差异静态不可判(第 43 轮)
- useSignals→useSyncExternalStore 桥(store.ts)——全信号面 SyncLane flush 的更彻底 1:1;本轮以 AppShell 局部 flushSync 对等效覆盖 boot 场景
- isAuthenticated 三级派生(i$e/hasSessionView)未对齐——init 响应前渲染主壳而非 AuthScreen(原体闪鉴权屏),挂账
- XIe 逐帧分类管线消费切换:store rowsFromFrames 已支持 {state,record} 出参,SubagentTranscript 本地 dummy state 可切换删除;d8/ac 早退分支(重型解析族)未移植——病态帧文本场景才可见
- 消费侧垫片切换余量:SessionListPanel ensurePendingInputSignal/applyReportedStateRow 可直调原生;main.tsx 七镜像可直传七面(注意原生版本信号接管)
- zTt/lRt(引擎 Markdown/Svg 深层)/DUe/ty 占位;bW 的 pEn/n1s 未转写
- run-tests.mjs 两旋钮(第 44 轮,基础设施):webview 测试节 timeout 120s→300s、maxBuffer 1MB→16MB(patch1 激活拍 wall-clock 增 + setup 默认桩广播应答噪声 ~800KB,均带注释)
- `recovered-McpAddServerForm.test.ts` 5/17 红从未门禁绿(2026-12-05 doc-lint 抓出)——待修复或退役,暂列 doc-lint RETIRED 豁免

像素基线(第 44 轮收口后,真 Chrome 480x760 冷缓存 virtual-time 5000):**回放 0.0000%/空态 0.0000%/侧栏 0.0000%——三场景像素级完美**;协议基线:出站前 15 位与原版逐位一致,尾部仅 webview_css_health(有意诊断通道)。(2026-11-23 第 46 轮起 UI 中文显示层开启,ours 对原版像素必然全量 diff=有意差异,见 §7.5③)

第 43-44 轮审计来源:五域静态审计+3 场景像素对照→55 修复→像素复验驱动回归轮→协议插桩双资产(harness-debug/proto.html)→引导序列/抽签时点/store 收尾/O9n/引擎深层/NLT-OLE 六批并行。教训:①交互面行为判定不可只 grep 组件区间(聚焦/抽签两例);②微任务级联时序判定必须调用栈插桩;③修复自己引入的回归要靠像素复验闭环抓;④VSIX 打包受 .gitignore 影响(新增排除项会同步改变包清单)。

## 9. 工作流(动态工作流)使用记录

审计类(六域并行+逐发现独立复核)与修复类(按文件所有权批次并行+门禁循环)两种拓扑已验证可复用,脚本存档 `.zcode/workflow-drafts/`。要点:子代理按文件所有权严格划分防并发编辑冲突;发现即 report(失败不丢);复核员独立复现不信任发现者;门禁用 world.run(tsc/test/build)不信任口头宣称。
