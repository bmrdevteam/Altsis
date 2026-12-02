const SKIP = new Set(["SCRIPT", "STYLE", "META", "LINK", "TITLE", "HEAD"]);

function signature(element: Element): string {
  const attrs = Array.from(element.attributes)
    .filter((attr) => attr.name !== "data-altsis-changed")
    .map((attr) => `${attr.name}=${attr.value}`)
    .sort()
    .join("|");
  const text = (element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160);
  return `${element.tagName}|${attrs}|${text}|${element.children.length}`;
}

function pathOf(element: Element): string {
  const parts: string[] = [];
  let node: Element | null = element;
  while (node && node.tagName !== "HTML" && node.tagName !== "BODY") {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    const tag = node.tagName;
    const same = Array.from(parent.children).filter((child) => child.tagName === tag);
    const index = same.indexOf(node) + 1;
    parts.unshift(`${node.tagName.toLowerCase()}:nth-of-type(${index})`);
    node = parent;
  }
  if (!parts.length) return "body";
  return `body > ${parts.join(" > ")}`;
}

/**
 * 이전 화면과 새 화면에서 달라진 요소의 CSS 선택자.
 * 조상과 자손이 함께 바뀌면 더 안쪽 요소만 남긴다.
 */
export function diffHtmlSelectors(previousHtml: string, nextHtml: string): string[] {
  const parser = new DOMParser();
  const previous = parser.parseFromString(previousHtml || "", "text/html");
  const next = parser.parseFromString(nextHtml || "", "text/html");
  const before = new Map<string, string>();
  previous.body?.querySelectorAll("*").forEach((element) => {
    if (SKIP.has(element.tagName)) return;
    before.set(pathOf(element), signature(element));
  });
  const changed: string[] = [];
  next.body?.querySelectorAll("*").forEach((element) => {
    if (SKIP.has(element.tagName)) return;
    const path = pathOf(element);
    if (before.get(path) !== signature(element)) changed.push(path);
  });
  const specific = changed.filter((path) => !changed.some((other) => other !== path && other.startsWith(`${path} > `)));
  if (specific.length) return specific.slice(0, 8);
  const previousStyle = previous.querySelector("style")?.textContent || "";
  const nextStyle = next.querySelector("style")?.textContent || "";
  if (previousStyle !== nextStyle) return ["main", "body"];
  return [];
}
