/**
 * anchorFs —— anchor 沙箱 FS 层的编排与平台协商（原始模块 `fRe` 的核心：
 * `aA`（anchorOver）/ `Q3t`（holdThroughPath）/ `_9`（openTreeAnchor）/
 * `h6t`（openTreeAnchorAtName）/ `_6t`（checkAnchoring）/ `y6t` / `tRe`/`n6t`）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [30955-30970]  Q3t（holdThroughPath：经 openDir/openDirToPass 逐段下降）
 *   - [30972-31333]  aA（anchorOver：树锚的全部操作面 —— mkdirp/create/
 *                    createSynced/createAndOpen/link/rename/placeCreated/
 *                    symlink/readlink/unlink/rmdir/list/removeTree/lstat/open/
 *                    anchorBeneath/holdOutside/moveOut/moveIn/linkIn/
 *                    placeCreatedIn/statIn/openIn/unlinkIn/close + dispose）
 *   - [31335-31347]  eRe/e6t/iRe（列表名过滤）
 *   - [31399-31411]  tRe（handle/路径身份对拍）、n6t（/proc/self/fd 身份对拍）
 *   - [31725-31727]  h6t（openTreeAnchorAtName）
 *   - [31728-31796]  _9（openTreeAnchor：windows/linux+wsl/macos/unknown 分发）
 *   - [31798-31813]  g6t/_6t/y6t（checkAnchoring 探测）
 *
 * 依赖注入说明：
 *   - 三平台后端 import 自 anchorFsWin/anchorFsLinux/anchorFsDarwin（无环）；
 *   - `We`（ENOENT 判定）/`ge`（错误码）经 pathSafety 的 getErrorCodeFromUnknown；
 *   - 日志（`to`）经 anchorLog。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Q3t → holdThroughPath          aA  → anchorOver
 *   eRe → filterNames              e6t → filterNamesBytes
 *   iRe → isPlainListedName        sp  → validateHeldLeafName（types）
 *   tRe → identityMatches          n6t → procfdIdentityMatches
 *   h6t → openTreeAnchorAtName     _9  → openTreeAnchor
 *   g6t → getUnavailableReason（types） _6t → checkAnchoring
 *   y6t → probeAnchor
 *   aA 内部（变量名对齐原文）：
 *   l → sep   c/u/d/p/f/m → 根/持有点闭包   _ → rootClose   S → heldByProxy
 *   E → holdOutside   C → proxyHeld   A → closeDirOf   w → descendWithMkdir
 *   R → assertOpen    T → listDir     x → descend      k → withLeafDirs
 *   P → pairedOp      D → checkOutcome F → recheckDirs  K → statOfDir
 *   q → compareDirs   te → compareToBase（未消费）  W → noopCheck
 *   G → rootCheck（null）  H → directoryMovedPlan（null）  z → directoryMovedError
 *   J → cleanupAfterMove（no-op）  N → assertNotMoved  B → unlinkIfSame
 *   X → createAt     ue → linkOp    he → linkInOp    Ue → renameOp
 *   Ee → perform     v → renameNoReplace 别名（i 解构）  h/b → renameNoReplace/
 *       renameInNoReplace 解构
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 错误串："anchored path must be relative, of plain segments"、
 *     "held directory is closed"、"held directory belongs to another anchor"、
 *     "tree anchor is closed"、"another file has the name"、
 *     "the root is not in its place"、"the file is not at its name"、
 *     "directory too large to remove: too many entries"、
 *     "directory too deep to remove"
 *   - outcome 记录："undone"/"not_undone"（reporter 已编译为 void 0）
 *   - 返回对象字段：backend/realRoot/createsInHeldDirectory/heldCreateRefusal/
 *     checksCreatedFiles + 操作面；后端名："win32_handle"/"linux_procfd"/
 *     "darwin_at"
 *   - 不可用原因见 anchorFsTypes.ANCHOR_UNAVAILABLE_REASONS
 */

import { getErrorCodeFromUnknown as ge } from "../core/pathSafety";
import {
  anchoredOpError,
  AnchorHostEnv,
  AnchorOps,
  AnchorBigIntStats,
  defaultHostEnv,
  DIR_OPEN_FLAGS,
  HeldDirectory,
  limitConcurrency,
  mapParentError,
  REMOVE_TREE_CONCURRENCY,
  REMOVE_TREE_ENTRY_BUDGET,
  REMOVE_TREE_MAX_DEPTH,
  REMOVE_TREE_RMDIR_RETRIES,
  REMOVE_TREE_STOPPED,
  rejectOCreate,
  SAME_FOUND,
  sameFileIdentity,
  splitAnchoredPath,
  splitDirsAndLeaf,
  TreeAnchorRoot,
  validateHeldLeafName,
  WinCreateAndOpenHandle,
  WinReadHandle,
  anchorLog,
} from "./anchorFsTypes";
import { bringUpWin32HandleBackend, getNtdllBackend } from "./anchorFsWin";
import { createLinuxProcfdBackend } from "./anchorFsLinux";
import { createDarwinAtBackend, darwinNoFollowAnyEnforced, loadDarwinAt } from "./anchorFsDarwin";

// ============================================================================
// Q3t（@30955-30970）：holdThroughPath
// ============================================================================

/**
 * `Q3t`（@30955-30970）：从持有目录出发逐段下降打开（越界段优先
 * openDirToPass），返回最深持有目录或 null。
 */
async function holdThroughPath<Dir, HeldDir = Dir>(
  ops: AnchorOps<Dir, HeldDir>,
  env: AnchorHostEnv,
  start: HeldDirectory<HeldDir>,
  segments: string[],
  dontReparse: boolean,
): Promise<HeldDirectory<HeldDir> | null> {
  let current: Dir | null = null;
  try {
    for (let [index, segment] of segments.entries()) {
      let base = current ?? ops.getHeldDir(start);
      let next =
        index < segments.length - 1 && ops.openDirToPass !== void 0
          ? await ops.openDirToPass(base, segment, dontReparse)
          : await ops.openDir(base, segment, dontReparse);
      if (current !== null) await ops.closeDir(current);
      current = next;
    }
  } catch {
    if (current !== null) await ops.closeDir(current);
    return null;
  } finally {
    await start.close();
  }
  return current === null ? null : ops.holdOpenedDir(current, env.path.join(start.realPath, ...segments));
}

// ============================================================================
// aA（@30972-31333）：anchorOver
// ============================================================================

/** list 选项（T 的 bound 面）。 */
type ListBound = number | { first: number };

/** 身份检查结果（q/F 的 found 面）。 */
type CheckResult = { found: "missing" } | { found: "replaced"; differs?: "device" | "inode" } | { found: "check_failed"; checkError: unknown } | { found: "same" };

/** directoryMoved 的上下文。 */
interface MovedContext {
  found: string;
  differs?: "device" | "inode";
  side: "destination";
  rel: string;
}

/**
 * `aA`（@30972-31333）：把后端 ops 包装成树锚操作面。参数与原文对齐：
 * backend 名、env、根（stat/close）、根目录句柄、realRoot、ops、前缀 dirs、
 * directoryCheck。
 */
export function anchorOver<Dir, HeldDir = Dir>(
  backend: string,
  env: AnchorHostEnv,
  root: TreeAnchorRoot,
  rootDir: Dir,
  realRoot: string,
  ops: AnchorOps<Dir, HeldDir>,
  prefixDirs: string[] = [],
  directoryCheck: unknown,
): AnchorTreeAnchor<Dir, HeldDir> {
  let { sep } = env.path;
  let rootClosePromise: Promise<void> | undefined = void 0;
  let renameNoReplaceOp = ops.renameNoReplace;
  let renameInNoReplaceOp = ops.renameInNoReplace;
  let heldByProxy = new WeakMap<object, HeldDirectory<HeldDir>>();

  let rootClose = (): Promise<void> => (rootClosePromise ??= root.close());

  let assertOpen = (): void => {
    if (rootClosePromise !== null) throw Error("tree anchor is closed");
  };

  let closeDirOf = (dir: Dir): Promise<void> => (dir === rootDir ? Promise.resolve() : ops.closeDir(dir));

  let descendWithMkdir = async (dir: Dir, name: string, mode: number | null, dirs: string[]): Promise<Dir> => {
    try {
      return await ops.openDir(dir, name);
    } catch (error) {
      if (mode === null || !isEnoent(error)) throw mapParentError(error);
      if (
        await ops
          .mkdir(dir, name, mode)
          .then(
            () => true,
            (mkdirError) => {
              if (ge(mkdirError) !== "EEXIST") throw mkdirError;
              return false;
            },
          )
      )
        await assertNotMoved("mkdir", { to: { dir, dirs } }, () => ops.rmdir(dir, name));
      return ops.openDir(dir, name).catch((openError) => {
        throw mapParentError(openError);
      });
    }
  };

  // —— 持有目录代理（E/C @30985-31006）——
  let holdOutside = async (realPath: string, relative: string, dontReparse = false): Promise<HeldProxy<HeldDir> | null> => {
    let segments = relative === "" ? [] : splitAnchoredPath(relative, sep);
    let held = (await ops.hold?.(realPath)) ?? null;
    let descended = held === null || segments.length === 0 ? held : await holdThroughPath(ops, env, held, segments, dontReparse);
    if (descended === null) return null;
    let closePromise: Promise<void> | null = null;
    let closeOnce = () => (closePromise ??= descended.close());
    let proxy: HeldProxy<HeldDir> = {
      realPath: descended.realPath,
      get closed() {
        return closePromise !== null;
      },
      stat: async () => {
        if (closePromise !== null) throw Error("held directory is closed");
        return descended.stat();
      },
      close: closeOnce,
      [Symbol.asyncDispose]: closeOnce,
    };
    heldByProxy.set(proxy, descended);
    return proxy;
  };

  let proxyHeld = (proxy: HeldProxy<HeldDir>): HeldDirectory<HeldDir> => {
    let held = heldByProxy.get(proxy);
    if (held === void 0) throw Error("held directory belongs to another anchor");
    if (proxy.closed) throw Error("held directory is closed");
    return held;
  };

  // —— 下降（x/k/P @31028-31040）——
  let descend = async (segments: string[], mkdirMode: number | null): Promise<Dir> => {
    assertOpen();
    let current = rootDir;
    try {
      for (let [index, segment] of segments.entries()) {
        assertOpen();
        let next = await descendWithMkdir(current, segment, mkdirMode, segments.slice(0, index));
        await closeDirOf(current);
        current = next;
      }
      return current;
    } catch (error) {
      throw (await closeDirOf(current), error);
    }
  };

  let withLeafDirs = async <R>(pathText: string, run: (dir: Dir, leaf: string, dirs: string[]) => Promise<R> | R): Promise<R> => {
    let { dirs, leaf } = splitDirsAndLeaf(pathText, sep);
    let dir = await descend(dirs, null);
    try {
      assertOpen();
      return await run(dir, leaf, dirs);
    } finally {
      await closeDirOf(dir);
    }
  };

  let pairedOp = async <R>(
    fromPath: string,
    toPath: string,
    run: (from: { dir: Dir; leaf: string; dirs: string[] }, to: { dir: Dir; leaf: string; dirs: string[] }) => Promise<R> | R,
  ): Promise<R> => {
    let toSplit = splitDirsAndLeaf(toPath, sep);
    return splitDirsAndLeaf(fromPath, sep).dirs.join("/") === toSplit.dirs.join("/")
      ? withLeafDirs(fromPath, (dir, leaf, dirs) => run({ dir, leaf, dirs }, { dir, leaf: toSplit.leaf, dirs }))
      : withLeafDirs(fromPath, (dir, leaf, dirs) =>
          withLeafDirs(toPath, (toDir, toLeaf, toDirs) => run({ dir, leaf, dirs }, { dir: toDir, leaf: toLeaf, dirs: toDirs })),
        );
  };

  // —— 身份检查（D/F/K/q/te/W @31041-31053）——
  let checkOutcome = (error: unknown): CheckResult =>
    isEnoent(error)
      ? { found: "missing" }
      : ge(error) === "WORKING_PARENT_NOT_DIRECTORY"
        ? { found: "replaced" }
        : { found: "check_failed", checkError: error };

  let recheckDirs = async <R>(dirs: string[], run: (dir: Dir) => Promise<R> | R): Promise<CheckResult | R> => {
    let descended = await descend(dirs, null).then((dir) => ({ now: dir }), checkOutcome);
    if (!("now" in descended)) return descended as CheckResult;
    try {
      return await run(descended.now);
    } catch (error) {
      return checkOutcome(error);
    } finally {
      await closeDirOf(descended.now).catch(() => {});
    }
  };

  let statOfDir = (dir: Dir) => ops.holdOpenedDir(dir, "").stat();

  let compareDirs = (a: AnchorBigIntStats, b: AnchorBigIntStats): CheckResult =>
    a.dev !== b.dev
      ? { found: "replaced", differs: "device" }
      : a.ino !== b.ino
        ? { found: "replaced", differs: "inode" }
        : SAME_FOUND;

  let noopCheck = async ({ dir }: { dir: Dir; dirs?: string[] }): Promise<CheckResult> => SAME_FOUND;

  let compareAncestry = async ({ dir, dirs }: { dir: Dir; dirs: string[] }): Promise<CheckResult> =>
    dirs.length === 0 ? SAME_FOUND : ((await recheckDirs(dirs, async (base) => compareDirs(await statOfDir(dir), await statOfDir(base)))) as CheckResult);

  // —— directoryMoved 计划/报错（G/H/z/J/N @31050-31067）——
  // G（rootCheck）在产物中恒为 null；以断言保持 union 类型避免流收窄
  let rootCheck = null as (() => Promise<boolean>) | null;

  let directoryMovedPlan = async ({ to, from }: { to?: unknown; from?: unknown }): Promise<null> => null;

  let directoryMovedError = (operation: string, context: MovedContext, undone: boolean): Error & { code: "WORKING_DIRECTORY_MOVED" | "WORKING_DIRECTORY_MOVED_UNDONE" } => {
    try {
      // 原始 reporter 已编译为 `(void 0)?.(...)`；保留调用位
      let report = void 0 as unknown as ((record: Record<string, unknown>) => void) | undefined;
      report?.({ operation, ...context, outcome: undone ? "undone" : "not_undone" });
    } catch (error) {
      anchorLog.logError(error);
    }
    return anchoredOpError(undone ? "WORKING_DIRECTORY_MOVED_UNDONE" : "WORKING_DIRECTORY_MOVED") as Error & {
      code: "WORKING_DIRECTORY_MOVED" | "WORKING_DIRECTORY_MOVED_UNDONE";
    };
  };

  let cleanupAfterMove = async (context: unknown): Promise<void> => {
    return;
  };

  let assertNotMoved = async (operation: string, context: Record<string, unknown>, undo?: (side: string) => Promise<unknown>): Promise<void> => {
    let plan = await directoryMovedPlan(context);
    if (plan === null) return;
    throw directoryMovedError(
      operation,
      plan as unknown as MovedContext,
      undo !== void 0 &&
        (await undo((plan as unknown as { side: string }).side).then(
          () => true,
          () => false,
        )),
    );
  };

  let unlinkIfSame = async (where: { dir: Dir; leaf: string; dirs?: string[] }, identity: () => Promise<AnchorBigIntStats>): Promise<void> => {
    if (!sameFileIdentity(await ops.lstat(where.dir, where.leaf), await identity())) throw Error("another file has the name");
    await ops.unlink(where.dir, where.leaf);
  };

  // —— create（X @31068-31088；vr 在原始中定义而未调用，忠实保留）——
  let createAt = (pathText: string, content: Buffer, mode: number, writeThrough: boolean, owner?: OwnerChangeLike) =>
    withLeafDirs(pathText, async (dir, leaf, dirs) => {
      let movedContext: MovedContext | null = null;
      let didCheck = false;
      let verifyIdentity = async (identity: AnchorBigIntStats | null): Promise<void> => {
        let matches = async (candidate: Dir): Promise<boolean> => identity !== null && sameFileIdentity(identity, await ops.lstat(candidate, leaf));
        if (rootCheck !== null && !(await rootCheck())) {
          movedContext = { found: "replaced", side: "destination", rel: dirs.join("/") };
          didCheck = await matches(dir).catch(() => false);
          throw Error("the root is not in its place");
        }
        let initial: CheckResult = SAME_FOUND;
        let verdict =
          initial.found === "same" ||
          ((await recheckDirs(dirs, async (candidate) => ({ found: (await matches(candidate)) ? "same" : "replaced" }))) as CheckResult).found ===
            "same"
            ? await noopCheck({ dir, dirs })
            : initial;
        if (verdict.found === "same") return;
        movedContext = { ...verdict, side: "destination", rel: dirs.join("/") } as MovedContext;
        didCheck = await matches(dir).catch(() => false);
        throw Error("the file is not at its name");
      };
      void verifyIdentity;
      await ops.create(dir, leaf, [...prefixDirs, ...dirs], content, mode, writeThrough, owner, void 0).catch(async (error) => {
        throw movedContext === null
          ? error
          : directoryMovedError("create", movedContext, didCheck && (await ops.lstat(dir, leaf).then(() => false, isEnoent)));
      });
    });

  // —— link / rename（ue/he/Ue/Ee @31089-31100）——
  let linkOp = (unlinkSourceOnUndo: boolean) => async (from: { dir: Dir; leaf: string }, to: { dir: Dir; leaf: string }): Promise<void> => {
    await ops.link(from.dir, from.leaf, to.dir, to.leaf);
    await assertNotMoved("link", { to, from }, async (side) => {
      let cleanup = unlinkIfSame(to, () => ops.lstat(from.dir, from.leaf));
      await cleanup.catch(() => {});
      if (unlinkSourceOnUndo && side !== "destination") await ops.unlink(from.dir, from.leaf);
      await cleanup;
    });
  };

  let linkInOp = (fromProxy: HeldProxy<HeldDir>, fromLeaf: string, toPath: string): Promise<void> =>
    withLeafDirs(toPath, async (dir, leaf, dirs) => {
      await ops.linkIn!(proxyHeld(fromProxy), validateHeldLeafName(fromLeaf), dir, leaf);
      await assertNotMoved("link", { to: { dir, dirs } }, () =>
        unlinkIfSame({ dir, leaf, dirs }, () => ops.statIn!(proxyHeld(fromProxy), validateHeldLeafName(fromLeaf))),
      );
    });

  let renameOp = async (from: { dir: Dir; leaf: string }, to: { dir: Dir; leaf: string }): Promise<void> => {
    await ops.rename(from.dir, from.leaf, to.dir, to.leaf);
    await assertNotMoved("rename", { to, from });
  };

  let perform = async <R>(context: unknown, side: unknown, run: () => Promise<R> | R): Promise<R> => run();

  // —— 返回的操作面（@31101-31333）——
  return {
    backend,
    realRoot,
    createsInHeldDirectory: ops.createsInHeldDirectory !== false,
    heldCreateRefusal: ops.heldCreateRefusal ?? null,
    checksCreatedFiles: false,
    mkdirp: async (pathText: string, mode: number = 511) => closeDirOf(await descend(splitAnchoredPath(pathText, sep), mode)),
    create: (pathText: string, content: Buffer, mode: number) => createAt(pathText, content, mode, false),
    createSynced: (pathText: string, content: Buffer, mode: number, owner?: OwnerChangeLike) => createAt(pathText, content, mode, true, owner),
    createAndOpen: (pathText: string, mode: number) =>
      withLeafDirs(pathText, (dir, leaf, dirs) => ops.createAndOpen(dir, leaf, [...prefixDirs, ...dirs], mode)) as Promise<
        WinCreateAndOpenHandle | import("fs/promises").FileHandle
      >,
    link: (fromPath: string, toPath: string) => pairedOp(fromPath, toPath, linkOp(false)),
    rename: (fromPath: string, toPath: string) => pairedOp(fromPath, toPath, renameOp),
    placeCreated: (fromPath: string, toPath: string) =>
      pairedOp(
        fromPath,
        toPath,
        renameNoReplaceOp === void 0
          ? linkOp(true)
          : (from, to) => perform({ to, from }, to, () => renameNoReplaceOp(from.dir, from.leaf, to.dir, to.leaf, undefined as never)),
      ),
    symlink: (target: string, linkPath: string) => withLeafDirs(linkPath, (dir, leaf) => ops.symlink(target, dir, leaf)),
    readlink: (pathText: string) => withLeafDirs(pathText, (dir, leaf) => ops.readlink(dir, leaf)),
    unlink: (pathText: string) => withLeafDirs(pathText, (dir, leaf) => ops.unlink(dir, leaf)),
    rmdir: (pathText: string) => withLeafDirs(pathText, (dir, leaf) => ops.rmdir(dir, leaf)),
    list: async (pathText: string, bound?: ListBound) => {
      let segments = pathText === "" ? [] : splitAnchoredPath(pathText, sep);
      let dir = await descend(segments, null);
      try {
        assertOpen();
        return await listDir(dir, bound);
      } finally {
        await closeDirOf(dir);
      }
    },
    removeTree: (pathText: string, { keep, onDeleted }: { keep?: string; onDeleted?: () => void } = {}) =>
      withLeafDirs(pathText, async (dir, leaf, dirs) => {
        if (keep !== void 0) validateHeldLeafName(keep);
        let keepBuffer = keep === void 0 ? null : Buffer.from(keep);
        let isKept = (name: string | Buffer) => keepBuffer !== null && (typeof name === "string" ? name === keep : name.equals(keepBuffer));
        let { bytes } = ops;
        let unlinkEntry = (entryDir: Dir, name: string | Buffer) =>
          typeof name === "string" ? ops.unlink(entryDir, name) : bytes!.unlink(entryDir, name);
        let rmdirEntry = (entryDir: Dir, name: string | Buffer) =>
          typeof name === "string" ? ops.rmdir(entryDir, name) : bytes!.rmdir(entryDir, name);
        let openEntryDir = (entryDir: Dir, name: string | Buffer) =>
          typeof name === "string" ? ops.openDir(entryDir, name) : bytes!.openDir(entryDir, name);
        let listEntries = async (entryDir: Dir) => (bytes === void 0 ? listDir(entryDir) : filterNamesBytes(await bytes.list(entryDir), sep));
        let removeEntry = async (entryDir: Dir, name: string | Buffer): Promise<"gone" | "directory"> => {
          try {
            await unlinkEntry(entryDir, name);
          } catch (error) {
            let code = ge(error);
            if (code === "ENOENT") return "gone";
            if (code === "EISDIR" || code === "EPERM") return "directory";
            throw error;
          }
          onDeleted?.();
          return "gone";
        };
        let budget = REMOVE_TREE_ENTRY_BUDGET;
        let removeRecursively = async (parent: Dir, parentName: string | Buffer, entryDir: Dir, trail: string[], keepMode = false): Promise<void> => {
          for (let attempt = 0; ; attempt++) {
            assertOpen();
            let entries = (await listEntries(entryDir)).filter((name) => !(keepMode && isKept(name)));
            budget -= entries.length;
            if (budget < 0) throw Object.assign(Error("directory too large to remove: too many entries"), { code: "E2BIG" });
            if (trail.length >= REMOVE_TREE_MAX_DEPTH) throw Object.assign(Error("directory too deep to remove"), { code: "ENAMETOOLONG" });
            let stopped = false;
            let guarded = limitConcurrency(REMOVE_TREE_CONCURRENCY, async (name: string | Buffer) => {
              if (stopped) throw REMOVE_TREE_STOPPED;
              assertOpen();
              try {
                return await removeEntry(entryDir, name);
              } catch (error) {
                stopped = true;
                throw error;
              }
            });
            let settled = await Promise.allSettled(entries.map((name) => guarded(name)));
            let rejected = settled.filter((outcome): outcome is PromiseRejectedResult => outcome.status === "rejected");
            if (rejected.length > 0) throw (rejected.find((outcome) => outcome.reason !== REMOVE_TREE_STOPPED) ?? rejected[0]).reason;
            let directoryNames = entries.filter((name, index) => {
              let outcome = settled[index];
              return outcome?.status === "fulfilled" && outcome.value === "directory";
            });
            for (let name of directoryNames) {
              let childDir = await openEntryDir(entryDir, name).catch(() => null);
              if (childDir === null) {
                if ((await removeEntry(entryDir, name)) === "directory") {
                  await rmdirEntry(entryDir, name);
                  onDeleted?.();
                }
                continue;
              }
              try {
                await removeRecursively(entryDir, name, childDir, [...trail, name]);
              } finally {
                await ops.closeDir(childDir);
              }
            }
            if (keepMode && keepBuffer !== null) return;
            try {
              await rmdirEntry(parent, parentName);
              onDeleted?.();
              return;
            } catch (error) {
              let code = ge(error);
              if (code === "ENOENT") return;
              if (code !== "ENOTEMPTY" || attempt >= REMOVE_TREE_RMDIR_RETRIES) throw error;
            }
          }
        };
        let opened = await ops.openDir(dir, leaf).catch(async (error) => {
          if (isEnoent(error)) return null;
          if (keepBuffer !== null) throw mapParentError(error);
          if ((await removeEntry(dir, leaf)) === "gone") return null;
          throw mapParentError(error);
        });
        if (opened === null) return;
        try {
          await removeRecursively(dir, leaf, opened, [...dirs, leaf], true);
        } finally {
          await ops.closeDir(opened);
        }
      }),
    lstat: async (pathText: string) => {
      if (pathText !== "") return withLeafDirs(pathText, (dir, leaf) => ops.lstat(dir, leaf)) as Promise<AnchorBigIntStats>;
      assertOpen();
      return root.stat();
    },
    open: async (pathText: string, flags: number) => {
      let checked = rejectOCreate(flags);
      if (ops.openBeneath !== void 0) {
        let { dirs, leaf } = splitDirsAndLeaf(pathText, sep);
        assertOpen();
        return ops.openBeneath([...prefixDirs, ...dirs], leaf, checked) as Promise<WinReadHandle | import("fs/promises").FileHandle>;
      }
      return withLeafDirs(pathText, (dir, leaf, dirs) => ops.open(dir, leaf, [...prefixDirs, ...dirs], checked)) as Promise<
        WinReadHandle | import("fs/promises").FileHandle
      >;
    },
    anchorBeneath: async (pathText: string) => {
      let segments = splitAnchoredPath(pathText, sep);
      let held = ops.holdOpenedDir(await descend(segments, null), env.path.join(realRoot, ...segments));
      return anchorOver(backend, env, held, ops.getHeldDir(held), held.realPath, ops.forAnchorBeneath ?? ops, [...prefixDirs, ...segments], directoryCheck);
    },
    holdOutside,
    moveOut: (fromPath: string, toHeld: HeldProxy<HeldDir>, toName: string) =>
      withLeafDirs(fromPath, async (dir, leaf, dirs) => {
        await ops.renameOut!(dir, leaf, proxyHeld(toHeld), validateHeldLeafName(toName));
        await assertNotMoved("rename", { from: { dir, dirs } });
      }),
    moveIn: (fromHeld: HeldProxy<HeldDir>, fromName: string, toPath: string) =>
      withLeafDirs(toPath, async (dir, leaf, dirs) => {
        await ops.renameIn!(proxyHeld(fromHeld), validateHeldLeafName(fromName), dir, leaf);
        await assertNotMoved("rename", { to: { dir, dirs } });
      }),
    linkIn: linkInOp,
    placeCreatedIn: (fromProxy: HeldProxy<HeldDir>, fromName: string, toPath: string) =>
      renameInNoReplaceOp === void 0
        ? linkInOp(fromProxy, fromName, toPath)
        : withLeafDirs(toPath, (dir, leaf, dirs) =>
            perform({ to: { dir, dirs } }, { dir, leaf, dirs }, () =>
              renameInNoReplaceOp(proxyHeld(fromProxy), validateHeldLeafName(fromName), dir, leaf, undefined as never),
            ),
          ),
    statIn: async (held: HeldProxy<HeldDir>, name: string) => ops.statIn!(proxyHeld(held), validateHeldLeafName(name)),
    openIn: async (held: HeldProxy<HeldDir>, name: string, flags: number) =>
      ops.openIn!(proxyHeld(held), validateHeldLeafName(name), rejectOCreate(flags)) as Promise<WinReadHandle | import("fs/promises").FileHandle>,
    unlinkIn: async (held: HeldProxy<HeldDir>, name: string) => ops.unlinkIn!(proxyHeld(held), validateHeldLeafName(name)),
    close: rootClose,
    [Symbol.asyncDispose]: rootClose,
  } as AnchorTreeAnchor<Dir, HeldDir>;

  // —— T/listDir（@31006-31013）——
  async function listDir(dir: Dir, bound?: ListBound): Promise<string[]> {
    if (ops.list === void 0) throw anchoredOpError("WORKING_LIST_UNSUPPORTED");
    let first = typeof bound === "object" ? bound.first : bound;
    let names = await ops.list(dir, first);
    if (first !== void 0 && !(names.length <= first)) {
      if (typeof bound === "object" && first >= 0) return filterNames(names.slice(0, first), sep);
      throw anchoredOpError("WORKING_LIST_TOO_LONG");
    }
    return filterNames(names, sep);
  }
}

/** 树锚操作面（aA 的返回）。 */
export interface AnchorTreeAnchor<Dir = unknown, HeldDir = Dir> {
  backend: string;
  realRoot: string;
  createsInHeldDirectory: boolean;
  heldCreateRefusal: string | null;
  checksCreatedFiles: boolean;
  mkdirp(pathText: string, mode?: number): Promise<void>;
  create(pathText: string, content: Buffer, mode: number): Promise<void>;
  createSynced(pathText: string, content: Buffer, mode: number, owner?: unknown): Promise<void>;
  createAndOpen(pathText: string, mode: number): Promise<WinCreateAndOpenHandle | import("fs/promises").FileHandle>;
  link(fromPath: string, toPath: string): Promise<void>;
  rename(fromPath: string, toPath: string): Promise<void>;
  placeCreated(fromPath: string, toPath: string): Promise<void>;
  symlink(target: string, linkPath: string): Promise<void>;
  readlink(pathText: string): Promise<string>;
  unlink(pathText: string): Promise<void>;
  rmdir(pathText: string): Promise<void>;
  list(pathText: string, bound?: number | { first: number }): Promise<string[]>;
  removeTree(pathText: string, options?: { keep?: string; onDeleted?: () => void }): Promise<void>;
  lstat(pathText: string): Promise<AnchorBigIntStats>;
  open(pathText: string, flags: number): Promise<WinReadHandle | import("fs/promises").FileHandle>;
  anchorBeneath(pathText: string): Promise<AnchorTreeAnchor<Dir, HeldDir>>;
  holdOutside(realPath: string, relative: string, dontReparse?: boolean): Promise<HeldProxy<HeldDir> | null>;
  moveOut(fromPath: string, toHeld: HeldProxy<HeldDir>, toName: string): Promise<void>;
  moveIn(fromHeld: HeldProxy<HeldDir>, fromName: string, toPath: string): Promise<void>;
  linkIn(fromHeld: HeldProxy<HeldDir>, fromName: string, toPath: string): Promise<void>;
  placeCreatedIn(fromHeld: HeldProxy<HeldDir>, fromName: string, toPath: string): Promise<void>;
  statIn(held: HeldProxy<HeldDir>, name: string): Promise<AnchorBigIntStats>;
  openIn(held: HeldProxy<HeldDir>, name: string, flags: number): Promise<WinReadHandle | import("fs/promises").FileHandle>;
  unlinkIn(held: HeldProxy<HeldDir>, name: string): Promise<void>;
  close(): Promise<void>;
  [Symbol.asyncDispose](): Promise<void>;
}

/** holdOutside 返回的代理持有目录（原始 `De` 形状：无 dir 字段）。 */
export interface HeldProxy<HeldDir = unknown> {
  realPath: string;
  readonly closed: boolean;
  stat(): Promise<AnchorBigIntStats>;
  close(): Promise<void>;
  [Symbol.asyncDispose](): Promise<void>;
  /** 原始以 WeakMap 关联的真实持有目录（类型面仅内部使用）。 */
  __held?: HeldDirectory<HeldDir>;
}

type OwnerChangeLike = { uid?: number; gid: number };

/** `We`（@136-138）：ENOENT 判定。 */
function isEnoent(error: unknown): boolean {
  return ge(error) === "ENOENT";
}

// ============================================================================
// eRe/e6t/iRe（@31335-31347）：列表名过滤
// ============================================================================

/** `eRe`（@31335-31337）：过滤列表名为普通名。 */
function filterNames(names: string[], sep: string): string[] {
  return names.filter((name) => isPlainListedName(name, sep));
}

/** `e6t`（@31338-31340）：Buffer 名过滤（latin1 解码）。 */
function filterNamesBytes(names: (string | Buffer)[], sep: string): string[] {
  return names.filter((name) => isPlainListedName(name.toString("latin1"), sep)) as string[];
}

/** `iRe`（@31341-31343）：列表名是否为普通名。 */
function isPlainListedName(name: string, sep: string): boolean {
  return name !== "" && name !== "." && name !== ".." && !name.includes("/") && !name.includes(sep) && !name.includes("\x00");
}

// ============================================================================
// tRe / n6t（@31399-31411）：身份对拍
// ============================================================================

/** `tRe`（@31399-31402）：fs.lstat 与句柄 stat 的 dev/ino 对拍。 */
export async function identityMatches(env: AnchorHostEnv, handle: import("fs/promises").FileHandle, realRoot: string): Promise<boolean> {
  let [lstat, handleStat] = await Promise.all([env.fs.lstat(realRoot, { bigint: true }), handle.stat({ bigint: true })]);
  return lstat.dev === handleStat.dev && lstat.ino === handleStat.ino && handleStat.ino !== 0n;
}

/** `n6t`（@31403-31411）：/proc/self/fd/<fd>/. 的身份对拍（ENOENT/EACCES/EPERM → false）。 */
export async function procfdIdentityMatches(env: AnchorHostEnv, handle: import("fs/promises").FileHandle): Promise<boolean> {
  try {
    let [procStat, handleStat] = await Promise.all([
      env.fs.lstat(`/proc/self/fd/${handle.fd}/.`, { bigint: true }),
      handle.stat({ bigint: true }),
    ]);
    return procStat.dev === handleStat.dev && procStat.ino === handleStat.ino && handleStat.ino !== 0n;
  } catch (error) {
    let code = ge(error);
    if (code === "ENOENT" || code === "EACCES" || code === "EPERM") return false;
    throw error;
  }
}

// ============================================================================
// h6t / _9（@31725-31796）：openTreeAnchorAtName / openTreeAnchor
// ============================================================================

/** openTreeAnchor 的 options（h6t 的调用面）。 */
export interface OpenTreeAnchorOptions {
  gitRoot: string;
  realRoot: string;
  isRootNameExchangeable?: boolean;
  createsInHeldDirectoryCheckedByPath?: boolean;
}

/** `h6t`（@31725-31727）：以 gitRoot 名义打开树锚（根名可交换）。 */
export function openTreeAnchorAtName(
  env: AnchorHostEnv,
  gitRoot: string,
  { createsInHeldDirectoryCheckedByPath = false }: { createsInHeldDirectoryCheckedByPath?: boolean } = {},
): Promise<AnchorTreeAnchor | AnchorUnavailable> {
  return openTreeAnchor(env, {
    gitRoot,
    realRoot: gitRoot,
    isRootNameExchangeable: true,
    ...(createsInHeldDirectoryCheckedByPath && { createsInHeldDirectoryCheckedByPath: true }),
  });
}

/** 协商结果。 */
export type AnchorOpenResult<Dir = unknown> = AnchorTreeAnchor<Dir> | AnchorUnavailable;

/** 不可用结果。 */
export interface AnchorUnavailable {
  unavailable: string;
}

/**
 * `_9`（@31728-31796）：按平台分发树锚协商。
 * windows → ntdll 句柄后端；linux/wsl → /proc/self/fd 后端；macos → *at 后端。
 */
export async function openTreeAnchor(env: AnchorHostEnv, options: OpenTreeAnchorOptions): Promise<AnchorOpenResult> {
  let { createsInHeldDirectoryCheckedByPath, ...rest } = options as OpenTreeAnchorOptions & Record<PropertyKey, unknown>;
  void createsInHeldDirectoryCheckedByPath;
  let state = { ...rest, directoryCheck: void 0 } as { realRoot: string; isRootNameExchangeable?: boolean; directoryCheck?: unknown };
  switch (env.platform()) {
    case "windows": {
      let api = getNtdllBackend();
      if (api === null) return { unavailable: "no_ffi" };
      let brought = await bringUpWin32HandleBackend(env, api, state);
      if ("unanchored" in brought) return { unavailable: brought.unanchored };
      // 原始 8 参尾式 `(void 0)?.reachesWindows?.() === !0 ? void 0 : void 0`
      // 在产物中已编译为 void 0，忠实保留
      return anchorOver("win32_handle", env, brought.root, brought.held, state.realRoot, brought.ops, [], void 0);
    }
    case "linux":
    case "wsl": {
      let handle = await env.fs.open(state.realRoot, DIR_OPEN_FLAGS);
      try {
        if (!(await identityMatches(env, handle, state.realRoot))) {
          await handle.close();
          return { unavailable: "unstable_identity" };
        }
        if (await procfdIdentityMatches(env, handle)) {
          // 原始 `(void 0)?.createsInHeldDirectory === !0 || !1` → !1
          let createsInHeldDirectory = false;
          return createLinuxProcfdBackend(env, handle, state, createsInHeldDirectory);
        }
        await handle.close();
        return { unavailable: "no_procfs" };
      } catch (error) {
        throw (await handle.close().catch(() => {}), error);
      }
    }
    case "macos": {
      let darwinAt = env.darwinAt ?? loadDarwinAt();
      if (darwinAt === null) return { unavailable: "no_ffi" };
      if (!(await darwinNoFollowAnyEnforced(env))) return { unavailable: "nofollow_any_unenforced" };
      let handle = await env.fs.open(state.realRoot, DIR_OPEN_FLAGS);
      try {
        if ((await realpathRootForEnvShim(env, state)) !== state.realRoot) throw rootNotCanonical();
        if (!(await identityMatches(env, handle, state.realRoot))) {
          await handle.close();
          return { unavailable: "unstable_identity" };
        }
        // 原尾式 `(void 0)?.createsInHeldDirectory === !0 ? await p6t(e, a) : null` → null
        return createDarwinAtBackend(env, darwinAt, handle, state, null, false, null);
      } catch (error) {
        throw (await handle.close().catch(() => {}), error);
      }
    }
    case "unknown":
      return { unavailable: "unsupported_platform" };
  }
}

/** `K3t`（@30926-30929）别名。 */
function rootNotCanonical(): Error & { code: string } {
  let error = Error("tree anchor root is not a canonical path") as Error & { code: string };
  error.code = "WORKING_ROOT_NOT_CANONICAL";
  return error;
}

/** `xL`（@29964-29966）：根的 realpath（可换名根交换重拼）。 */
async function realpathRootForEnvShim(env: AnchorHostEnv, state: { realRoot: string; isRootNameExchangeable?: boolean }): Promise<string> {
  return state.isRootNameExchangeable === true
    ? env.path.join(await env.fs.realpath(env.path.dirname(state.realRoot)), env.path.basename(state.realRoot))
    : env.fs.realpath(state.realRoot);
}

// ============================================================================
// g6t / _6t / y6t（@31798-31813）：checkAnchoring
// ============================================================================

/** checkAnchoring 结果（y6t 的 kind 面）。 */
export type AnchoringProbe = { kind: "available" } | { kind: "unavailable"; reason: string } | { kind: "threw" };

/** `_6t`（@31804-31807）：探测 gitRoot 是否可锚定（耗时毫秒随行）。 */
export async function checkAnchoring(
  gitRoot: string,
  { host = defaultHostEnv(), now = () => performance.now() }: { host?: AnchorHostEnv; now?: () => number } = {},
): Promise<AnchoringProbe & { elapsedMs: number }> {
  let startedAt = now();
  return { ...(await probeAnchor(host, gitRoot).catch(() => ({ kind: "threw" }) as AnchoringProbe)), elapsedMs: Math.round(now() - startedAt) };
}

/** `y6t`（@31808-31812）：openTreeAnchor 探测并即时关闭。 */
async function probeAnchor(host: AnchorHostEnv, gitRoot: string): Promise<AnchoringProbe> {
  let opened = await openTreeAnchor(host, { gitRoot, realRoot: await host.fs.realpath(gitRoot) });
  if ("unavailable" in opened) return { kind: "unavailable", reason: opened.unavailable };
  await opened.close().catch(() => {});
  return { kind: "available" };
}
