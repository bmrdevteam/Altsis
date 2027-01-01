import { isOwnMedia, linkOutsideMedia } from "./outsideMedia";
import { rehypeViewerPolicy, type ViewerPolicyOptions } from "./rehypeViewerPolicy";

type Props = Record<string, unknown>;
const el = (tagName: string, properties: Props = {}, ...children: unknown[]) => ({ type: "element", tagName, properties, children }) as any;
const text = (value: string) => ({ type: "text", value }) as any;
const shown = (nodes: any[], options?: ViewerPolicyOptions) => {
  const tree = { type: "root", children: nodes };
  rehypeViewerPolicy(options)(tree);
  return tree.children;
};
const OUTSIDE = "https://outside.test/a.png";

test("글자를 거르는 단계를 지나온 위험한 태그도 그리지 않는다", () => {
  for (const tag of ["script", "style", "object", "embed", "base", "meta", "link", "template"]) {
    expect(shown([el(tag, {}, text("가"))])).toEqual([]);
  }
  expect(shown([el("iframe", { srcDoc: "<p>가</p>" }), el("iframe", { src: "https://outside.test/" })])).toEqual([]);
});

test("모르는 태그는 벗기고 안의 글은 남긴다", () => {
  expect(shown([el("x-box", {}, el("script"), text("가"))])).toEqual([text("가")]);
});

test("동작과 주소 바꿔치기 속성은 빼고 나머지는 둔다", () => {
  const [link, form, svg] = shown([
    el("a", { href: "javascript:go()", onClick: "go()", title: "설명", className: ["chip"], dataId: "1" }),
    el("form", { action: "https://outside.test" }, el("button", { formAction: "javascript:go()" })),
    el("svg", { viewBox: "0 0 1 1" }, el("a", { xLinkHref: "javascript:go()" })),
  ]);
  expect(link.properties).toEqual({ title: "설명", className: ["chip"], dataId: "1" });
  expect([form.properties, form.children[0].properties]).toEqual([{}, {}]);
  expect([svg.properties, svg.children[0].properties]).toEqual([{ viewBox: "0 0 1 1" }, {}]);
});

test("편집기가 만드는 서식과 표, 체크박스, 유튜브는 그대로다", () => {
  const kept = [
    el("td", { colSpan: 2, style: "text-align: center" }),
    el("input", { type: "checkbox", checked: true, disabled: true }),
    el("li", { className: ["task-list-item"] }),
    el("code", { className: ["language-html-app:auto"] }, text("<script>코드</script>")),
    el("img", { src: OUTSIDE, alt: "그림", width: "50%" }),
  ];
  expect(shown(kept).map(({ tagName, properties }: any) => [tagName, properties])).toEqual(kept.map(({ tagName, properties }) => [tagName, properties]));
  const [frame] = shown([el("iframe", { src: "https://www.youtube.com/embed/abcdefghijk", srcDoc: "x" })]);
  expect(frame.properties.src).toContain("/embed/abcdefghijk");
  expect(frame.properties.srcDoc).toBeUndefined();
  expect(frame.properties.sandbox).toBeTruthy();
});

describe("Alter가 쓴 글의 그림", () => {
  const options = { outsideMedia: "link" } as const;

  test("바깥 그림은 불러오지 않고 링크로 보인다", () => {
    const [named, embed, video] = shown([el("img", { src: OUTSIDE, alt: "점수표" }), el("img", { src: OUTSIDE, alt: "embed:400" }), el("video", { poster: OUTSIDE }, el("source", { src: OUTSIDE }))], options);
    expect([named.tagName, named.properties, named.children[0].value]).toEqual(["a", { href: OUTSIDE }, "점수표"]);
    expect([embed.tagName, embed.children[0].value]).toEqual(["a", "outside.test"]);
    expect(video.tagName).toBe("a");
  });

  test("이 앱의 그림과 글에 담긴 그림은 그린다", () => {
    for (const src of ["/a.png", `${window.location.origin}/b.png`, "data:image/png;base64,AAAA", "blob:x"]) {
      expect(isOwnMedia(src)).toBe(true);
      expect(shown([el("img", { src })], options)[0].tagName).toBe("img");
    }
    for (const src of ["//outside.test/a.png", "data:text/html,x", "https://", ""]) expect(isOwnMedia(src)).toBe(false);
  });

  test("초안 미리보기의 바깥 그림도 링크가 된다", () => {
    expect(linkOutsideMedia(`가 ![점수](${OUTSIDE} "t") ![](/a.png)`)).toBe(`가 [점수](${OUTSIDE}) ![](/a.png)`);
    expect(linkOutsideMedia(`<img alt='나' src='${OUTSIDE}'>`)).toBe(`[나](${OUTSIDE})`);
    expect(linkOutsideMedia(`![a][r]\n\n[r]: ${OUTSIDE}`)).toBe(`[a][r]\n\n[r]: ${OUTSIDE}`);
  });
});
