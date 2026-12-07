/**
 * FilesWithChangesBar —— Antigravity 风格的批量代码变更审查栏（Changes Bar）。
 *
 * 1:1 视觉对齐 Antigravity IDE 经典交互：
 *   - 列表项：橙色圆点图标 ⊙ + 绿色新增行数 + 红色删除行数 + 文件名 + 相对路径
 *   - 聚合底栏：📄 N File(s) With Changes ⌃ + [Reject all] + [Accept all] 高亮按钮
 *   - 点击文件行直接在 IDE 中打开文件或调起 Diff 对比
 *   - 支持从会话消息 (messages) 及待决权限请求 (permissionRequests) 捕获当前轮次修改
 *   - 支持持久化记忆已确认状态（localStorage 隔离各会话，重新打开窗口不重复弹出）
 *   - 支持真正的物理文件撤销/回滚（调用宿主 revert_file_changes）
 *   - 点击 Accept all / Reject all 一键确认或驳回物理变更并关闭审查栏
 */

import { useState, useMemo, useEffect, useRef, type ReactNode } from "react";
declare function useSignals(): void;
import type { HostContext } from "./MessageRow";

export interface FileChangeItem {
  id: string;
  filePath: string;
  fileName: string;
  addedLines: number;
  deletedLines: number;
  request?: any;
  diffToken?: string;
  toolName?: string;
  inputs?: any;
  edits?: Array<{ toolName: string; inputs: any }>;
}

export interface FilesWithChangesBarProps {
  session: {
    sessionId?: { value: string } | string;
    permissionRequests?: { value: Array<any> };
    messages?: { value: Array<any> };
    claudeChannelId?: string;
    openFile?: (path: string) => void;
    revertFileChanges?: (changes: unknown[]) => Promise<unknown>;
    acceptFileChanges?: (changes: unknown[]) => Promise<unknown>;
    connection?: {
      sendRequest: (req: Record<string, unknown>, ch?: string) => Promise<unknown>;
      revertFileChanges?: (changes: unknown[]) => Promise<unknown>;
      acceptFileChanges?: (changes: unknown[]) => Promise<unknown>;
      undoFileReviewAction?: () => Promise<unknown>;
      redoFileReviewAction?: () => Promise<unknown>;
      getFileReviewState?: () => Promise<unknown>;
    };
    [k: string]: unknown;
  };
  context: HostContext & {
    acceptDiff?: (channelId: string, path: string, token?: string) => Promise<boolean>;
    openDiff?: (original: string, modified: string, edits?: unknown) => void;
    openFile?: (path: string) => void;
    openURL?: (url: string) => void;
    revertFileChanges?: (changes: unknown[]) => Promise<unknown>;
    acceptFileChanges?: (changes: unknown[]) => Promise<unknown>;
    undoFileReviewAction?: () => Promise<unknown>;
    redoFileReviewAction?: () => Promise<unknown>;
    [k: string]: unknown;
  };
}

export function FilesWithChangesBar({ session, context }: FilesWithChangesBarProps): ReactNode {
  // 确保 Preact 信号订阅（messages / permissionRequests 变动即重渲）
  if (typeof useSignals === "function") {
    useSignals();
  }

  const [isExpanded, setIsExpanded] = useState(true);
  const [individuallyRevertedPaths, setIndividuallyRevertedPaths] = useState<string[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const showTransientNotice = (text: string) => {
    setReviewNotice(text);
    setNoticeDismissed(false);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setNoticeDismissed(true);
    }, 12000);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // 发送下一轮新消息（busy 变为 true）时自动收起上一轮的撤销提示条，不一直占空间
  const isSessionBusy = Boolean((session as { busy?: { value?: boolean } }).busy?.value);
  useEffect(() => {
    if (isSessionBusy) {
      setNoticeDismissed(true);
    }
  }, [isSessionBusy]);

  // 区分会话维度的持久化存储 Key
  const sessionId = typeof (session as any).sessionId?.value === "string"
    ? (session as any).sessionId.value
    : typeof (session as any).sessionId === "string"
    ? (session as any).sessionId
    : "active";
  const storageKey = `claude-changes-dismissed-${sessionId}`;

  // 初始化时从 localStorage 恢复已确认/已驳回签名，防止重新打开窗口重复弹出
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(storageKey);
      }
    } catch {}
    return null;
  });

  // 切换会话时重置单文件回滚列表并重新读取新会话的已确认签名，避免跨会话状态污染
  const prevStorageKeyRef = useRef(storageKey);
  useEffect(() => {
    if (prevStorageKeyRef.current === storageKey) return;
    prevStorageKeyRef.current = storageKey;
    setIndividuallyRevertedPaths([]);
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        setDismissedSignature(window.localStorage.getItem(storageKey));
        return;
      }
    } catch {}
    setDismissedSignature(null);
  }, [storageKey]);

  const markDismissed = (sig: string) => {
    setDismissedSignature(sig);
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(storageKey, sig);
      }
    } catch {}
  };

  const clearDismissed = () => {
    setDismissedSignature(null);
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(storageKey);
      }
    } catch {}
  };

  const syncReviewFlags = (res: unknown) => {
    if (!res || typeof res !== "object") return;
    const r = res as { canUndo?: unknown; canRedo?: unknown };
    if (typeof r.canUndo === "boolean") setCanUndo(r.canUndo);
    if (typeof r.canRedo === "boolean") setCanRedo(r.canRedo);
  };

  // 从当前会话的消息 (messages) 及待决权限 (permissionRequests) 中提取文件改动
  const changes = useMemo<FileChangeItem[]>(() => {
    const list: FileChangeItem[] = [];

    // 1. 扫描会话消息中的 tool_use 块
    const rawMessages = session.messages?.value ?? [];
    const reqs = session.permissionRequests?.value ?? [];

    // 若无挂起的权限请求，仅扫描最近一轮交互产生的变更，避免整场历史累积残留
    let turnMessages = rawMessages;
    if (reqs.length === 0 && rawMessages.length > 0) {
      let lastUserIndex = -1;
      for (let i = rawMessages.length - 1; i >= 0; i--) {
        const m = rawMessages[i];
        if (m?.type === "user" || m?.role === "user" || m?.sender === "user") {
          lastUserIndex = i;
          break;
        }
      }
      if (lastUserIndex >= 0) {
        turnMessages = rawMessages.slice(lastUserIndex);
      }
    }

    for (const msg of turnMessages) {
      const contentList = Array.isArray(msg?.content) ? msg.content : [];
      for (const block of contentList) {
        const inner = block?.content ?? block;
        if (!inner) continue;

        const isToolUse = inner.type === "tool_use" || block.type === "tool_use";
        if (!isToolUse) continue;

        // 工具执行报错（如模型拼错文件路径导致 File does not exist）时不计入文件变更列表
        const toolResult = (block as { toolResultSignal?: { value?: { is_error?: boolean } } }).toolResultSignal?.value;
        if (toolResult?.is_error === true) continue;

        const toolName = String(inner.name ?? block.name ?? "");
        const isFileTool =
          toolName === "Edit" ||
          toolName === "Write" ||
          toolName === "MultiEdit" ||
          toolName === "NotebookEdit" ||
          toolName.toLowerCase().includes("edit") ||
          toolName.toLowerCase().includes("write");

        if (!isFileTool) continue;

        const inputs = (inner.input ?? block.input ?? inner.inputs ?? block.inputs) as Record<string, any> | undefined;
        if (!inputs) continue;

        const rawPath = String(
          inputs.file_path || inputs.path || inputs.target_file || inputs.filePath || inputs.notebook_path || "",
        );
        if (!rawPath) continue;

        let added = 0;
        let deleted = 0;
        if (inputs.new_string || inputs.old_string) {
          if (inputs.new_string) added += String(inputs.new_string).split("\n").length;
          if (inputs.old_string) deleted += String(inputs.old_string).split("\n").length;
        } else if (inputs.content !== undefined) {
          added += String(inputs.content).split("\n").length;
        } else if (inputs.edits && Array.isArray(inputs.edits)) {
          for (const edit of inputs.edits) {
            const n = edit.new_string ?? edit.newText;
            const o = edit.old_string ?? edit.oldText;
            if (n) added += String(n).split("\n").length;
            if (o) deleted += String(o).split("\n").length;
          }
        }

        const toolId = String(inner.id ?? block.key ?? rawPath);
        const existing = list.find((it) => it.filePath === rawPath);
        if (existing) {
          existing.addedLines = Math.max(existing.addedLines, added || 1);
          existing.deletedLines = Math.max(existing.deletedLines, deleted || 0);
          existing.id = toolId;
          existing.edits = existing.edits || [];
          existing.edits.push({ toolName, inputs });
        } else {
          const parts = rawPath.split(/[\/\\]/);
          const fileName = parts[parts.length - 1] || rawPath;
          list.push({
            id: toolId,
            filePath: rawPath,
            fileName,
            addedLines: added || 1,
            deletedLines: deleted || 0,
            toolName,
            inputs,
            edits: [{ toolName, inputs }],
          });
        }
      }
    }

    // 2. 扫描尚未批准的待决权限请求（permissionRequests）
    for (const req of reqs) {
      const inputs = (req.inputs ?? req.input) as Record<string, any> | undefined;
      const toolName = String(req.toolName ?? req.name ?? "");
      const isFileEdit =
        toolName === "Edit" ||
        toolName === "Write" ||
        toolName === "MultiEdit" ||
        toolName.toLowerCase().includes("edit") ||
        toolName.toLowerCase().includes("write");

      if (isFileEdit && inputs) {
        const rawPath = String(inputs.file_path || inputs.path || inputs.target_file || inputs.filePath || "");
        if (rawPath) {
          let added = 0;
          let deleted = 0;
          if (inputs.new_string || inputs.old_string) {
            if (inputs.new_string) added += String(inputs.new_string).split("\n").length;
            if (inputs.old_string) deleted += String(inputs.old_string).split("\n").length;
          } else if (inputs.content !== undefined) {
            added += String(inputs.content).split("\n").length;
          } else if (inputs.edits && Array.isArray(inputs.edits)) {
            for (const edit of inputs.edits) {
              const n = edit.new_string ?? edit.newText;
              const o = edit.old_string ?? edit.oldText;
              if (n) added += String(n).split("\n").length;
              if (o) deleted += String(o).split("\n").length;
            }
          }

          const existing = list.find((it) => it.filePath === rawPath);
          if (existing) {
            existing.request = req;
            existing.diffToken = req.diffToken;
            existing.edits = existing.edits || [];
            existing.edits.push({ toolName, inputs });
          } else {
            const parts = rawPath.split(/[\/\\]/);
            const fileName = parts[parts.length - 1] || rawPath;
            list.push({
              id: req.id || String(Math.random()),
              filePath: rawPath,
              fileName,
              addedLines: added || 1,
              deletedLines: deleted || 0,
              request: req,
              diffToken: req.diffToken,
              toolName,
              inputs,
              edits: [{ toolName, inputs }],
            });
          }
        }
      }
    }

    return list.filter((item) => !individuallyRevertedPaths.includes(item.filePath));
  }, [session.messages?.value, session.permissionRequests?.value, individuallyRevertedPaths]);

  const changesSignature = useMemo(() => {
    return changes.map((c) => `${c.id}:${c.filePath}:${c.addedLines}:${c.deletedLines}`).join("|");
  }, [changes]);

  // 支持 Chromium 原生 Ctrl/Cmd+F 页面内查找自动展开已折叠的文件列表（beforematch + hidden="until-found"）
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (isExpanded) {
      el.removeAttribute("hidden");
    } else {
      el.setAttribute("hidden", "until-found");
    }
  }, [isExpanded, changesSignature]);

  const isDismissedOrEmpty =
    changes.length === 0 || (dismissedSignature !== null && dismissedSignature === changesSignature);

  useEffect(() => {
    if (isDismissedOrEmpty) return;
    const el = listRef.current;
    if (!el) return;
    const handleBeforeMatch = () => {
      setIsExpanded(true);
    };
    el.addEventListener("beforematch", handleBeforeMatch);
    return () => el.removeEventListener("beforematch", handleBeforeMatch);
  }, [isDismissedOrEmpty]);

  const callReviewMethod = async (
    method: "undoFileReviewAction" | "redoFileReviewAction",
    requestType: "undo_file_review_action" | "redo_file_review_action",
  ) => {
    try {
      let res: unknown;
      if (typeof (session as any)[method] === "function") {
        res = await (session as any)[method]();
      } else if (typeof (context as any)[method] === "function") {
        res = await (context as any)[method]();
      } else if (session.connection && typeof (session.connection as any)[method] === "function") {
        res = await (session.connection as any)[method]();
      } else if (session.connection && typeof session.connection.sendRequest === "function") {
        res = await session.connection.sendRequest({ type: requestType });
      }
      syncReviewFlags(res);
      return res as { success?: boolean; actionLabel?: string; affectedPaths?: string[] } | undefined;
    } catch (err) {
      console.error(`Failed to ${requestType}:`, err);
      return undefined;
    }
  };

  const handleUndoReview = async () => {
    const res = await callReviewMethod("undoFileReviewAction", "undo_file_review_action");
    if (res?.success) {
      setIndividuallyRevertedPaths([]);
      clearDismissed();
      showTransientNotice(res.actionLabel ? `已撤销「${res.actionLabel}」` : "已撤销上次操作");
    }
  };

  const handleRedoReview = async () => {
    const res = await callReviewMethod("redoFileReviewAction", "redo_file_review_action");
    if (res?.success) {
      showTransientNotice(res.actionLabel ? `已重做「${res.actionLabel}」` : "已重做操作");
    }
  };

  // 若无改动，或当前改动已被用户点击 Accept all / Reject all 确认过：
  // 若仍可 Undo / Redo 且未关闭提示条，保留一行轻量恢复条防止误点无法反悔；否则不渲染
  if (isDismissedOrEmpty) {
    if ((!canUndo && !canRedo) || noticeDismissed) return null;
    return (
      <div
        className="cds-fwc-notice"
        style={{
          margin: "6px 12px 10px 12px",
          padding: "7px 12px",
          background: "var(--vscode-editorWidget-background, var(--vscode-sideBar-background))",
          border: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, var(--vscode-panel-border, rgba(128,128,128,0.28))))",
          borderRadius: "8px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          fontSize: "12px",
          color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))",
        }}
      >
        <span>{reviewNotice ?? "文件变更已处理，可撤销恢复"}</span>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {canUndo && (
            <button
              type="button"
              className="composer-action-btn"
              onClick={handleUndoReview}
              style={{
                background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, rgba(128,128,128,0.16)))",
                border: "none",
                color: "var(--app-primary-foreground, var(--vscode-foreground))",
                fontSize: "12px",
                fontWeight: 500,
                cursor: "pointer",
                padding: "3px 10px",
                borderRadius: "6px",
              }}
            >
              ↩ 撤销上次操作
            </button>
          )}
          {canRedo && (
            <button
              type="button"
              className="composer-action-btn"
              onClick={handleRedoReview}
              style={{
                background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, rgba(128,128,128,0.16)))",
                border: "none",
                color: "var(--app-primary-foreground, var(--vscode-foreground))",
                fontSize: "12px",
                fontWeight: 500,
                cursor: "pointer",
                padding: "3px 10px",
                borderRadius: "6px",
              }}
            >
              ↪ 重做
            </button>
          )}
          <button className="cds-inline-btn"
            type="button"
            onClick={() => setNoticeDismissed(true)}
            title="关闭提示"
            aria-label="关闭提示"
            style={{
              background: "transparent",
              border: "none",
              color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))",
              fontSize: "14px",
              lineHeight: 1,
              cursor: "pointer",
              padding: "2px 6px",
              borderRadius: "4px",
            }}
          >
            ×
          </button>
        </div>
      </div>
    );
  }

  // 当会话正在执行且并非等待权限审批时，禁止文件审阅写盘动作（防 Revert-vs-AI TOCTOU 竞争）
  const hasPendingPermission = changes.some((c) => Boolean(c.request));
  const reviewActionsLocked = isSessionBusy && !hasPendingPermission;

  // 发送物理回滚请求
  const sendRevertRequest = async (itemsToRevert: FileChangeItem[]): Promise<boolean> => {
    if (isSessionBusy && !itemsToRevert.some((c) => Boolean(c.request))) {
      showTransientNotice("AI 正在执行修改，请等待本轮结束后再撤回");
      return false;
    }
    for (const item of itemsToRevert) {
      if (item.request && typeof item.request.reject === "function") {
        try {
          item.request.reject("Rejected changes by user", true);
        } catch {}
      }
    }

    const revertPayload = itemsToRevert.map((c) => ({
      filePath: c.filePath,
      toolName: c.toolName,
      inputs: c.inputs,
      edits: c.edits,
    }));

    try {
      let res: unknown;
      if (typeof (session as any).revertFileChanges === "function") {
        res = await (session as any).revertFileChanges(revertPayload);
      } else if (typeof (context as any).revertFileChanges === "function") {
        res = await (context as any).revertFileChanges(revertPayload);
      } else if (session.connection && typeof session.connection.revertFileChanges === "function") {
        res = await session.connection.revertFileChanges(revertPayload);
      } else if (session.connection && typeof session.connection.sendRequest === "function") {
        res = await session.connection.sendRequest({ type: "revert_file_changes", changes: revertPayload });
      }
      syncReviewFlags(res);
      const results = (res as { results?: Array<{ reverted?: boolean; error?: string }> } | undefined)?.results;
      if (Array.isArray(results) && results.length > 0 && results.every((r) => r.reverted === false)) {
        const errText = results.find((r) => typeof r.error === "string" && r.error.length > 0)?.error;
        showTransientNotice(errText ?? "撤回未完成，请稍后重试");
        return false;
      }
      showTransientNotice("已撤回修改，可点「撤销」恢复");
      return true;
    } catch (err) {
      console.error("Failed to revert file changes:", err);
      return false;
    }
  };

  // 发送接受请求
  const sendAcceptRequest = async (itemsToAccept: FileChangeItem[]): Promise<boolean> => {
    if (isSessionBusy && !itemsToAccept.some((c) => Boolean(c.request))) {
      showTransientNotice("AI 正在执行修改，请等待本轮结束后再确认保留");
      return false;
    }
    for (const item of itemsToAccept) {
      if (item.request && typeof item.request.accept === "function") {
        try {
          item.request.accept(item.request.inputs);
        } catch {}
      }
    }

    const acceptPayload = itemsToAccept.map((c) => ({ filePath: c.filePath }));
    try {
      let res: unknown;
      if (typeof (session as any).acceptFileChanges === "function") {
        res = await (session as any).acceptFileChanges(acceptPayload);
      } else if (typeof (context as any).acceptFileChanges === "function") {
        res = await (context as any).acceptFileChanges(acceptPayload);
      } else if (session.connection && typeof session.connection.acceptFileChanges === "function") {
        res = await session.connection.acceptFileChanges(acceptPayload);
      } else if (session.connection && typeof session.connection.sendRequest === "function") {
        res = await session.connection.sendRequest({ type: "accept_file_changes", changes: acceptPayload });
      }
      syncReviewFlags(res);
      const typed = res as { success?: boolean; error?: string } | undefined;
      if (typed && typed.success === false) {
        showTransientNotice(typed.error ?? "保留操作未完成，请稍后重试");
        return false;
      }
      showTransientNotice("已保留修改，可点「撤销」恢复审阅");
      return true;
    } catch (err) {
      console.error("Failed to accept file changes:", err);
      return false;
    }
  };

  // 批量接受所有变更
  const handleAcceptAll = async () => {
    const ok = await sendAcceptRequest(changes);
    if (ok) markDismissed(changesSignature);
  };

  // 批量拒绝所有变更（真实执行物理文件还原）
  const handleRejectAll = async () => {
    const ok = await sendRevertRequest(changes);
    if (ok) markDismissed(changesSignature);
  };

  // 单文件拒绝回滚
  const handleRevertSingle = async (e: React.MouseEvent, item: FileChangeItem) => {
    e.stopPropagation();
    const ok = await sendRevertRequest([item]);
    if (ok) setIndividuallyRevertedPaths((prev) => [...prev, item.filePath]);
  };

  // 点击单文件在编辑器中打开文件或 Diff 比对
  const handleOpenFileDiff = (item: FileChangeItem) => {
    if (typeof session.openFile === "function") {
      session.openFile(item.filePath);
    } else if (typeof context.openFile === "function") {
      context.openFile(item.filePath);
    } else if (context.acceptDiff && item.diffToken) {
      const channelId = String((session as any).claudeChannelId || "");
      context.acceptDiff(channelId, item.filePath, item.diffToken);
    } else if (typeof context.openURL === "function") {
      context.openURL(`file://${item.filePath}`);
    }
  };

  const fileCount = changes.length;
  const countLabel = fileCount === 1 ? "1 File With Changes" : `${fileCount} Files With Changes`;

  return (
    <div
      className="cds-fwc-card"
      style={{
        margin: "6px 12px 10px 12px",
        background: "var(--vscode-editorWidget-background, var(--vscode-sideBar-background))",
        border: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, var(--vscode-panel-border, rgba(128,128,128,0.28))))",
        borderRadius: "8px",
        overflow: "hidden",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
      }}
    >
      {/* 展开的文件变更列表（折叠时挂载 hidden="until-found" 以便页面内查找自动展开） */}
      <div
        ref={listRef}
        data-fwc-list="true"
        style={isExpanded ? { display: "flex", flexDirection: "column" } : undefined}
      >
        {changes.map((item) => (
          <div
            key={item.id}
            className="cds-fwc-row"
            onClick={() => handleOpenFileDiff(item)}
            style={{
              display: "flex",
              alignItems: "center",
              padding: "7px 12px",
              borderBottom: "1px solid rgba(212, 175, 55, 0.12)",
              cursor: "pointer",
              transition: "background 0.15s ease",
              userSelect: "none",
            }}
            title={`Click to open ${item.filePath} in editor`}
          >
            {/* 鎏金已修改状态指示点 ⊙ */}
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              style={{ marginRight: "8px", flexShrink: 0 }}
            >
              <circle cx="8" cy="8" r="6" stroke="var(--app-accent-color, #3b82f6)" strokeWidth="1.5" />
              <circle cx="8" cy="8" r="2.5" fill="var(--app-accent-color, #3b82f6)" />
            </svg>

            {/* 增删行数统计 */}
            <div
              className="cds-num-tabular"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                fontFamily: "var(--vscode-editor-font-family, ui-monospace, monospace)",
                fontVariantNumeric: "tabular-nums",
                marginRight: "10px",
                flexShrink: 0,
              }}
            >
              {item.addedLines > 0 && (
                <span style={{ color: "var(--vscode-gitDecoration-addedResourceForeground, #49b36d)", fontWeight: 600 }}>{`+${item.addedLines}`}</span>
              )}
              {item.deletedLines > 0 && (
                <span style={{ color: "var(--vscode-gitDecoration-deletedResourceForeground, #e5534b)", fontWeight: 600 }}>{`-${item.deletedLines}`}</span>
              )}
            </div>

            {/* 文件主名 */}
            <span
              style={{
                color: "var(--app-primary-foreground, var(--vscode-foreground))",
                fontSize: "12.5px",
                fontWeight: 500,
                marginRight: "8px",
                flexShrink: 0,
              }}
            >
              {item.fileName}
            </span>

            {/* 相对文件路径 */}
            <span
              style={{
                color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))",
                fontSize: "11.5px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                flex: 1,
              }}
            >
              {item.filePath}
            </span>

            {/* 单项 Revert 回滚按钮（hover 或键盘焦点进入行内时可见） */}
            <button
              type="button"
              className="revert-item-btn"
              disabled={reviewActionsLocked}
              onClick={(e) => handleRevertSingle(e, item)}
              title={reviewActionsLocked ? "AI 正在执行修改，请等待本轮完成后再撤回" : `Revert changes in ${item.fileName}`}
              style={{
                background: "transparent",
                border: "1px solid var(--app-input-border, var(--vscode-input-border, rgba(212, 175, 55, 0.25)))",
                borderRadius: "4px",
                color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))",
                fontSize: "11px",
                padding: "2px 6px",
                cursor: reviewActionsLocked ? "not-allowed" : "pointer",
                opacity: reviewActionsLocked ? 0.5 : undefined,
                marginLeft: "8px",
                transition: "opacity 0.15s ease, color 0.15s ease, border-color 0.15s ease",
                flexShrink: 0,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = "var(--vscode-errorForeground, #f85149)";
                e.currentTarget.style.borderColor = "var(--vscode-errorForeground, #f85149)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = "var(--app-secondary-foreground, var(--vscode-descriptionForeground))";
                e.currentTarget.style.borderColor = "var(--app-input-border, var(--vscode-input-border, rgba(212, 175, 55, 0.25)))";
              }}
            >
              Revert
            </button>
          </div>
        ))}
      </div>

      {/* 聚合汇总底栏 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "6px 12px",
          background: "transparent",
          userSelect: "none",
        }}
      >
        {/* 左侧：文件图标 + 变更数量 + SVG 折叠展开箭头 */}
        <button className="cds-inline-btn"
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "7px",
            cursor: "pointer",
            background: "transparent",
            border: "none",
            padding: 0,
            color: "var(--app-primary-foreground, var(--vscode-foreground))",
            fontSize: "12px",
            fontWeight: 500,
            fontFamily: "inherit",
          }}
        >
          {/* 小文件图标 */}
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            stroke="var(--vscode-descriptionForeground, currentColor)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 1H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V6l-5-5z" />
            <path d="M9 1v5h5" />
          </svg>

          <span className="cds-num-tabular">{countLabel}</span>

          {/* 折叠/展开 SVG 指示箭头 */}
          <svg
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            stroke="var(--vscode-descriptionForeground, currentColor)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{
              marginLeft: "2px",
              transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 0.16s ease",
            }}
          >
            <polyline points="4 6 8 10 12 6" />
          </svg>
        </button>

        {/* 右侧：Undo / Redo + Reject all 与 Accept all 操作按钮 */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {canUndo && (
            <button className="cds-inline-btn"
              type="button"
              disabled={isSessionBusy}
              onClick={handleUndoReview}
              title={isSessionBusy ? "AI 正在执行修改，请等待本轮完成后再撤销" : "撤销上次保留或撤回操作"}
              style={{
                background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, transparent))",
                border: "none",
                color: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground, var(--app-secondary-foreground, var(--vscode-descriptionForeground))))",
                fontSize: "12px",
                fontWeight: 500,
                cursor: isSessionBusy ? "not-allowed" : "pointer",
                opacity: isSessionBusy ? 0.5 : 1,
                padding: "4px 8px",
                borderRadius: "6px",
              }}
            >
              ↩ 撤销
            </button>
          )}
          {canRedo && (
            <button className="cds-inline-btn"
              type="button"
              disabled={isSessionBusy}
              onClick={handleRedoReview}
              title={isSessionBusy ? "AI 正在执行修改，请等待本轮完成后再重做" : "重做上次被撤销的操作"}
              style={{
                background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, transparent))",
                border: "none",
                color: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground, var(--app-secondary-foreground, var(--vscode-descriptionForeground))))",
                fontSize: "12px",
                fontWeight: 500,
                cursor: isSessionBusy ? "not-allowed" : "pointer",
                opacity: isSessionBusy ? 0.5 : 1,
                padding: "4px 8px",
                borderRadius: "6px",
              }}
            >
              ↪ 重做
            </button>
          )}
          <button
            type="button"
            disabled={reviewActionsLocked}
            onClick={handleRejectAll}
            title={reviewActionsLocked ? "AI 正在执行修改，请等待本轮完成后再撤回" : undefined}
            style={{
              background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, transparent))",
              border: "none",
              color: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground, var(--app-secondary-foreground, var(--vscode-descriptionForeground))))",
              fontSize: "12px",
              fontWeight: 500,
              cursor: reviewActionsLocked ? "not-allowed" : "pointer",
              opacity: reviewActionsLocked ? 0.5 : 1,
              padding: "4px 10px",
              borderRadius: "6px",
              transition: "background 0.15s ease, color 0.15s ease",
            }}
            onMouseEnter={(e) => {
              if (!reviewActionsLocked) e.currentTarget.style.background = "var(--app-secondary-button-hover-background, var(--vscode-button-secondaryHoverBackground, rgba(128,128,128,0.16)))";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, transparent))";
            }}
          >
            Reject all
          </button>

          <button
            type="button"
            disabled={reviewActionsLocked}
            onClick={handleAcceptAll}
            title={reviewActionsLocked ? "AI 正在执行修改，请等待本轮完成后再保留" : undefined}
            style={{
              background: "var(--app-button-background, var(--vscode-button-background, var(--brand, #c6613f)))",
              border: "none",
              color: "var(--app-button-foreground, var(--vscode-button-foreground, #ffffff))",
              fontSize: "12px",
              fontWeight: 600,
              cursor: reviewActionsLocked ? "not-allowed" : "pointer",
              opacity: reviewActionsLocked ? 0.5 : 1,
              padding: "4px 12px",
              borderRadius: "6px",
              transition: "background 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--app-button-hover-background, var(--vscode-button-hoverBackground, var(--cds-clay-hover, #cc5a36)))";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "var(--app-button-background, var(--vscode-button-background, var(--brand, #c6613f)))";
            }}
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}

export default FilesWithChangesBar;
