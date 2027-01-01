/**
 * 그리기 직전의 나무에서 허락한 태그와 속성만 남기는 rehype 플러그인. rehypeRaw 바로 뒤에 둔다.
 *
 * 글자를 거르는 단계(preprocessMarkdownForViewer)는 코드로 보이는 곳을 빼 두었다가 되돌린다. 마크다운이 코드로 읽는 곳과
 * 그 단계가 코드로 본 곳이 다르면(문단을 넘는 백틱 등) 거르지 않은 태그가 그대로 들어온다. 무엇이 태그인지 정해진 뒤에
 * 한 번 더 보아야 어긋날 곳이 없다.
 */
import DOMPurify from "dompurify";
import { isOwnMedia, mediaLabel } from "./outsideMedia";
import { sanitizeMarkdownInlineStyle } from "./sanitizeMarkdownInlineStyle";
import { FRAME_REFERRER, FRAME_SANDBOX, isTrustedYouTubeFrame, PURIFY_CONFIG } from "./viewerPolicy";

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

export type ViewerPolicyOptions = {
  /** link면 바깥 그림을 저절로 불러오지 않고 링크로 보인다(Alter가 쓴 글). */
  outsideMedia?: "show" | "link";
};

/** 안의 글까지 통째로 빼는 태그 */
const GONE = new Set(["script", "style", "noscript", "template", "object", "embed", "applet", "frame", "frameset", "base", "meta", "link", "title", "foreignobject"]);
const MEDIA = new Set(["img", "image", "picture", "source", "video", "audio", "track"]);
/** 그림·소리의 다른 주소. src 하나만 보면 되도록 두지 않는다. */
const EXTRA_ADDRESS = new Set(["srcset", "poster", "background", "srcdoc", "action", "formaction", "ping"]);

const createPolicy = () => {
  const purifier = DOMPurify(window);
  purifier.setConfig(PURIFY_CONFIG);
  let tags: Record<string, boolean> = {};
  purifier.addHook("uponSanitizeElement", (_node, data) => {
    tags = data.allowedTags;
  });
  purifier.sanitize("<p></p>");
  return {
    allowsTag: (tag: string) => tags[tag] === true,
    allowsAttribute: (tag: string, name: string, value: string) => purifier.isValidAttribute(tag, name, value),
  };
};
let policy: ReturnType<typeof createPolicy> | undefined;

/** hast의 속성 이름(className·dataId·xLinkHref)을 HTML에 적는 이름들로. 둘 가운데 하나라도 허락한 이름이면 된다. */
const attributeNames = (property: string): string[] => {
  if (property === "className") return ["class"];
  if (property === "htmlFor") return ["for"];
  const dashed = property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  return /^(?:data|aria)[-A-Z]/.test(property) ? [dashed] : [property.toLowerCase(), dashed, property.toLowerCase().replace(/^(xlink|xml)(?=[a-z])/, "$1:")];
};

const textOf = (value: unknown): string => (Array.isArray(value) ? value.join(" ") : value === true ? "" : String(value));

const safeProperties = (tag: string, properties: Record<string, unknown> = {}) => {
  const kept: Record<string, unknown> = {};
  for (const [property, value] of Object.entries(properties)) {
    if (value === null || value === undefined || value === false) continue;
    const names = attributeNames(property);
    if (names.some((name) => EXTRA_ADDRESS.has(name))) continue;
    if (property === "style") {
      const safe = sanitizeMarkdownInlineStyle(tag, textOf(value));
      if (safe) kept.style = safe;
    } else if (names.some((name) => policy!.allowsAttribute(tag, name, textOf(value)))) {
      kept[property] = value;
    }
  }
  return kept;
};

const sourceOf = ({ src, href, xLinkHref }: Record<string, unknown> = {}) => textOf(src ?? href ?? xLinkHref ?? "");

const outsideLink = (node: HastNode): HastNode[] => {
  const src = sourceOf(node.properties);
  if (!src) return [];
  return [{ type: "element", tagName: "a", properties: safeProperties("a", { href: src }), children: [{ type: "text", value: mediaLabel(src, textOf(node.properties?.alt ?? "")) }] }];
};

const cleaned = (nodes: HastNode[] = [], options: ViewerPolicyOptions): HastNode[] =>
  nodes.flatMap((node): HastNode[] => {
    if (node.type === "text") return [node];
    if (node.type !== "element") return [];
    const tag = (node.tagName || "").toLowerCase();
    if (GONE.has(tag)) return [];
    if (tag === "iframe") {
      if (!isTrustedYouTubeFrame(textOf(node.properties?.src ?? ""))) return [];
      return [{ ...node, properties: { ...safeProperties(tag, node.properties), sandbox: FRAME_SANDBOX, referrerPolicy: FRAME_REFERRER }, children: [] }];
    }
    const children = cleaned(node.children, options);
    if (!policy!.allowsTag(tag)) return children;
    if (options.outsideMedia === "link" && (MEDIA.has(tag) || (tag === "input" && node.properties?.src))) {
      const src = sourceOf(node.properties);
      if (tag !== "picture" && !isOwnMedia(src)) return [...outsideLink(node), ...children];
    }
    return [{ ...node, properties: safeProperties(tag, node.properties), children }];
  });

export const rehypeViewerPolicy = (options: ViewerPolicyOptions = {}) => (tree: HastNode) => {
  policy ??= createPolicy();
  tree.children = cleaned(tree.children, options);
};
