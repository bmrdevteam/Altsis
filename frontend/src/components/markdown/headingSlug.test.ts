import {
  createGithubSlugger,
  rehypeHeadingIds,
  githubHeadingSlug,
} from "./headingSlug";

describe("githubHeadingSlug", () => {
  test("matches documentation TOC anchors", () => {
    expect(githubHeadingSlug("개요")).toBe("개요");
    expect(githubHeadingSlug("채팅 유형")).toBe("채팅-유형");
    expect(githubHeadingSlug("DM (1:1 채팅)")).toBe("dm-11-채팅");
    expect(githubHeadingSlug("Alter (전역 AI 어시스턴트)")).toBe(
      "alter-전역-ai-어시스턴트"
    );
  });

  test("suffixes duplicate headings like GitHub", () => {
    const slug = createGithubSlugger();
    expect(slug("개요")).toBe("개요");
    expect(slug("개요")).toBe("개요-1");
  });
});

describe("rehypeHeadingIds", () => {
  const h = (tagName: string, value: string, properties = {}) => ({
    type: "element", tagName, properties, children: [{ type: "text", value }],
  });
  const ids = (...headings: ReturnType<typeof h>[]) => {
    const tree = { type: "root", children: headings };
    rehypeHeadingIds()(tree);
    return tree.children.map((node) => (node.properties as { id?: string }).id);
  };

  test("같은 글을 다시 풀어도 id가 같다", () => {
    const doc = () => ids(h("h2", "외부 공유"), h("h3", "이럴 때는"), h("h3", "이럴 때는"));
    expect(doc()).toEqual(["외부-공유", "이럴-때는", "이럴-때는-1"]);
    expect(doc()).toEqual(["외부-공유", "이럴-때는", "이럴-때는-1"]);
  });

  test("굵은 글씨가 섞인 제목도 글자만 모아 id를 만든다", () => {
    const strong = { type: "element", tagName: "strong", properties: {}, children: [{ type: "text", value: "(1:1 채팅)" }] };
    const node = { ...h("h2", "DM "), children: [{ type: "text", value: "DM " }, strong] };
    const tree = { type: "root", children: [node] };
    rehypeHeadingIds()(tree);
    expect(tree.children[0].properties).toEqual({ id: "dm-11-채팅" });
  });

  test("이미 있는 id는 그대로 둔다", () => {
    expect(ids(h("h2", "개요", { id: "intro" }))).toEqual(["intro"]);
  });
});
