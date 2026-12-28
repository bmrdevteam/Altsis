/**
 * 홈페이지의 요소를 끌어 놓은 자리에 두기. 글의 차례는 그대로 두고 제자리에서 얼마나 옮겼는지만 적는다(position: relative).
 * 가로는 담긴 칸에서 남는 너비에 견준 몫으로 적어, 화면 너비가 달라져도 칸 안에 남는다. 휴대폰에서는 제자리로 돌아간다(FREE_CSS).
 */
import { HtmlOp } from "./ieum/ops";
import { ParseMap } from "./ieum/parseMap";
import type { TStyles } from "./siteState";

/** 옮긴 요소의 표시. 스타일에 함께 적어, 복사해도 따라간다. */
const MARK = "--free";
/** 이보다 좁은 화면에서는 제자리에 보인다. siteStyle.ts의 휴대폰 너비와 같다. */
const NARROW = 640;
const FREE_CSS = `@media (max-width: ${NARROW}px) { [style*="${MARK}"] { left: auto !important; top: auto !important; } }`;

const SNAP = 6;
const TEXT = /^(?:P|H[1-6]|UL|OL|BLOCKQUOTE)$/;
/** 제 부모를 벗어나면 뜻이 없어지는 것들. 이것과 맨 바깥의 칸은 전처럼 차례를 바꾼다. */
const PART = /^(?:LI|D[TD]|T[RDH]|THEAD|TBODY|TFOOT|CAPTION|SUMMARY|OPTION)$/;
const PROPS = ["position", "left", "top", "z-index", MARK, "width", "max-width", "margin-left", "margin-right"];

export const isFree = (element: Element | null) => !!(element as HTMLElement | null)?.style?.getPropertyValue(MARK);

export const canFree = (element: HTMLElement): boolean => {
  const view = element.ownerDocument.defaultView!;
  return (
    view.innerWidth > NARROW &&
    !!element.parentElement &&
    !/^(?:SECTION|HEADER|FOOTER|MAIN|NAV)$/.test(element.tagName) &&
    !PART.test(element.tagName) &&
    !/^(?:BODY|MAIN)$/.test(element.parentElement.tagName) &&
    /^(?:static|relative|)$/.test(view.getComputedStyle(element).position)
  );
};

/** 옮긴 거리(px)를 담긴 칸의 너비가 달라져도 맞는 값으로 */
export const leftOf = (moved: number, box: number, width: number): string => {
  if (Math.abs(moved) < 0.5) return "0px";
  const spare = box - width;
  if (spare >= 24) return `calc((100% - ${Math.round(width)}px) * ${Number((moved / spare).toFixed(4))})`;
  return box > 0 ? `${Number(((moved / box) * 100).toFixed(2))}%` : `${Math.round(moved)}px`;
};

/** 시작·가운데·끝 가운데 하나가 줄에 가까우면 붙인다. line은 붙은 줄 */
export const snapTo = (start: number, size: number, lines: number[]): { by: number; line: number | null } => {
  let best: { by: number; line: number | null } = { by: 0, line: null };
  let near = SNAP;
  for (const line of lines) {
    for (const edge of [start, start + size / 2, start + size]) {
      if (Math.abs(line - edge) >= near) continue;
      near = Math.abs(line - edge);
      best = { by: line - edge, line };
    }
  }
  return best;
};

const px = (value: string) => parseFloat(value) || 0;

/** 끌기를 시작한다. show는 맞은 줄(화면 자리)을 그린다. */
export const startFree = (element: HTMLElement, at: { x: number; y: number }, scale: number, show: (x: number | null, y: number | null) => void) => {
  const doc = element.ownerDocument;
  const view = doc.defaultView!;
  const { style } = element;
  const before = PROPS.map((name) => [name, style.getPropertyValue(name)] as const);
  const looks = view.getComputedStyle(element);
  const base = { x: looks.position === "relative" ? px(looks.left) : 0, y: looks.position === "relative" ? px(looks.top) : 0 };

  // 한 줄을 다 차지하는 글은 글만큼 줄여야 옆으로 옮길 자리가 생긴다
  if (TEXT.test(element.tagName) && !style.width && looks.display !== "inline" && /^(?:block|flow-root)$/.test(view.getComputedStyle(element.parentElement!).display)) {
    style.width = "fit-content";
    style.maxWidth = "100%";
    if (/center|right|end/.test(looks.textAlign)) style.marginLeft = "auto";
    if (looks.textAlign === "center") style.marginRight = "auto";
  }
  style.position = "relative";
  style.zIndex = "1";
  style.setProperty(MARK, "1");
  const leftAt = (left: string) => {
    style.left = left;
    return element.getBoundingClientRect().left;
  };
  const box = Math.abs(leftAt("100%") - leftAt("0px")) / scale;
  style.left = `${base.x}px`;
  style.top = `${base.y}px`;

  const root = doc.documentElement;
  const scroll = { x: view.scrollX, y: view.scrollY };
  const first = element.getBoundingClientRect();
  const from = { x: first.left + scroll.x, y: first.top + scroll.y };
  const page = { width: root.clientWidth, height: root.scrollHeight };
  const lines: { x: number[]; y: number[] } = { x: [page.width / 2, from.x - base.x * scale], y: [from.y - base.y * scale] };
  Array.from((element.closest("section") ?? element.parentElement!).querySelectorAll("*"))
    .filter((other) => !element.contains(other) && !other.closest("svg"))
    .slice(0, 200)
    .forEach((other) => {
      const { left, top, width, height } = other.getBoundingClientRect();
      if (!width || !height) return;
      lines.x.push(...[left, left + width / 2, left + width].map((x) => x + scroll.x));
      // 담은 칸의 위아래까지 줄로 삼으면 어지럽다
      if (!other.contains(element)) lines.y.push(...[top, top + height / 2, top + height].map((y) => y + scroll.y));
    });
  const keep = (value: number, max: number) => Math.max(0, Math.min(Math.max(0, max), value));
  let moved = base;

  return {
    move: (x: number, y: number) => {
      const spot = {
        x: keep(from.x + x - at.x + view.scrollX - scroll.x, page.width - first.width),
        y: keep(from.y + y - at.y + view.scrollY - scroll.y, page.height - first.height),
      };
      const [sx, sy] = [snapTo(spot.x, first.width, lines.x), snapTo(spot.y, first.height, lines.y)];
      moved = { x: base.x + (spot.x + sx.by - from.x) / scale, y: base.y + (spot.y + sy.by - from.y) / scale };
      style.left = `${moved.x}px`;
      style.top = `${moved.y}px`;
      show(sx.line === null ? null : sx.line - view.scrollX, sy.line === null ? null : sy.line - view.scrollY);
    },
    /** 놓은 자리를 적을 스타일. 그만두었으면 전으로 돌리고 null */
    end: (commit: boolean): TStyles | null => {
      show(null, null);
      const home = Math.abs(moved.x) < 0.5 && Math.abs(moved.y) < 0.5;
      const back = commit && home ? homeStyles(element) : null;
      if (commit && !home) {
        const styles: TStyles = {};
        style.left = leftOf(moved.x, box, element.offsetWidth);
        style.top = `${Math.round(moved.y)}px`;
        PROPS.forEach((name) => (styles[name] = style.getPropertyValue(name) || null));
        return styles;
      }
      before.forEach(([name, value]) => (value ? style.setProperty(name, value) : style.removeProperty(name)));
      return back;
    },
  };
};

/** 제자리로 돌리는 스타일. 옮기느라 줄인 너비도 함께 푼다. */
export const homeStyles = (element: Element | null): TStyles => {
  const shrunk = (element as HTMLElement | null)?.style.width === "fit-content";
  const names = shrunk ? PROPS : PROPS.slice(0, 5);
  return Object.fromEntries(names.map((name) => [name, null]));
};

/** 옮긴 자리를 글에 적는 작업. 처음이면 휴대폰에서 제자리로 돌리는 규칙도 본문 끝에 넣는다. */
export const freeOps = (text: string, map: ParseMap, sid: number, styles: TStyles): HtmlOp[] => {
  const body = map.elements.find(({ tag }) => tag === "body");
  const sheet: HtmlOp[] =
    body && styles[MARK] && !text.includes("<style data-free")
      ? [{ op: "insert_html", sid: body.sid, position: "append", html: `<style data-free="">${FREE_CSS}</style>` }]
      : [];
  return [{ op: "set_style", sid, styles }, ...sheet];
};
