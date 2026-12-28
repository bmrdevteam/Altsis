/** xlsx의 그림(drawings·media)을 시트 문서의 것과 서로 옮긴다 */
import { columnSize, rowSize, TBookPicture, TBookSheet } from "./book";
import { bytesOfUrl, dataUrl } from "./dataUrl";
import type { TRelation } from "./xlsxLinks";
import { child, TXmlNode } from "./xml";

/** 화면의 1px = 9525 EMU */
const EMU = 9525;
const DEGREE = 60000;
const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp" };
export const extensionOf = (path: string) => /\.(\w+)$/.exec(path)?.[1].toLowerCase() ?? "";

type TSpot = Pick<TBookPicture, "row" | "column" | "x" | "y">;
/** size가 없으면 to까지가 그림이다 */
type TFound = { media: string; from: TSpot; to?: TSpot; size?: { width: number; height: number }; angle: number };

const numberIn = (node: TXmlNode | undefined, name: string) => Number(child(node, name)?.text) || 0;
const spotOf = (node: TXmlNode): TSpot => ({ row: numberIn(node, "row"), column: numberIn(node, "col"), x: numberIn(node, "colOff") / EMU, y: numberIn(node, "rowOff") / EMU });
const sizeOf = (node: TXmlNode | undefined) => (node && { width: Number(node.attrs.cx) / EMU || 0, height: Number(node.attrs.cy) / EMU || 0 }) || undefined;

/** 잘라 낸 것·뒤집은 것은 그대로 보일 수 없어 읽지 않는다 */
const readAnchor = (anchor: TXmlNode, relations: TRelation[]): TFound | null => {
  const pic = child(anchor, "pic");
  const from = child(anchor, "from");
  if (!pic || !from) return null;
  const fill = child(pic, "blipFill");
  const target = relations.find(({ id }) => id === child(fill, "blip")?.attrs.embed);
  const xfrm = child(child(pic, "spPr"), "xfrm");
  const isCropped = Object.values(child(fill, "srcRect")?.attrs ?? {}).some((value) => Number(value));
  if (!target || target.outside || !TYPES[extensionOf(target.target)] || isCropped || xfrm?.attrs.flipH === "1" || xfrm?.attrs.flipV === "1") return null;
  const to = child(anchor, "to");
  const size = sizeOf(child(anchor, "ext"));
  if (!to && !size) return null;
  return { media: target.target, from: spotOf(from), ...(to ? { to: spotOf(to) } : { size }), angle: Math.round((Number(xfrm?.attrs.rot) || 0) / DEGREE) };
};

/** 그림 파일(drawing) 하나에서 옮길 수 있는 그림 */
export const readDrawing = (xml: TXmlNode, relations: TRelation[]): TFound[] => (child(xml, "wsDr")?.children ?? []).flatMap((anchor) => readAnchor(anchor, relations) ?? []);

const between = (from: number, to: number, size: (at: number) => number) => {
  let sum = 0;
  for (let at = from; at < to; at += 1) sum += size(at);
  return sum;
};
export const pictureOf = (sheet: TBookSheet, id: string, { media, from, to, size, angle }: TFound, bytes: Uint8Array): TBookPicture => {
  const { width, height } = to
    ? {
        width: between(from.column, to.column, (c) => columnSize(sheet, c)) + to.x - from.x,
        height: between(from.row, to.row, (r) => rowSize(sheet, r)) + to.y - from.y,
      }
    : size!;
  return { id, src: dataUrl(bytes, TYPES[extensionOf(media)]), ...from, width: Math.max(1, width), height: Math.max(1, height), ...(angle && { angle }) };
};

const DRAWING = "http://schemas.openxmlformats.org/drawingml/2006";
const emu = (pixels: number) => Math.max(0, Math.round(pixels * EMU));

/** @param embed 그림의 내용을 담고 그 연결 번호를 받는다 */
export const drawingXml = (pictures: TBookPicture[], embed: (extension: string, bytes: Uint8Array) => string): string => {
  const anchors = pictures.flatMap(({ src, row, column, x, y, width, height, angle }, at) => {
    const found = bytesOfUrl(src);
    const extension = found && Object.keys(TYPES).find((one) => TYPES[one] === found.type);
    if (!found || !extension) return [];
    const size = `cx="${emu(width)}" cy="${emu(height)}"`;
    return (
      `<xdr:oneCellAnchor><xdr:from><xdr:col>${column}</xdr:col><xdr:colOff>${emu(x)}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${emu(y)}</xdr:rowOff></xdr:from><xdr:ext ${size}/>` +
      `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${at + 2}" name="Picture ${at + 1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
      `<xdr:blipFill><a:blip r:embed="${embed(extension, found.bytes)}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
      `<xdr:spPr><a:xfrm${angle ? ` rot="${Math.round((((angle % 360) + 360) % 360) * DEGREE)}"` : ""}><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>` +
      `</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`
    );
  });
  if (!anchors.length) return "";
  const names = `xmlns:xdr="${DRAWING}/spreadsheetDrawing" xmlns:a="${DRAWING}/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`;
  return `<xdr:wsDr ${names}>${anchors.join("")}</xdr:wsDr>`;
};
