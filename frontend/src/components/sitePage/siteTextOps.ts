import { TextEditCommit, TextRange } from "./ieum/inspectorProtocol";
import { HtmlOp } from "./ieum/ops";
import { releaseLive } from "./siteLive";
import { TSiteSource } from "./siteSource";

type TFollow = "landed" | "same" | "none";
type TPicked = { sid: number | undefined; tag: string | undefined; words: TextRange | null };

/** 화면에서 친 글을 문서에 적는 작업 */
export const textOp = (edit: TextEditCommit): HtmlOp =>
  edit.type === "gx:textEditCommit"
    ? { op: "set_text_node", sid: edit.sid, index: edit.textNodeIndex, text: edit.newText }
    : { op: "set_inner_html", sid: edit.sid, html: releaseLive(edit.html) };

/** 고른 것에 링크를 걸거나(url) 떼는("") 작업. 낱말을 고르지 않았으면 고른 것 전체가 링크가 된다. */
export const linkOps = (site: TSiteSource, { sid, tag, words }: TPicked, url: string): { ops: HtmlOp[]; follow: TFollow } | null => {
  const map = site.map();
  const at = words?.sid ?? sid;
  let anchor = at === undefined ? undefined : map.bySid.get(at);
  while (anchor && anchor.tag !== "a") anchor = anchor.parentSid === null ? undefined : map.bySid.get(anchor.parentSid);
  if (anchor && url) return { ops: [{ op: "set_attr", sid: anchor.sid, name: "href", value: url }], follow: "same" };
  if (anchor) return { ops: [{ op: "unwrap", sid: anchor.sid }], follow: "none" };
  if (!url) return null;
  if (words) {
    return {
      ops: [{ op: "wrap_text", sid: words.sid, index: words.textNodeIndex, start: words.start, end: words.end, tag: "a", attrs: { href: url } }],
      follow: "landed",
    };
  }
  const entry = sid === undefined ? undefined : map.bySid.get(sid);
  if (!entry) return null;
  const box = document.createElement("a");
  box.setAttribute("href", url);
  const [open] = box.outerHTML.split("</a>");
  const image = tag === "img";
  const html = `${open}${site.text().slice(...(image ? entry.range : entry.inner))}</a>`;
  return { ops: [image ? { op: "replace_element", sid: entry.sid, html } : { op: "set_inner_html", sid: entry.sid, html }], follow: "landed" };
};
