import { pasteOp } from "./ieum/elementClip";
import { moveTarget } from "./ieum/moveTarget";
import { HtmlOp } from "./ieum/ops";
import { childrenOf, ElementEntry, ParseMap } from "./ieum/parseMap";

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

/** 요소가 든 맨 바깥 칸. 문서 전체를 main 하나가 감싸면 그 안에서 찾는다. */
export const sectionOf = (map: ParseMap, entry: ElementEntry | undefined): ElementEntry | undefined => {
  const parent = parentOf(map, entry);
  return !parent || /^(?:body|main)$/.test(parent.tag) ? entry : sectionOf(map, parent);
};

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
  if (!target || !over) return null;
  if (over !== parentOf(map, whole) || !isSection(map, over)) return { op: "move", sid: whole.sid, ...target };
  const sections = childrenOf(map, over.parentSid as number);
  const beside = sections[sections.indexOf(over) + step];
  if (!isSection(map, beside)) return null;
  const position = step < 0 ? "after" : "before";
  const edge = edgeOf(map, beside, position);
  return edge ? { op: "move", sid: whole.sid, position, ref_sid: edge.sid } : null;
};

/** 끌어다 놓기. 칸의 여백에 놓으면 그 칸의 가까운 끝에 들어가고, 비게 된 칸은 함께 없앤다. */
export const dropOps = (text: string, map: ParseMap, entry: ElementEntry, position: "before" | "after", over: ElementEntry): HtmlOp[] => {
  const target = isSection(map, over) && !isSection(map, entry) ? edgeOf(map, over, position) : over;
  if (!target || target === entry) return [];
  const whole = wholeOf(text, map, entry);
  if (whole === entry) return [{ op: "move", sid: entry.sid, position, ref_sid: target.sid }];
  return [
    { op: "insert_html", sid: target.sid, position, html: text.slice(...entry.range) },
    { op: "remove", sid: whole.sid },
  ];
};
