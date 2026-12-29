/** xlsx의 메모(comments)를 시트 문서의 것과 서로 옮긴다. 엑셀은 메모의 글과, 메모 상자를 그릴 옛 그림 파일(VML)을 따로 둔다. */
import { rangeName, rangeOfName, TBookNote } from "./book";
import { child, childrenOf, TXmlNode, xmlText } from "./xml";

const spotOf = (ref: string | undefined) => {
  const range = rangeOfName(ref ?? "");
  return range && { row: range.startRow, column: range.startColumn };
};

/** @param richText 꾸밈이 섞인 글에서 글자만 */
export const readNotes = (xml: TXmlNode, richText: (node: TXmlNode | undefined) => string): TBookNote[] =>
  childrenOf(child(child(xml, "comments"), "commentList"), "comment").flatMap((node) => {
    const spot = spotOf(node.attrs.ref);
    const text = richText(child(node, "text")).trim();
    return spot && text ? { ...spot, text } : [];
  });

/** 주고받은 댓글(threadedComments). 답글은 같은 칸의 메모에 줄을 바꿔 잇는다 */
export const readThreads = (xml: TXmlNode): TBookNote[] => {
  const found = new Map<string, TBookNote>();
  for (const node of childrenOf(child(xml, "ThreadedComments"), "threadedComment")) {
    const spot = spotOf(node.attrs.ref);
    const text = child(node, "text")?.text.trim();
    if (!spot || !text) continue;
    const before = found.get(node.attrs.ref);
    found.set(node.attrs.ref, { ...spot, text: before ? `${before.text}\n${text}` : text });
  }
  return Array.from(found.values());
};

const inOrder = (notes: TBookNote[]) => notes.slice().sort((a, b) => a.row - b.row || a.column - b.column);
const refOf = ({ row, column }: TBookNote) => rangeName({ startRow: row, startColumn: column, endRow: row, endColumn: column });

export const notesXml = (notes: TBookNote[]): string =>
  `<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><authors><author></author></authors><commentList>` +
  `${inOrder(notes).map((note) => `<comment ref="${refOf(note)}" authorId="0"><text><t xml:space="preserve">${xmlText(note.text)}</t></text></comment>`).join("")}</commentList></comments>`;

const LINE = 18;
const LETTERS = 16;
/** 메모 상자의 크기(pt). 글이 길면 아래로 늘린다 */
const heightOf = (text: string) => Math.min(300, 24 + LINE * text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / LETTERS)), 0));

export const notesVml = (notes: TBookNote[]): string =>
  '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
  '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>' +
  inOrder(notes)
    .map(
      ({ row, column, text }, at) =>
        `<v:shape id="_x0000_s${1025 + at}" type="#_x0000_t202" style="position:absolute;width:150pt;height:${heightOf(text)}pt;z-index:${at + 1};visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto">` +
        '<v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"/>' +
        `<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${column + 1}, 12, ${Math.max(0, row - 1)}, 8, ${column + 4}, 12, ${Math.max(0, row - 1) + Math.ceil(heightOf(text) / LINE)}, 8</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${row}</x:Row><x:Column>${column}</x:Column></x:ClientData></v:shape>`,
    )
    .join("") +
  "</xml>";
