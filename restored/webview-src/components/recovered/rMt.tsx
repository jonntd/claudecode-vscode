/**
 * components/recovered/rMt.tsx —— @-mention 文件弹层(1:1 还原)。
 *
 * 原始符号(restored/webview/index.pretty.js 行号):
 *   rMt @290709-290930 —— var rMt = ({ searchQuery: e, onClose: t,
 *     onFileSelect: n, onListFiles: i, onActiveOptionChange: o }) => ……
 *     (箭头函数组件;290930 为收尾 "};")
 *   Tc @290688-290701 —— 12 个 *_pZbgXw 类名映射。styles.ts:701-713 已收录
 *     逐字副本 stylespZbgXw(index.css 12 条规则均在),直接导入。
 *   tU @290702 / iMt @290703-290705 / oMt @290706-290708 —— listbox id
 *     "at-mention-list" 与 aria option id 生成器,本文件私有转写并 export;
 *     tU 与 components/ChatComposer.tsx:3410、placeholders.tsx:3415 的副本
 *     可能重复,集成时去重。
 *   ZDn @290931-290934 —— 空态文案函数,随 rMt 一并转写并 export。
 *
 * hooks 对应(pretty.js:145-184 react hooks 派发表,机器核对):
 *   B=useState(@181)/G=useRef(@177)/Z=useEffect(@160)/ut=useCallback(@153);
 *   m、k 是同一个 jsx 实现 kkt(@254959,@254980-254981 两别名),me=Fragment
 *   (@254979,Symbol.for("react.fragment"))。TSX 直接写 JSX/Fragment。
 *
 * 原版字面语义(逐条对齐锚点):
 *   - 防抖拉取:onListFiles(searchQuery) 经 200ms setTimeout 触发;仅在
 *     .then 成功分支依次 setFiles(_)/setActiveIndex(0)/setLoading(!0)/
 *     setGeneration(x=>x+1)(顺序照抄);.catch 空吞。loading 初始 false,
 *     因此首帧 activeOptionId 为 undefined(尚无列表也未 loading)。
 *   - activeOptionId(原 g):列表非空 → iMt(c,u);空且 loading → oMt(c);
 *     否则 undefined。effect 依赖 [g,o] 将其上报 onActiveOptionChange(原
 *     o?.(g),无清理);另一个 effect 依赖 [o],仅在卸载/回调换绑时上报
 *     undefined(原 () => o?.(void 0))。
 *   - 键盘(原 y,挂 document,依赖 [r,u,n,t]):ArrowDown/ArrowUp 仅在
 *     r.length > 1 时 preventDefault 并环形步进;Tab/Enter 且 !shiftKey 时
 *     preventDefault,若 r[u] 存在则 onFileSelect(r[u], key === "Tab");
 *     Escape 时 preventDefault + onClose;其余键无分支。
 *   - 滚动 effect 依赖 [u]:activeItemRef.current 存在才 scrollIntoView
 *     ({ behavior: "instant", block: "nearest" })。
 *   - 原版 return( Z(...), Z(...), m("div",…) ) 是逗号表达式:两个 effect
 *     在渲染期无条件注册,表达式值只取最后的 JSX。TSX 里等价地放在 return
 *     之前调用(同为渲染期无条件注册)。
 *   - 渲染结构:根 div ref=containerRef(原 p,原版仅挂载无读点)、
 *     menuPopup 类;内层 fileList 类、role="listbox"、id=tU、
 *     aria-label="Suggestions"。空列表渲染 emptyState 行(role="option"、
 *     id=oMt(c)、aria-disabled="true"、aria-selected={!1},文案 ZDn(e));
 *     否则逐条渲染:ref 命中 activeIndex 时为 activeItemRef、id=iMt(c,_)、
 *     role="option"、aria-selected=_===u、className 恒为
 *     `${fileItem} ${active ? activeFileItem : ""}`(非高亮行尾随一个
 *     空格,原样保留)、onMouseMove 置 activeIndex、onClick 传
 *     onFileSelect(b, b.type === "directory")、key=b.path。
 *   - 行内容四分支:file → 文件图标 + fileName(b.name) + 仅当
 *     b.path.length > b.name.length 才渲染目录前缀 span(取
 *     path.substring(0, path.length - name.length));terminal → 终端图标 +
 *     fileName + 固定文案 "terminal";browser → 浏览器图标 + fileName +
 *     固定文案 "browser tab";其余(directory)→ 文件夹图标 + directoryPath
 *     展示 b.path。四个 SVG path 逐字机器提取自锚点(测试侧再对拍)。
 *
 * 数据契约(host 端 extension.js findFiles,机器核对):四个分支条目均为
 *   { path, name, type: "file" | "terminal" | "browser" | "directory" }
 *   且恒带 name(file/directory=basename;terminal="terminal:<name>";
 *   browser="browser:<title>")。据此钉死 AtMentionListItem。
 */

import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { stylespZbgXw } from "../../styles";

/** @-mention 文件列表条目(host 端 findFiles 契约,恒带 name) */
export interface AtMentionListItem {
  /** 显示名(basename / "terminal:<name>" / "browser:<title>") */
  name: string;
  /** 完整路径(file/directory 为相对路径,terminal/browser 为 scheme 前缀) */
  path: string;
  /** "file" | "terminal" | "browser" | "directory"(渲染分支判定) */
  type: string;
}

export interface AtMentionListProps {
  /** 当前 @-mention 查询文本(原 e) */
  searchQuery: string;
  /** Escape 关闭(原 t) */
  onClose: () => void;
  /** 选中条目(原 n;第二参:键盘 Tab 触发为 true,鼠标点击为 type==="directory") */
  onFileSelect: (file: AtMentionListItem, viaTab: boolean) => void;
  /** 防抖 200ms 后按查询取列表(原 i;失败静默吞掉) */
  onListFiles: (query: string) => Promise<AtMentionListItem[]>;
  /** aria 高亮 option id 上报(原 o;卸载/回调换绑时收到 undefined) */
  onActiveOptionChange?: (optionId: string | undefined) => void;
}

/** 原 Tc @290688-290701 —— 12 个 *_pZbgXw 类名(styles.ts stylespZbgXw 逐字一致) */
const Tc = stylespZbgXw;

/** 原 tU @290702 —— listbox id;与 ChatComposer.tsx/placeholders.tsx 的副本可能重复,集成时去重 */
export const tU = "at-mention-list";

/** 原 iMt @290703-290705 —— 高亮行 aria option id */
export function iMt(generation: number, index: number): string {
  return `${tU}-option-${generation}-${index}`;
}

/** 原 oMt @290706-290708 —— 空态行 aria option id */
export function oMt(generation: number): string {
  return `${tU}-empty-${generation}`;
}

/** 原 ZDn @290931-290934 —— 空态文案(browser: 查询前缀单独文案) */
export function ZDn(searchQuery: string): string {
  if (searchQuery.startsWith("browser:")) return "No browser tabs found";
  return "No files found";
}

/** 原 rMt @290709-290930 —— @-mention 文件弹层 */
export function rMt({
  searchQuery, // 原 e
  onClose, // 原 t
  onFileSelect, // 原 n
  onListFiles, // 原 i
  onActiveOptionChange, // 原 o
}: AtMentionListProps): ReactElement {
  const [files, setFiles] = useState<AtMentionListItem[]>([]); // 原 [r, s] = B([])
  const [loading, setLoading] = useState(false); // 原 [a, l] = B(!1)
  const [listGeneration, setListGeneration] = useState(0); // 原 [c, d] = B(0)
  const [activeIndex, setActiveIndex] = useState(0); // 原 [u, h] = B(0)
  const containerRef = useRef<HTMLDivElement | null>(null); // 原 p = G(null;仅挂载无读点)
  const activeItemRef = useRef<HTMLDivElement | null>(null); // 原 f = G(null)

  // 原 g:aria 高亮 option id(空列表且 loading 时指向空态行,否则 undefined)
  const activeOptionId: string | undefined =
    files.length > 0
      ? iMt(listGeneration, activeIndex)
      : loading
        ? oMt(listGeneration)
        : void 0;

  // 原 Z(() => { o?.(g); }, [g, o])
  useEffect(() => {
    onActiveOptionChange?.(activeOptionId);
  }, [activeOptionId, onActiveOptionChange]);
  // 原 Z(() => () => o?.(void 0), [o])
  useEffect(() => () => onActiveOptionChange?.(void 0), [onActiveOptionChange]);

  // 原 Z(() => { let b = setTimeout(() => { i(e).then((_) => { (s(_), h(0), l(!0), d((x) => x + 1)); }).catch((_) => {}); }, 200); return () => clearTimeout(b); }, [i, e])
  useEffect(() => {
    const timer = setTimeout(() => {
      onListFiles(searchQuery)
        .then((results) => {
          setFiles(results);
          setActiveIndex(0);
          setLoading(true);
          setListGeneration((x) => x + 1);
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [onListFiles, searchQuery]);

  // 原 y = ut((b) => { switch (b.key) { …… } }, [r, u, n, t])
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      switch (event.key) {
        case "ArrowDown":
          if (files.length > 1) {
            event.preventDefault();
            setActiveIndex((i) => (i < files.length - 1 ? i + 1 : 0));
          }
          break;
        case "ArrowUp":
          if (files.length > 1) {
            event.preventDefault();
            setActiveIndex((i) => (i > 0 ? i - 1 : files.length - 1));
          }
          break;
        case "Tab":
        case "Enter":
          if (!event.shiftKey) {
            event.preventDefault();
            if (files[activeIndex]) onFileSelect(files[activeIndex], event.key === "Tab");
          }
          break;
        case "Escape":
          event.preventDefault();
          onClose();
          break;
      }
    },
    [files, activeIndex, onFileSelect, onClose],
  );

  // 原版此 effect 与下一条写在 return(…) 逗号表达式里,渲染期无条件注册
  // 原 Z(() => { if (f.current) f.current.scrollIntoView({ behavior: "instant", block: "nearest" }); }, [u])
  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ behavior: "instant", block: "nearest" });
    }
  }, [activeIndex]);
  // 原 Z(() => (document.addEventListener("keydown", y), () => document.removeEventListener("keydown", y)), [y])
  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div ref={containerRef} className={Tc.menuPopup}>
      <div
        className={Tc.fileList}
        role="listbox"
        id={tU}
        aria-label="Suggestions"
      >
        {files.length === 0 ? (
          <div
            className={Tc.emptyState}
            role="option"
            id={oMt(listGeneration)}
            aria-disabled="true"
            aria-selected={false}
          >
            {ZDn(searchQuery)}
          </div>
        ) : (
          files.map((file, index) => (
            <div
              key={file.path}
              ref={index === activeIndex ? activeItemRef : null}
              id={iMt(listGeneration, index)}
              role="option"
              aria-selected={index === activeIndex}
              className={`${Tc.fileItem} ${index === activeIndex ? Tc.activeFileItem : ""}`}
              onMouseMove={() => setActiveIndex(index)}
              onClick={() => onFileSelect(file, file.type === "directory")}
            >
              <div className={Tc.fileContent}>
                {file.type === "file" ? (
                  <Fragment>
                    <div className={Tc.fileIcon}>
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path d="M11.5859 2C11.9837 2.00004 12.3652 2.15818 12.6465 2.43945L15.5605 5.35352C15.8418 5.63478 16 6.01629 16 6.41406V16.5C16 17.3284 15.3284 18 14.5 18H5.5C4.72334 18 4.08461 17.4097 4.00781 16.6533L4 16.5V3.5C4 2.67157 4.67157 2 5.5 2H11.5859ZM5.5 3C5.22386 3 5 3.22386 5 3.5V16.5C5 16.7761 5.22386 17 5.5 17H14.5C14.7761 17 15 16.7761 15 16.5V7H12.5C11.6716 7 11 6.32843 11 5.5V3H5.5ZM12.54 13.3037C12.6486 13.05 12.9425 12.9317 13.1963 13.04C13.45 13.1486 13.5683 13.4425 13.46 13.6963C13.1651 14.3853 12.589 15 11.7998 15C11.3132 14.9999 10.908 14.7663 10.5996 14.4258C10.2913 14.7661 9.88667 14.9999 9.40039 15C8.91365 15 8.50769 14.7665 8.19922 14.4258C7.89083 14.7661 7.48636 15 7 15C6.72386 15 6.5 14.7761 6.5 14.5C6.5 14.2239 6.72386 14 7 14C7.21245 14 7.51918 13.8199 7.74023 13.3037L7.77441 13.2373C7.86451 13.0913 8.02513 13 8.2002 13C8.40022 13.0001 8.58145 13.1198 8.66016 13.3037C8.88121 13.8198 9.18796 14 9.40039 14C9.61284 13.9998 9.9197 13.8197 10.1406 13.3037L10.1748 13.2373C10.2649 13.0915 10.4248 13.0001 10.5996 13C10.7997 13 10.9808 13.1198 11.0596 13.3037C11.2806 13.8198 11.5874 13.9999 11.7998 14C12.0122 14 12.319 13.8198 12.54 13.3037ZM12.54 9.30371C12.6486 9.05001 12.9425 8.93174 13.1963 9.04004C13.45 9.14863 13.5683 9.44253 13.46 9.69629C13.1651 10.3853 12.589 11 11.7998 11C11.3132 10.9999 10.908 10.7663 10.5996 10.4258C10.2913 10.7661 9.88667 10.9999 9.40039 11C8.91365 11 8.50769 10.7665 8.19922 10.4258C7.89083 10.7661 7.48636 11 7 11C6.72386 11 6.5 10.7761 6.5 10.5C6.5 10.2239 6.72386 10 7 10C7.21245 10 7.51918 9.8199 7.74023 9.30371L7.77441 9.2373C7.86451 9.09126 8.02513 9 8.2002 9C8.40022 9.00008 8.58145 9.11981 8.66016 9.30371C8.88121 9.8198 9.18796 10 9.40039 10C9.61284 9.99978 9.9197 9.81969 10.1406 9.30371L10.1748 9.2373C10.2649 9.09147 10.4248 9.00014 10.5996 9C10.7997 9 10.9808 9.11975 11.0596 9.30371C11.2806 9.8198 11.5874 9.99989 11.7998 10C12.0122 10 12.319 9.81985 12.54 9.30371ZM12 5.5C12 5.77614 12.2239 6 12.5 6H14.793L12 3.20703V5.5Z" />
                      </svg>
                    </div>
                    <div className={Tc.fileName}>{file.name}</div>
                    {file.path.length > file.name.length && (
                      <div className={Tc.fileDirectory}>
                        <span className={Tc.fileDirectoryDirectionReset}>
                          {file.path.substring(
                            0,
                            file.path.length - file.name.length,
                          )}
                        </span>
                      </div>
                    )}
                  </Fragment>
                ) : file.type === "terminal" ? (
                  <Fragment>
                    <div className={Tc.fileIcon}>
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path d="M3 4.5C3 3.67157 3.67157 3 4.5 3H15.5C16.3284 3 17 3.67157 17 4.5V15.5C17 16.3284 16.3284 17 15.5 17H4.5C3.67157 17 3 16.3284 3 15.5V4.5ZM4.5 4C4.22386 4 4 4.22386 4 4.5V15.5C4 15.7761 4.22386 16 4.5 16H15.5C15.7761 16 16 15.7761 16 15.5V4.5C16 4.22386 15.7761 4 15.5 4H4.5ZM6.14645 7.14645C6.34171 6.95118 6.65829 6.95118 6.85355 7.14645L9.35355 9.64645C9.54882 9.84171 9.54882 10.1583 9.35355 10.3536L6.85355 12.8536C6.65829 13.0488 6.34171 13.0488 6.14645 12.8536C5.95118 12.6583 5.95118 12.3417 6.14645 12.1464L8.29289 10L6.14645 7.85355C5.95118 7.65829 5.95118 7.34171 6.14645 7.14645ZM10 12C10 11.7239 10.2239 11.5 10.5 11.5H13.5C13.7761 11.5 14 11.7239 14 12C14 12.2761 13.7761 12.5 13.5 12.5H10.5C10.2239 12.5 10 12.2761 10 12Z" />
                      </svg>
                    </div>
                    <div className={Tc.fileName}>{file.name}</div>
                    <div className={Tc.fileDirectory}>
                      <span className={Tc.fileDirectoryDirectionReset}>
                        terminal
                      </span>
                    </div>
                  </Fragment>
                ) : file.type === "browser" ? (
                  <Fragment>
                    <div className={Tc.fileIcon}>
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path d="M10 2C14.4183 2 18 5.58172 18 10C18 14.4183 14.4183 18 10 18C5.58172 18 2 14.4183 2 10C2 5.58172 5.58172 2 10 2ZM13.0278 12H6.97219C7.35264 14.0527 8.36328 15.6838 9.60844 16.1932C9.73825 16.2462 9.86894 16.2812 10 16.2973V16.2973C10.131 16.2812 10.2617 16.2462 10.3916 16.1932C11.6367 15.6838 12.6474 14.0527 13.0278 12ZM16.8293 12H14.041C13.7567 13.8768 13.0352 15.4797 12.0132 16.5639C14.2318 15.8725 16.0101 14.1757 16.8293 12ZM5.95898 12H3.17072C3.98987 14.1757 5.76823 15.8725 7.98682 16.5639C6.96484 15.4797 6.24329 13.8768 5.95898 12ZM7.98682 3.43612C5.76823 4.12754 3.98987 5.82429 3.17072 8H5.95898C6.24329 6.12318 6.96484 4.52031 7.98682 3.43612ZM10 3.70274L9.60844 3.80679C8.36328 4.31615 7.35264 5.94728 6.97219 8H13.0278C12.6474 5.94728 11.6367 4.31615 10.3916 3.80679L10 3.70274ZM12.0132 3.43612C13.0352 4.52031 13.7567 6.12318 14.041 8H16.8293C16.0101 5.82429 14.2318 4.12754 12.0132 3.43612ZM14.1492 9H6.85083C6.81836 9.32669 6.80078 9.66051 6.80078 10C6.80078 10.3395 6.81836 10.6733 6.85083 11H14.1492C14.1816 10.6733 14.1992 10.3395 14.1992 10C14.1992 9.66051 14.1816 9.32669 14.1492 9ZM5.84424 9H3.06299C3.02185 9.32428 3 9.65931 3 10C3 10.3407 3.02185 10.6757 3.06299 11H5.84424C5.81494 10.6723 5.80078 10.3386 5.80078 10C5.80078 9.66141 5.81494 9.32771 5.84424 9ZM16.937 9H15.1558C15.1851 9.32771 15.1992 9.66141 15.1992 10C15.1992 10.3386 15.1851 10.6723 15.1558 11H16.937C16.9781 10.6757 17 10.3407 17 10C17 9.65931 16.9781 9.32428 16.937 9Z" />
                      </svg>
                    </div>
                    <div className={Tc.fileName}>{file.name}</div>
                    <div className={Tc.fileDirectory}>
                      <span className={Tc.fileDirectoryDirectionReset}>
                        browser tab
                      </span>
                    </div>
                  </Fragment>
                ) : (
                  <Fragment>
                    <div className={Tc.fileIcon}>
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path d="M16.5 3C17.3284 3 18 3.67157 18 4.5V15.5C18 16.3284 17.3284 17 16.5 17H3.5C2.67157 17 2 16.3284 2 15.5V6.5C2 5.67157 2.67157 5 3.5 5H10.793L12.3535 3.43945L12.4639 3.33984C12.7307 3.12123 13.0661 3.00003 13.4141 3H16.5ZM13.4141 4C13.3146 4.00003 13.2182 4.02961 13.1367 4.08398L13.0605 4.14648L11.3535 5.85352C11.2597 5.94728 11.1326 6 11 6H3.5C3.22386 6 3 6.22386 3 6.5V15.5C3 15.7761 3.22386 16 3.5 16H16.5C16.7761 16 17 15.7761 17 15.5V4.5C17 4.22386 16.7761 4 16.5 4H13.4141Z" />
                      </svg>
                    </div>
                    <div className={Tc.directoryPath}>
                      <span className={Tc.directoryPathDirectionReset}>
                        {file.path}
                      </span>
                    </div>
                  </Fragment>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
