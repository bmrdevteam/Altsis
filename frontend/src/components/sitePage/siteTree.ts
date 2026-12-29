import { elementClip, pasteHtml, pasteOp } from "./ieum/elementClip";
import { moveTarget } from "./ieum/moveTarget";
import { HtmlOp } from "./ieum/ops";
import { childrenOf, elementCovering, ElementEntry, ParseMap } from "./ieum/parseMap";

export const FRAME_TAGS = /^(?:html|head|body)$/;
/** 글의 그 자리에서 시작하는 요소의 번호 */
export const startingAt = (map: ParseMap, at: number): number | null => {
  const entry = elementCovering(map, at, at + 1);
  return entry && !FRAME_TAGS.test(entry.tag) ? entry.sid : null;
};

/** 글 요소: 안에 다른 글 요소를 넣을 수 없다 */
const TEXTUAL = /^(?:p|h[1-6]|a|button|span|strong|em|b|i|u|s|small|mark|code|sub|sup)$/;

const parentOf = (map: ParseMap, entry: ElementEntry | undefined) =>
  entry && entry.parentSid !== null ? map.bySid.get(entry.parentSid) : undefined;

/** 옮기고 지우고 복제할 덩어리. 표의 칸 하나만 그러면 표가 깨지므로 칸은 그 줄로 본다. */
export const unitOf = (map: ParseMap, sid: number): ElementEntry | undefined => {
  let entry = map.bySid.get(sid);
  while (entry && /^t[dh]$/.test(entry.tag)) entry = parentOf(map, entry);
  return entry;
};

/** 고른 것들의 덩어리. 같은 줄의 칸 여럿은 줄 하나다. */
export const unitsOf = (map: ParseMap, sids: number[]): number[] =>
  Array.from(new Set(sids.map((sid) => unitOf(map, sid)?.sid))).filter((sid): sid is number => sid !== undefined);

/** 바로 앞이나 뒤의 형제 */
export const besideOf = (map: ParseMap, entry: ElementEntry | undefined, step: -1 | 1): ElementEntry | undefined => {
  if (!entry || entry.parentSid === null) return undefined;
  const list = childrenOf(map, entry.parentSid);
  return list[list.indexOf(entry) + step];
};

/** 복제: 고른 것들의 마지막 다음에 */
export const copyOp = (text: string, map: ParseMap, sids: number[]): HtmlOp | null => {
  const last = map.bySid.get(sids[sids.length - 1]);
  const clip = elementClip(text, map, sids);
  const html = clip && pasteHtml(text, clip, (own) => own);
  return last && html ? { op: "insert_html", sid: last.sid, position: "after", html: `\n${html}` } : null;
};

/** 요소가 든 맨 바깥 칸. 문서 전체를 main 하나가 감싸면 그 안에서 찾는다. */
export const sectionOf = (map: ParseMap, entry: ElementEntry | undefined): ElementEntry | undefined => {
  const parent = parentOf(map, entry);
  return !parent || /^(?:body|main)$/.test(parent.tag) ? entry : sectionOf(map, parent);
};

const isInside = (map: ParseMap, entry: ElementEntry, box: ElementEntry): boolean => {
  for (let at = parentOf(map, entry); at; at = parentOf(map, at)) if (at === box) return true;
  return false;
};

/** 새 칸이 들어갈 자리: 고른 것이 든 칸 다음, 보이는 쪽(home) 밖이면 그 쪽의 끝 */
export const sectionOp = (map: ParseMap, entry: ElementEntry | undefined, home: ElementEntry | undefined, html: string): HtmlOp | null =>
  home && !(entry && isInside(map, entry, home))
    ? { op: "insert_html", sid: home.sid, position: "append", html }
    : pasteOp(map, sectionOf(map, entry), html);

/** 새 요소가 들어갈 자리: 고른 것 다음, 칸을 골랐으면 그 칸 안의 끝 */
export const placeOp = (map: ParseMap, entry: ElementEntry, html: string): HtmlOp | null => {
  if (entry.tag === "section" && sectionOf(map, entry) === entry) return { op: "insert_html", sid: entry.sid, position: "append", html };
  let anchor = entry;
  for (let at: ElementEntry | undefined = entry; at; at = parentOf(map, at)) if (TEXTUAL.test(at.tag)) anchor = at;
  return pasteOp(map, anchor, html);
};

/** 맨 바깥 칸인가. 요소는 칸 안에 있어야 여백과 너비가 맞는다. */
const isSection = (map: ParseMap, entry: ElementEntry | undefined) => entry?.tag === "section" && sectionOf(map, entry) === entry;

/** 요소가 칸에 혼자 들어 있으면 그 칸. 요소만 빼면 빈 칸이 남으므로 칸째 옮기고 지운다. */
const wholeOf = (text: string, map: ParseMap, entry: ElementEntry): ElementEntry => {
  const parent = parentOf(map, entry);
  const alone = parent && isSection(map, parent) && text.slice(...parent.inner).trim() === text.slice(...entry.range).trim();
  return alone ? parent : entry;
};

/** 지우기 */
export const removeOp = (text: string, map: ParseMap, entry: ElementEntry): HtmlOp => ({
  op: "remove",
  sid: wholeOf(text, map, entry).sid,
});

/** 옆 칸의 가까운 끝. 옮기는 요소가 칸 밖으로 나가지 않게 한다. */
const edgeOf = (map: ParseMap, section: ElementEntry | undefined, position: "before" | "after"): ElementEntry | undefined => {
  const children = section ? childrenOf(map, section.sid) : [];
  return position === "before" ? children[0] : children[children.length - 1];
};

/** 위아래로 한 자리. 칸의 끝에 있던 요소는 옆 칸으로 들어간다. */
export const stepOp = (text: string, map: ParseMap, entry: ElementEntry, step: -1 | 1): HtmlOp | null => {
  const whole = wholeOf(text, map, entry);
  const target = moveTarget(map, whole.sid, step);
  const over = target && map.bySid.get(target.ref_sid);
  // main 밖이나 쪽과 쪽 사이로는 나가지 않는다
  if (!target || !over || over.tag === "main") return null;
  if (over !== parentOf(map, whole) || !isSection(map, over)) return { op: "move", sid: whole.sid, ...target };
  const sections = childrenOf(map, over.parentSid as number);
  const beside = sections[sections.indexOf(over) + step];
  if (!isSection(map, beside)) return null;
  const position = step < 0 ? "after" : "before";
  const edge = edgeOf(map, beside, position);
  return edge ? { op: "move", sid: whole.sid, position, ref_sid: edge.sid } : null;
};

/** 끌어다 놓기. 칸의 여백에 놓으면 그 칸의 가까운 끝에 들어가고, 비게 된 칸은 함께 없앤다. */
export const dropOps = (text: string, map: ParseMap, entry: ElementEntry | undefined, position: "before" | "after", over: ElementEntry | undefined): HtmlOp[] => {
  if (!entry || !over) return [];
  const target = isSection(map, over) && !isSection(map, entry) ? edgeOf(map, over, position) : over;
  if (!target || target === entry || target.tag === "main") return [];
  const whole = wholeOf(text, map, entry);
  if (whole === entry) return [{ op: "move", sid: entry.sid, position, ref_sid: target.sid }];
  return [
    { op: "insert_html", sid: target.sid, position, html: text.slice(...entry.range) },
    { op: "remove", sid: whole.sid },
  ];
};
