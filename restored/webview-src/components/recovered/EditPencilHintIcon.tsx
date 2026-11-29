/**
 * EditPencilHintIcon —— 会话标题旁的 20×20 编辑铅笔提示 SVG(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   Use @272105-272118(机器提取,SVG path d 原样保留,未手抄)
 *
 * 原版引用点(pretty.js):
 *   308044  m(Use, { className: Nn.actionIcon })  —— title: "Rename session" 按钮
 *   309224  m(Use, { className: kl.titleEditHint }) —— 会话标题编辑提示
 *   (任务注 build@239871 与本文件索引中的 Use 引用不对应,239871 行为
 *    onDidChangeConfiguration 回调体;以实际引用两行为准)
 *
 * hooks 语义:m = createElement;JSX 为 react-jsx automatic runtime,
 * 渲染产物与原版 m("svg", …) 两参 createElement 等价。
 */

export interface EditPencilHintIconProps {
  className?: string;
}

/** 20×20 编辑铅笔提示图标(原 Use,行 272105-272118) */
export function EditPencilHintIcon({ className }: EditPencilHintIconProps) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M9.72818 2.87943C10.0317 2.10878 10.9028 1.72942 11.6735 2.03275L14.4655 3.13236C15.236 3.43602 15.6145 4.30706 15.3112 5.07767L11.3903 15.0308C11.2953 15.2718 11.1394 15.4836 10.9391 15.646L10.8512 15.7124L7.70767 17.898C7.29578 18.1844 6.7346 17.9918 6.57291 17.5357L6.54654 17.4409L5.73697 13.6988C5.67444 13.4093 5.69974 13.1071 5.80826 12.8316L9.72818 2.87943ZM6.73794 13.1988C6.70198 13.2903 6.69382 13.3907 6.71451 13.4868L7.44498 16.8628L10.2799 14.8921L10.3376 14.8452C10.3909 14.795 10.4325 14.7333 10.4596 14.6646L13.0973 7.96732L9.37564 6.5015L6.73794 13.1988ZM11.3073 2.96341C11.0504 2.86226 10.76 2.98873 10.6588 3.24564L9.74185 5.57083L13.4635 7.03763L14.3805 4.71146C14.4817 4.45454 14.3552 4.16422 14.0983 4.06302L11.3073 2.96341Z"
        fill="currentColor"
      />
    </svg>
  );
}
