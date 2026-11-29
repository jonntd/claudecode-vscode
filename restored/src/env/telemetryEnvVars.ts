/**
 * 遥测/OTel env 常量（B_e 模块）——69 条，全部经 envDsl（g）创建。
 *
 * 来源：vendor/bundle.pretty.js 16496-16777
 *   - [16496-16565]  Hi(QW, {...}) 导出映射（69 条 getter，按 env 名字母序）
 *   - [16567-16632]  var 声明（bgt…D_t 共 69 个）
 *   - [16694-16777]  B_e 模块装配（g.bool()/g.str()/g.int(...)/g.triBool() 逐一赋值）
 *   - 依赖：il（本目录 envDsl.ts）。
 *
 * 原始压缩符号 → 新命名对照表（按导出映射逐条；括号内为压缩变量与解析器）：
 *   ANT_CLAUDE_CODE_METRICS_ENDPOINT               I_t  str
 *   ANT_OTEL_EXPORTER_OTLP_ENDPOINT                x_t  str
 *   ANT_OTEL_EXPORTER_OTLP_HEADERS                 A_t  str
 *   ANT_OTEL_EXPORTER_OTLP_PROTOCOL                T_t  str
 *   ANT_OTEL_LOGS_EXPORTER                         k_t  str
 *   ANT_OTEL_METRICS_EXPORTER                      R_t  str
 *   ANT_OTEL_RESOURCE_ATTRIBUTES                   P_t  str
 *   ANT_OTEL_TRACES_EXPORTER                       O_t  str
 *   BETA_TRACING_ENDPOINT                          D_t  str
 *   CLAUDE_CODE_BENCH_LIVE_COUNTS                  Mgt  bool
 *   CLAUDE_CODE_BYOC_ENABLE_DATADOG                zgt  bool
 *   CLAUDE_CODE_DATADOG_FLUSH_INTERVAL_MS          Hgt  int({min:1})
 *   CLAUDE_CODE_DD_ERROR_TRACKING_FLUSH_INTERVAL_MS jgt int({min:1})
 *   CLAUDE_CODE_DEBUG_LOGS_DIR                     vgt  str
 *   CLAUDE_CODE_DEBUG_LOG_LEVEL                    Egt  str
 *   CLAUDE_CODE_DEBUG_REPAINTS                     wgt  bool
 *   CLAUDE_CODE_DIAGNOSTICS_FILE                   Cgt  str
 *   CLAUDE_CODE_ENHANCED_TELEMETRY_BETA            Ugt  bool
 *   CLAUDE_CODE_FRAME_TIMING_LOG                   Ogt  str
 *   CLAUDE_CODE_FRAME_TIMING_SAMPLE_EVERY          Pgt  int()
 *   CLAUDE_CODE_OTEL_CONTENT_MAX_LENGTH            y_t  int({min:1,digitsOnly:true})
 *   CLAUDE_CODE_OTEL_DIAG_STDERR                   Ggt  bool
 *   CLAUDE_CODE_OTEL_FLUSH_TIMEOUT_MS              Fgt  int()
 *   CLAUDE_CODE_OTEL_HEADERS_HELPER_DEBOUNCE_MS    Bgt  int()
 *   CLAUDE_CODE_OTEL_SHUTDOWN_TIMEOUT_MS           $gt  int()
 *   CLAUDE_CODE_PERFETTO_TRACE                     kgt  str
 *   CLAUDE_CODE_PERFETTO_WRITE_INTERVAL_S          Rgt  int()
 *   CLAUDE_CODE_PROFILE_STARTUP                    Tgt  bool
 *   CLAUDE_CODE_SESSION_LOG                        Igt  str
 *   CLAUDE_CODE_TEE_SDK_STDOUT                     Ngt  bool
 *   CLAUDE_CODE_TERMINAL_RECORDING                 Lgt  str
 *   CLAUDE_DEBUG                                   bgt  bool
 *   CLAUDE_PTY_RECORD                              Dgt  str
 *   DEBUG                                          Sgt  str
 *   DEBUG_CLAUDE_AGENT_SDK                         xgt  bool
 *   DEBUG_SDK                                      Agt  bool
 *   OTEL_ATTRIBUTE_VALUE_LENGTH_LIMIT              h_t  int({min:0})
 *   OTEL_EXPORTER_OTLP_ENDPOINT                    Vgt  str
 *   OTEL_EXPORTER_OTLP_HEADERS                     Ygt  str
 *   OTEL_EXPORTER_OTLP_LOGS_ENDPOINT               t_t  str
 *   OTEL_EXPORTER_OTLP_LOGS_HEADERS                n_t  str
 *   OTEL_EXPORTER_OTLP_LOGS_PROTOCOL               r_t  str
 *   OTEL_EXPORTER_OTLP_LOGS_TIMEOUT                Jgt  str
 *   OTEL_EXPORTER_OTLP_METRICS_ENDPOINT            o_t  str
 *   OTEL_EXPORTER_OTLP_METRICS_HEADERS             i_t  str
 *   OTEL_EXPORTER_OTLP_METRICS_PROTOCOL            s_t  str
 *   OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE a_t str
 *   OTEL_EXPORTER_OTLP_METRICS_TIMEOUT             Qgt  str
 *   OTEL_EXPORTER_OTLP_PROTOCOL                    Zgt  str
 *   OTEL_EXPORTER_OTLP_TIMEOUT                     Xgt  str
 *   OTEL_EXPORTER_OTLP_TRACES_ENDPOINT             l_t  str
 *   OTEL_EXPORTER_OTLP_TRACES_HEADERS              c_t  str
 *   OTEL_EXPORTER_OTLP_TRACES_PROTOCOL             u_t  str
 *   OTEL_EXPORTER_OTLP_TRACES_TIMEOUT              e_t  str
 *   OTEL_LOGRECORD_ATTRIBUTE_VALUE_LENGTH_LIMIT    g_t  int({min:0})
 *   OTEL_LOGS_EXPORTER                             Kgt  str
 *   OTEL_LOGS_EXPORT_INTERVAL                      p_t  int()
 *   OTEL_LOG_ASSISTANT_RESPONSES                   S_t  triBool
 *   OTEL_LOG_MANAGED_SETTINGS                      w_t  bool
 *   OTEL_LOG_RAW_API_BODIES                        C_t  bool
 *   OTEL_LOG_TOOL_CONTENT                          E_t  bool
 *   OTEL_LOG_TOOL_DETAILS                          v_t  bool
 *   OTEL_LOG_USER_PROMPTS                          b_t  bool
 *   OTEL_METRICS_EXPORTER                          Wgt  str
 *   OTEL_METRIC_EXPORT_INTERVAL                    d_t  int()
 *   OTEL_RESOURCE_ATTRIBUTES                       m_t  str
 *   OTEL_SPAN_ATTRIBUTE_VALUE_LENGTH_LIMIT         __t  int({min:0})
 *   OTEL_TRACES_EXPORTER                           qgt  str
 *   OTEL_TRACES_EXPORT_INTERVAL                    f_t  int()
 *
 * 计数核对：导出映射 69 条 = var 声明 69 个 = B_e 赋值 69 次（本文件导出 69 个常量）。
 */

import { envDsl } from "./envDsl";

/** bundle 消费方惯用名：g = envDsl（B_e 模块直接以 g.* 取解析器）。 */
const g = envDsl;

// bool（15 条）
export const CLAUDE_CODE_BENCH_LIVE_COUNTS = g.bool();
export const CLAUDE_CODE_BYOC_ENABLE_DATADOG = g.bool();
export const CLAUDE_CODE_DEBUG_REPAINTS = g.bool();
export const CLAUDE_CODE_ENHANCED_TELEMETRY_BETA = g.bool();
export const CLAUDE_CODE_OTEL_DIAG_STDERR = g.bool();
export const CLAUDE_CODE_PROFILE_STARTUP = g.bool();
export const CLAUDE_CODE_TEE_SDK_STDOUT = g.bool();
export const CLAUDE_DEBUG = g.bool();
export const DEBUG_CLAUDE_AGENT_SDK = g.bool();
export const DEBUG_SDK = g.bool();
export const OTEL_LOG_MANAGED_SETTINGS = g.bool();
export const OTEL_LOG_RAW_API_BODIES = g.bool();
export const OTEL_LOG_TOOL_CONTENT = g.bool();
export const OTEL_LOG_TOOL_DETAILS = g.bool();
export const OTEL_LOG_USER_PROMPTS = g.bool();

// str（39 条）
export const ANT_CLAUDE_CODE_METRICS_ENDPOINT = g.str();
export const ANT_OTEL_EXPORTER_OTLP_ENDPOINT = g.str();
export const ANT_OTEL_EXPORTER_OTLP_HEADERS = g.str();
export const ANT_OTEL_EXPORTER_OTLP_PROTOCOL = g.str();
export const ANT_OTEL_LOGS_EXPORTER = g.str();
export const ANT_OTEL_METRICS_EXPORTER = g.str();
export const ANT_OTEL_RESOURCE_ATTRIBUTES = g.str();
export const ANT_OTEL_TRACES_EXPORTER = g.str();
export const BETA_TRACING_ENDPOINT = g.str();
export const CLAUDE_CODE_DEBUG_LOGS_DIR = g.str();
export const CLAUDE_CODE_DEBUG_LOG_LEVEL = g.str();
export const CLAUDE_CODE_DIAGNOSTICS_FILE = g.str();
export const CLAUDE_CODE_FRAME_TIMING_LOG = g.str();
export const CLAUDE_CODE_PERFETTO_TRACE = g.str();
export const CLAUDE_CODE_SESSION_LOG = g.str();
export const CLAUDE_CODE_TERMINAL_RECORDING = g.str();
export const CLAUDE_PTY_RECORD = g.str();
export const DEBUG = g.str();
export const OTEL_EXPORTER_OTLP_ENDPOINT = g.str();
export const OTEL_EXPORTER_OTLP_HEADERS = g.str();
export const OTEL_EXPORTER_OTLP_LOGS_ENDPOINT = g.str();
export const OTEL_EXPORTER_OTLP_LOGS_HEADERS = g.str();
export const OTEL_EXPORTER_OTLP_LOGS_PROTOCOL = g.str();
export const OTEL_EXPORTER_OTLP_LOGS_TIMEOUT = g.str();
export const OTEL_EXPORTER_OTLP_METRICS_ENDPOINT = g.str();
export const OTEL_EXPORTER_OTLP_METRICS_HEADERS = g.str();
export const OTEL_EXPORTER_OTLP_METRICS_PROTOCOL = g.str();
export const OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE = g.str();
export const OTEL_EXPORTER_OTLP_METRICS_TIMEOUT = g.str();
export const OTEL_EXPORTER_OTLP_PROTOCOL = g.str();
export const OTEL_EXPORTER_OTLP_TIMEOUT = g.str();
export const OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = g.str();
export const OTEL_EXPORTER_OTLP_TRACES_HEADERS = g.str();
export const OTEL_EXPORTER_OTLP_TRACES_PROTOCOL = g.str();
export const OTEL_EXPORTER_OTLP_TRACES_TIMEOUT = g.str();
export const OTEL_LOGS_EXPORTER = g.str();
export const OTEL_METRICS_EXPORTER = g.str();
export const OTEL_RESOURCE_ATTRIBUTES = g.str();
export const OTEL_TRACES_EXPORTER = g.str();

// int（14 条）
export const CLAUDE_CODE_DATADOG_FLUSH_INTERVAL_MS = g.int({ min: 1 });
export const CLAUDE_CODE_DD_ERROR_TRACKING_FLUSH_INTERVAL_MS = g.int({ min: 1 });
export const CLAUDE_CODE_FRAME_TIMING_SAMPLE_EVERY = g.int();
export const CLAUDE_CODE_OTEL_CONTENT_MAX_LENGTH = g.int({ min: 1, digitsOnly: true });
export const CLAUDE_CODE_OTEL_FLUSH_TIMEOUT_MS = g.int();
export const CLAUDE_CODE_OTEL_HEADERS_HELPER_DEBOUNCE_MS = g.int();
export const CLAUDE_CODE_OTEL_SHUTDOWN_TIMEOUT_MS = g.int();
export const CLAUDE_CODE_PERFETTO_WRITE_INTERVAL_S = g.int();
export const OTEL_ATTRIBUTE_VALUE_LENGTH_LIMIT = g.int({ min: 0 });
export const OTEL_LOGRECORD_ATTRIBUTE_VALUE_LENGTH_LIMIT = g.int({ min: 0 });
export const OTEL_METRIC_EXPORT_INTERVAL = g.int();
export const OTEL_LOGS_EXPORT_INTERVAL = g.int();
export const OTEL_SPAN_ATTRIBUTE_VALUE_LENGTH_LIMIT = g.int({ min: 0 });
export const OTEL_TRACES_EXPORT_INTERVAL = g.int();

// triBool（1 条）
export const OTEL_LOG_ASSISTANT_RESPONSES = g.triBool();
