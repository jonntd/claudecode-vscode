/**
 * recovered-McpRemoveControl.test —— 语义钉死:McpRemoveControl(原 yDt @282970-282984)
 * 及顺带转写的 McpRemoveButton(原 $W @282934-282969)。
 *
 * 原版逐条钉住(restored/webview/index.pretty.js):
 *   1. yDt scope 白名单 IRn @282931:仅 local/user/project 渲染,其余(含未知范围)返回 null。
 *   2. $W 初始态:单个按钮,className `actionButton_IHCQeQ dangerButton_IHCQeQ`,
 *      文案 label(默认 "Remove"),disabled 透传(@282945-282950)。
 *   3. $W 确认态:div.confirmRemoveRow = span.confirmRemoveText(confirmText)
 *      + 确认按钮(danger 类,onClick 直传 onRemove —— 事件实参穿透,disabled 用 disabled prop,
 *        文案 removing ? busyLabel : confirmLabel)+ Cancel(actionButton 类,回退初始态)
 *      (@282951-282968)。
 *   4. yDt 确认文案:`Remove ${Lt(serverName)} from ${scope} config?` —— serverName 经
 *      Lt/KWt @178733 bidi 清洗(\u200F 等 → 字面 \uXXXX 转义);scope 原样插入(@282979)。
 *   5. onRemove 闭包补参:onRemove: () => o(e, t)(@282982)。
 *   6. 确认点击不回退 confirming 状态(原 onClick: i 直传,无 setConfirming(false))——
 *      与 build 版(index.js@243250-243252 先 setConfirming(false))刻意不同,按锚点钉死。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";

import "./setup";
import { McpRemoveButton, McpRemoveControl } from "../components/recovered/McpRemoveControl";

/** React 18 act 需要显式声明测试环境 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 挂载句柄 */
type Mount = {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
  /** 按文案找按钮 */
  button: (text: string) => HTMLButtonElement;
};

function mount(element: ReactElement): Mount {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  return {
    root,
    container,
    button: (text: string) =>
      Array.from(container.querySelectorAll("button")).find(
        (b) => b.textContent === text,
      ) as HTMLButtonElement,
  };
}

function unmount(m: Mount): void {
  act(() => {
    m.root.unmount();
  });
  m.container.remove();
}

function click(m: Mount, button: HTMLButtonElement): void {
  act(() => {
    button.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }),
    );
  });
}

const noop = (): void => {};

test("scope 白名单:local/user/project 渲染,其余范围返回 null(IRn @282931)", () => {
  for (const scope of ["local", "user", "project"]) {
    const m = mount(
      createElement(McpRemoveControl, {
        serverName: "api",
        scope,
        disabled: false,
        removing: false,
        onRemove: noop,
      }),
    );
    assert.notEqual(m.container.querySelector("button"), null, `scope=${scope} 应渲染`);
    unmount(m);
  }
  for (const scope of ["workspace", "", "agent", "global"]) {
    const m = mount(
      createElement(McpRemoveControl, {
        serverName: "api",
        scope,
        disabled: false,
        removing: false,
        onRemove: noop,
      }),
    );
    assert.equal(m.container.children.length, 0, `scope=${scope} 应返回 null`);
    unmount(m);
  }
});

test("初始态:单个 danger 按钮,文案 Remove,disabled 透传($W @282945-282950)", () => {
  const m = mount(
    createElement(McpRemoveControl, {
      serverName: "api",
      scope: "local",
      disabled: true,
      removing: false,
      onRemove: noop,
    }),
  );
  const buttons = m.container.querySelectorAll("button");
  assert.equal(buttons.length, 1);
  const b = buttons[0]!;
  assert.equal(b.textContent, "Remove");
  assert.equal(b.className, "actionButton_IHCQeQ dangerButton_IHCQeQ");
  assert.equal(b.disabled, true);
  unmount(m);
});

test("点击 Remove → confirmRemoveRow:文案 + Confirm remove + Cancel($W @282951-282968)", () => {
  const m = mount(
    createElement(McpRemoveControl, {
      serverName: "api",
      scope: "user",
      disabled: false,
      removing: false,
      onRemove: noop,
    }),
  );
  click(m, m.button("Remove"));
  const row = m.container.querySelector("div")!;
  assert.equal(row.className, "confirmRemoveRow_IHCQeQ");
  const span = row.querySelector("span")!;
  assert.equal(span.className, "confirmRemoveText_IHCQeQ");
  assert.equal(span.textContent, "Remove api from user config?");
  const confirm = m.button("Confirm remove");
  assert.equal(confirm.className, "actionButton_IHCQeQ dangerButton_IHCQeQ");
  assert.equal(confirm.disabled, false);
  const cancel = m.button("Cancel");
  assert.equal(cancel.className, "actionButton_IHCQeQ");
  assert.equal(cancel.disabled, false);
  unmount(m);
});

test("serverName bidi 清洗:\\u200F → 字面 \\u200F 转义序列(Lt/KWt @178733)", () => {
  const m = mount(
    createElement(McpRemoveControl, {
      serverName: "srv\u200Fname",
      scope: "local",
      disabled: false,
      removing: false,
      onRemove: noop,
    }),
  );
  click(m, m.button("Remove"));
  const span = m.container.querySelector("span")!;
  assert.equal(span.textContent, "Remove srv\\u200Fname from local config?");
  unmount(m);
});

test("确认点击:onRemove(serverName, scope) 两参回调(yDt 闭包补参 @282982)", () => {
  const calls: Array<[string, string]> = [];
  const m = mount(
    createElement(McpRemoveControl, {
      serverName: "api",
      scope: "project",
      disabled: false,
      removing: false,
      onRemove: (name: string, scope: string) => {
        calls.push([name, scope]);
      },
    }),
  );
  click(m, m.button("Remove"));
  click(m, m.button("Confirm remove"));
  assert.deepEqual(calls, [["api", "project"]]);
  unmount(m);
});

test("确认点击不回退 confirming 状态(pretty.js 语义;区别于 build 版 @243250-243252)", () => {
  const m = mount(
    createElement(McpRemoveControl, {
      serverName: "api",
      scope: "local",
      disabled: false,
      removing: false,
      onRemove: noop,
    }),
  );
  click(m, m.button("Remove"));
  click(m, m.button("Confirm remove"));
  assert.notEqual(m.container.querySelector("div.confirmRemoveRow_IHCQeQ"), null);
  unmount(m);
});

test("Cancel 回退初始态($W @282963)", () => {
  const m = mount(
    createElement(McpRemoveControl, {
      serverName: "api",
      scope: "local",
      disabled: false,
      removing: false,
      onRemove: noop,
    }),
  );
  click(m, m.button("Remove"));
  click(m, m.button("Cancel"));
  const buttons = m.container.querySelectorAll("button");
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0]!.textContent, "Remove");
  unmount(m);
});

test("removing=true → 确认按钮文案 Removing… 但不禁用;disabled=true 才禁用(含 Cancel)", () => {
  const m = mount(
    createElement(McpRemoveControl, {
      serverName: "api",
      scope: "local",
      disabled: false,
      removing: true,
      onRemove: noop,
    }),
  );
  click(m, m.button("Remove"));
  const confirm = m.button("Removing…");
  assert.notEqual(confirm, undefined);
  assert.equal(confirm.disabled, false, "removing 不作为 disabled 来源(原 disabled: t)");
  unmount(m);

  const m2 = mount(
    createElement(McpRemoveControl, {
      serverName: "api",
      scope: "local",
      disabled: true,
      removing: true,
      onRemove: noop,
    }),
  );
  const initial = m2.container.querySelector("button")!;
  assert.equal(initial.disabled, true);
  unmount(m2);
});

test("McpRemoveButton label 覆写:Delete / Confirm delete / Deleting…($W 默认值可换;插件键调用点 @285777 形态)", () => {
  const m = mount(
    createElement(McpRemoveButton, {
      confirmText: "Delete key-1? This cannot be undone.",
      disabled: false,
      removing: false,
      onRemove: noop,
      label: "Delete",
      confirmLabel: "Confirm delete",
      busyLabel: "Deleting…",
    }),
  );
  assert.notEqual(m.button("Delete"), undefined);
  click(m, m.button("Delete"));
  assert.notEqual(m.button("Confirm delete"), undefined);
  unmount(m);
});

test("确认按钮 onClick 直传 onRemove:事件实参穿透(原 onClick: i,非箭头包装)", () => {
  let argCount = -1;
  const m = mount(
    createElement(McpRemoveButton, {
      confirmText: "Remove api from local config?",
      disabled: false,
      removing: false,
      onRemove: (...args: unknown[]) => {
        argCount = args.length;
      },
    }),
  );
  click(m, m.button("Remove"));
  click(m, m.button("Confirm remove"));
  assert.equal(argCount, 1, "React 事件对象直传(1 个实参),非 0 参包装");
  unmount(m);
});
