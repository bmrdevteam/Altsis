/** GitHub-compatible heading ids so documentation TOC hashes resolve. */

export function githubHeadingSlug(value: string): string {
  return value
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");
}

export function createGithubSlugger(): (value: string) => string {
  const seen = new Map<string, number>();
  return (value: string) => {
    const base = githubHeadingSlug(value);
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const textOf = (node: HastNode): string =>
  node.type === "text" ? node.value || "" : (node.children || []).map(textOf).join("");

/**
 * 제목에 id를 다는 rehype 플러그인. 글을 풀 때마다 처음부터 세므로 화면이 다시 그려져도 id가 바뀌지 않는다
 * (그리는 도중에 세면 두 번째 그릴 때 모든 id 뒤에 「-1」이 붙어 문서 안 링크가 끊긴다).
 */
export const rehypeHeadingIds = () => (tree: HastNode) => {
  const slug = createGithubSlugger();
  const walk = (node: HastNode) => {
    if (node.type === "element" && /^h[1-6]$/.test(node.tagName || "") && !node.properties?.id) {
      node.properties = { ...node.properties, id: slug(textOf(node)) };
    }
    node.children?.forEach(walk);
  };
  walk(tree);
};
