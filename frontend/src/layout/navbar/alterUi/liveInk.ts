/**
 * 이어 나오는 글의 그림: 낱말마다 꼬리표를 붙여 새로 온 낱말만 번지듯 나타나게 하고, 맨 끝에 별을 단다(rehype 플러그인).
 * 꼬리표는 늘 붙이고 새 낱말에만 class를 준다. 문단이 목록으로 바뀌며 다시 그려져도 이미 보인 낱말은 다시 번지지 않는다.
 */
type TNode = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: TNode[] };

/** 안을 건드리지 않는 것: 코드와 그림 */
const WHOLE = new Set(["pre", "code", "svg", "math", "button", "iframe"]);
/** 별을 달 수 있는, 글이 든 것 */
const HOLDS_TEXT = new Set(["p", "li", "ul", "ol", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6"]);

const isWhole = (node: TNode) => WHOLE.has(node.tagName || "") || String(node.properties?.className || "").includes("katex");
const span = (className: string | undefined, children: TNode[]): TNode => ({ type: "element", tagName: "span", properties: className ? { className: [className] } : {}, children });

type Options = {
  /** 이 차례 앞의 낱말은 이미 보인 것이다. */
  still: () => number;
  /** 이번에 그린 낱말 수 */
  onCount: (count: number) => void;
  ink: string;
  /** 맨 끝에 달 별의 class. 없으면 달지 않는다. */
  tail?: string;
};

export const liveInk = ({ still, onCount, ink, tail }: Options) => () => (tree: TNode) => {
  const from = still();
  let count = 0;
  const walk = (node: TNode) => {
    node.children = (node.children || []).flatMap((child) => {
      if (child.type === "element") {
        if (!isWhole(child)) walk(child);
        return [child];
      }
      // 멘션은 뷰어가 글 그대로 읽어 바꾼다.
      if (child.type !== "text" || !/\S/.test(child.value || "") || child.value?.includes("@[")) return [child];
      return (child.value || "").split(/(\s+)/).filter(Boolean).map((part) => {
        if (!/\S/.test(part)) return { type: "text", value: part };
        count += 1;
        return span(count > from ? ink : undefined, [{ type: "text", value: part }]);
      });
    });
  };
  walk(tree);
  onCount(count);
  if (!tail) return;
  let home = tree;
  for (;;) {
    const last: TNode | undefined = [...(home.children || [])].reverse().find((child) => child.type === "element");
    if (!last || !HOLDS_TEXT.has(last.tagName || "")) break;
    home = last;
  }
  home.children = [...(home.children || []), { ...span(tail, []), properties: { className: [tail], "aria-hidden": "true" } }];
};
