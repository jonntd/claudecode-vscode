/**
 * vendor/mcpSdk —— @modelcontextprotocol/sdk 镜像（原 bundle: 87827-88234 types + 89103-90592
 * server + 128409-130928 client/stdio；协议版本 "2025-11-25"、SEP issue#986、错误码 -32000…-32042）。
 */
export { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
export { Server } from "@modelcontextprotocol/sdk/server/index.js";
export { Client } from "@modelcontextprotocol/sdk/client/index.js";
export { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
export { WebSocketClientTransport } from "@modelcontextprotocol/sdk/client/websocket.js";
export {
  ErrorCode,
  McpError,
  LATEST_PROTOCOL_VERSION,
} from "@modelcontextprotocol/sdk/types.js";
export { JSONRPCMessageSchema } from "@modelcontextprotocol/sdk/types.js"; // 原始 wF.parse 的校验 schema（wiring 装配层注入 IdeMcpDeps.parseJsonRpc 用）
