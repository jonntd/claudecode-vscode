// 有意添加(非原版):模型供应商模块桶导出。
// 移植自 ZCodium:packages/provider(领域层)+ packages/provider-node(持久化层)+ packages/model-option-map(选项 DSL)。
// 移植裁决记录:
//   - zhipu-account OAuth 账号体系整体移除(类/schema/快照/解析分支),zhipu-coding-plan-api-key 数据型保留(builtin JSON 模板使用);
//   - Built-in 事实源精简为随包静态 JSON(builtinSource.ts);
//   - 跨进程文件锁换进程内写串行链(repository.ts);
//   - Locale 类型放宽为 string;effective-model-selection 去账号分类。
//   - 新增 routingEnv(env 注入接管路由),消费端差异见文件头注释。

// model-option-map(RestrictedCEL DSL)
export * from "./optionMap/types";
export * from "./optionMap/tokenizer";
export * from "./optionMap/parser";
export * from "./optionMap/evaluator";
export * from "./optionMap/mergePatch";
export * from "./optionMap/compiler";
export * from "./optionMap/optionMaps";

// shared schemas
export * from "./shared/configSchema";
export * from "./shared/modelConfigSchema";
export * from "./shared/modelSelection";

// config overlays + schemas
export * from "./config/index";
export * from "./configOverlay";

// 领域服务
export * from "./sources";
export * from "./ownedOrder";
export * from "./modelListing";
export * from "./modelSelectionConfig";
export * from "./registry";
export * from "./resolver";
export * from "./configService";
export * from "./registryService";
export * from "./facades";
export * from "./effectiveModelSelection";

// 持久化
export * from "./codec";
export * from "./repository";
export * from "./builtinSource";

// 路由与常量
export * from "./routingEnv";
export * from "./presets";
