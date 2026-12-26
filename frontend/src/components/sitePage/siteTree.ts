import { pasteOp } from "./ieum/elementClip";
import { HtmlOp } from "./ieum/ops";
import { ElementEntry, ParseMap } from "./ieum/parseMap";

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
