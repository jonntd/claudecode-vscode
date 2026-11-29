/**
 * recovered-registerAuthCommands.test —— 语义钉死:registerAuthCommands(原 MIt
 * @5277827,pretty 271629-271632)及其依赖簇 DIt/S8n/C8n/k8n/v8/VC。
 *
 * 期望行为逐字对齐原版:
 *   - 默认(gatewaySignInOffered 缺省 = false):login 用 C8n("Switch account"),
 *     logout 用 k8n("Sign out");各带 `${id}-alias` 的 filterOnly 斜杠别名
 *   - gatewaySignInOffered=true 且登录入口不可用(v8=false,如 skipLogin)
 *     → login 换 S8n("Sign in to Cloud gateway");此时 VC=false → logout 不注册
 *   - login 注册条件 = v8(auth) || gatewaySignInOffered;条件为假时连同已注册的
 *     主命令与别名一并注销(DIt 先注销再 return)
 *   - logout 注册条件 = VC(auth);假时同样注销已注册的两条
 *   - 别名仅当命令不在宣告列表(hA 假)时注册;宣告列表已含该命令名 → 不注册,
 *     且已注册的别名被注销(!a && l → unregisterAction)
 *   - C8n↔S8n 切换(label 变化)→ 注销旧两条再以新 label 重注册
 *   - DIt 幂等:label 未变且别名状态一致 → 零调用(register/unregister 均不发)
 *   - 调用点 handler 身份:login/login-alias → showLogin;logout/logout-alias → signOut
 *   - 文案钉死:x8n/w8n(C8n/k8n description)、S8n 三字段、别名 label "/login"、"/logout"
 *   - 谓词:VC(null)=true、VC({authMethod:"3p"})=false、VC({skipLogin:true})=false;
 *     v8({skipLogin:true,organizationSignIn:true})=true、v8({skipLogin:true})=false
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import {
  registerAuthCommands,
  DIt,
  C8n,
  S8n,
  k8n,
  v8,
  VC,
  type AuthCommandAction,
  type AuthCommandRegistry,
} from "../components/recovered/registerAuthCommands";

/** 最小 mock 注册表(对齐原 commandRegistry:同 id 覆盖、查全 section、按需删 handler) */
function makeRegistry(): {
  reg: AuthCommandRegistry;
  ids: () => string[];
  actions: () => Map<string, AuthCommandAction>;
  handlers: Map<string, () => void>;
  calls: string[];
} {
  const sections = new Map<string, AuthCommandAction[]>();
  const handlers = new Map<string, () => void>();
  const calls: string[] = [];
  const reg: AuthCommandRegistry = {
    getCommand(id) {
      for (const list of sections.values()) {
        const c = list.find((x) => x.id === id);
        if (c) return c;
      }
      return undefined;
    },
    registerAction(action, group, handler) {
      calls.push(`register:${action.id}@${group}`);
      const list = sections.get(group) ?? [];
      const i = list.findIndex((x) => x.id === action.id);
      if (i !== -1) list[i] = action;
      else list.push(action);
      sections.set(group, list);
      handlers.set(action.id, handler);
    },
    unregisterAction(id) {
      calls.push(`unregister:${id}`);
      for (const list of sections.values()) {
        const i = list.findIndex((x) => x.id === id);
        if (i !== -1) {
          list.splice(i, 1);
          break;
        }
      }
      if (![...sections.values()].some((l) => l.some((x) => x.id === id))) handlers.delete(id);
    },
  };
  const ids = () =>
    [...sections.values()].flatMap((l) => l.map((x) => x.id)).sort();
  const actions = () => {
    const m = new Map<string, AuthCommandAction>();
    for (const list of sections.values()) for (const a of list) m.set(a.id, a);
    return m;
  };
  return { reg, ids, actions, handlers, calls };
}

describe("registerAuthCommands(原 MIt)", () => {
  test("默认:login=Switch account + logout=Sign out,各带 filterOnly 别名,handler 身份正确", () => {
    const { reg, ids, actions, handlers } = makeRegistry();
    const showLogin = () => {};
    const signOut = () => {};
    registerAuthCommands(reg, null, [], { showLogin, signOut });
    assert.deepEqual(ids().sort(), ["login", "login-alias", "logout", "logout-alias"]);
    const acts = actions();
    assert.deepEqual(acts.get("login"), {
      id: "login",
      label: "Switch account",
      description: "Log in with a different account",
    });
    assert.deepEqual(acts.get("login-alias"), {
      id: "login-alias",
      label: "/login",
      description: "Log in with a different account",
      filterOnly: true,
    });
    assert.deepEqual(acts.get("logout"), {
      id: "logout",
      label: "Sign out",
      description: "Sign out of Claude on this computer",
    });
    assert.deepEqual(acts.get("logout-alias"), {
      id: "logout-alias",
      label: "/logout",
      description: "Sign out of Claude on this computer",
      filterOnly: true,
    });
    assert.equal(handlers.get("login"), showLogin);
    assert.equal(handlers.get("login-alias"), showLogin);
    assert.equal(handlers.get("logout"), signOut);
    assert.equal(handlers.get("logout-alias"), signOut);
  });

  test("gatewaySignInOffered=true 且 v8=false(skipLogin)→ login 换 S8n,logout 不注册", () => {
    const { reg, ids, actions } = makeRegistry();
    registerAuthCommands(
      reg,
      { skipLogin: true },
      [],
      { showLogin: () => {}, signOut: () => {} },
      true,
    );
    assert.deepEqual(ids().sort(), ["login", "login-alias"]);
    assert.equal(actions().get("login")?.label, "Sign in to Cloud gateway");
    assert.equal(actions().get("login")?.description, "Sign in to the gateway in your settings");
  });

  test("skipLogin 且无网关供签 → login/logout 全部注销(已注册的也被清空)", () => {
    const { reg, ids } = makeRegistry();
    const handlers = { showLogin: () => {}, signOut: () => {} };
    registerAuthCommands(reg, null, [], handlers); // 先注册满 4 条
    assert.equal(ids().length, 4);
    registerAuthCommands(reg, { skipLogin: true }, [], handlers); // gateway=false
    assert.deepEqual(ids(), []);
  });

  test("宣告列表含命令名 → 不注册别名,且旧别名被注销;3p 时不注册 logout", () => {
    const { reg, ids } = makeRegistry();
    const handlers = { showLogin: () => {}, signOut: () => {} };
    // 第一轮:无宣告 → 4 条(含别名)
    registerAuthCommands(reg, null, [], handlers);
    assert.equal(ids().length, 4);
    // 第二轮:宣告含 login(含 alias 命中 hA)→ login-alias 被注销;logout 别名仍在
    registerAuthCommands(
      reg,
      null,
      [{ name: "login", aliases: ["log in"] }],
      handlers,
    );
    assert.deepEqual(ids().sort(), ["logout", "logout-alias", "login"].sort());
  });

  test("organizationSignIn=true → v8 真,login 注册;authMethod=3p → VC 假,logout 不注册", () => {
    const { reg, ids } = makeRegistry();
    const handlers = { showLogin: () => {}, signOut: () => {} };
    registerAuthCommands(reg, { skipLogin: true, organizationSignIn: true }, [], handlers);
    assert.deepEqual(ids().sort(), ["login", "login-alias"]);
    const { reg: reg2, ids: ids2 } = makeRegistry();
    registerAuthCommands(reg2, { authMethod: "3p" }, [], handlers);
    assert.deepEqual(ids2(), []);
  });

  test("C8n→S8n label 切换:注销旧两条后以新 label 重注册", () => {
    const { reg, ids, actions } = makeRegistry();
    const handlers = { showLogin: () => {}, signOut: () => {} };
    registerAuthCommands(reg, null, [], handlers);
    assert.equal(actions().get("login")?.label, "Switch account");
    registerAuthCommands(reg, { skipLogin: true }, [], handlers, true);
    assert.deepEqual(ids().sort(), ["login", "login-alias"]);
    assert.equal(actions().get("login")?.label, "Sign in to Cloud gateway");
    assert.equal(actions().get("login-alias")?.label, "/login");
  });

  test("常量文案钉死(原 x8n/w8n/S8n 字面量)", () => {
    assert.equal(C8n.id, "login");
    assert.equal(C8n.label, "Switch account");
    assert.equal(C8n.description, "Log in with a different account");
    assert.equal(S8n.id, "login");
    assert.equal(S8n.label, "Sign in to Cloud gateway");
    assert.equal(S8n.description, "Sign in to the gateway in your settings");
    assert.equal(k8n.id, "logout");
    assert.equal(k8n.label, "Sign out");
    assert.equal(k8n.description, "Sign out of Claude on this computer");
  });

  test("谓词 VC/v8(null/undefined 宽松读取)", () => {
    assert.equal(VC(null), true);
    assert.equal(VC(undefined), true);
    assert.equal(VC({ authMethod: "3p" }), false);
    assert.equal(VC({ authMethod: "claude" }), true);
    assert.equal(VC({ skipLogin: true }), false);
    assert.equal(v8(null), true);
    assert.equal(v8({ skipLogin: true }), false);
    assert.equal(v8({ skipLogin: true, organizationSignIn: true }), true);
    assert.equal(v8({ authMethod: "3p", organizationSignIn: true }), true);
  });
});

describe("DIt(原 @5277373)细粒度", () => {
  test("label 未变且别名一致 → 零调用(幂等);n=false → 只注销", () => {
    const { reg, ids, calls } = makeRegistry();
    const h = () => {};
    DIt(reg, C8n, true, [], h);
    assert.deepEqual(calls, ["register:login@Settings", "register:login-alias@Settings"]);
    DIt(reg, C8n, true, [], h); // s.label === t.label;别名已在 → 无任何调用
    assert.equal(calls.length, 2);
    DIt(reg, C8n, false, [], h); // !n → 先注销两条再 return
    assert.deepEqual(calls, [
      "register:login@Settings",
      "register:login-alias@Settings",
      "unregister:login",
      "unregister:login-alias",
    ]);
    assert.deepEqual(ids(), []);
  });

  test("label 变化 → 注销两条 + 重注册主命令;alias 重挂", () => {
    const { reg, ids, actions, calls } = makeRegistry();
    const h = () => {};
    DIt(reg, C8n, true, [], h);
    DIt(reg, S8n, true, [], h);
    assert.deepEqual(ids().sort(), ["login", "login-alias"]);
    assert.equal(actions().get("login")?.label, "Sign in to Cloud gateway");
    assert.deepEqual(calls.slice(-4), [
      "unregister:login",
      "unregister:login-alias",
      "register:login@Settings",
      "register:login-alias@Settings",
    ]);
  });
});
