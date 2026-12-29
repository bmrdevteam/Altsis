import { createBlankPptx, ensureBuiltinLayout, openPptx, savePptx, type OpenedPptx } from "@genoffice/pptx-engine";
import { runTxn } from "@genoffice/pptx-ops";

const INDENT = 228600;
const paint =
  '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/>';
const bodyLevel = (size: number, index: number) =>
  `<a:lvl${index + 1}pPr marL="${INDENT * (2 * index + 1)}" indent="-${INDENT}" algn="l"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc>` +
  `<a:spcBef><a:spcPts val="${index ? 500 : 1000}"/></a:spcBef><a:buFont typeface="Arial"/><a:buChar char="&#8226;"/>` +
  `<a:defRPr sz="${size * 100}">${paint}</a:defRPr></a:lvl${index + 1}pPr>`;
/** 제목 40pt 굵게, 본문 24pt부터. 이음오피스의 빈 발표는 글자 크기를 정하지 않아 모두 18pt로 보인다. */
const TEXT_STYLES =
  `<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="4000" b="1">${paint}</a:defRPr></a:lvl1pPr></p:titleStyle>` +
  `<p:bodyStyle>${[24, 20, 18, 16, 16].map(bodyLevel).join("")}</p:bodyStyle><p:otherStyle/></p:txStyles>`;

const PLACE: [type: string, body: string, style: string][] = [
  ["ctrTitle", '<a:bodyPr anchor="b"/>', '<a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="5400"/></a:lvl1pPr></a:lstStyle>'],
  [
    "subTitle",
    "<a:bodyPr/>",
    '<a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="ctr"><a:buNone/><a:defRPr sz="2400"/></a:lvl1pPr></a:lstStyle>',
  ],
  ["title", '<a:bodyPr anchor="ctr"/>', "<a:lstStyle/>"],
];

/** 파워포인트의 기본 짜임(제목, 제목과 내용…)의 자리. 파일에 없으면 넣는다. */
export const ensureLayout = ({ archive, deck }: OpenedPptx, key: string): string | null => {
  const known = new Set(archive.entries.keys());
  const path = ensureBuiltinLayout(archive, deck.size, key);
  if (!path || known.has(path)) return path;
  // 새로 넣은 짜임은 자리만 있고 글 모양이 없다
  const xml = PLACE.reduce(
    (text, [type, body, style]) => text.replace(new RegExp(`(type="${type}"[^]*?)<a:bodyPr/><a:lstStyle/>`), `$1${body}${style}`),
    archive.readText(path) ?? "",
  );
  archive.entries.set(path, Buffer.from(xml, "utf8"));
  return path;
};

/** 새 발표: 제목 쪽 하나 */
export const blankBytes = async (): Promise<Uint8Array> => {
  const opened = await openPptx(await createBlankPptx());
  const master = "ppt/slideMasters/slideMaster1.xml";
  opened.archive.entries.set(
    master,
    Buffer.from((opened.archive.readText(master) ?? "").replace(/<p:txStyles>[^]*<\/p:txStyles>/, TEXT_STYLES), "utf8"),
  );
  const theme = "ppt/theme/theme1.xml";
  const colours = (opened.archive.readText(theme) ?? "")
    .replace(/(<a:accent1><a:srgbClr val=")[0-9A-F]+/, (_, open: string) => `${open}4472C4`)
    .replace(/(<a:accent5><a:srgbClr val=")[0-9A-F]+/, (_, open: string) => `${open}5B9BD5`)
    .replace(/<a:latin typeface="Calibri(?: Light)?"\/>/g, '<a:latin typeface="맑은 고딕"/>');
  opened.archive.entries.set(theme, Buffer.from(colours, "utf8"));
  const layoutPath = ensureLayout(opened, "titleSlide");
  const slide = { target: { slide: 0 } };
  if (layoutPath) runTxn(opened, { ops: [{ op: "addSlideWithLayout", ...slide, layoutPath }] });
  if (opened.deck.slides.length > 1) runTxn(opened, { ops: [{ op: "deleteSlide", ...slide }] });
  return savePptx(opened);
};
