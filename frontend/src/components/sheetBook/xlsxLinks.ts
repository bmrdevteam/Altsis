/** xlsx의 링크(hyperlinks)와 파일끼리의 연결(.rels) */
import { cellValue, rangeName, rangeOfName, TBookLink, TBookSheet } from "./book";
import { child, childrenOf, parseXml, TXmlNode, xmlText } from "./xml";
import type { TZipReader } from "./zip";

/** 한 파일이 가리키는 다른 파일. 바깥이면 target은 적힌 주소 그대로다 */
export type TRelation = { id: string; kind: string; target: string; outside: boolean };

const resolve = (base: string, target: string) => {
  if (target.startsWith("/")) return target.slice(1);
  const path = base.split("/").slice(0, -1);
  for (const step of target.split("/")) {
    if (step === "..") path.pop();
    else if (step !== ".") path.push(step);
  }
  return path.join("/");
};

export const relationsOf = async (zip: TZipReader, part: string): Promise<TRelation[]> => {
  const name = part.replace(/([^/]+)$/, "_rels/$1.rels");
  if (!zip.has(name)) return [];
  return childrenOf(child(parseXml(await zip.text(name)), "Relationships"), "Relationship").map(({ attrs }) => {
    const outside = attrs.TargetMode === "External";
    return { id: attrs.Id, kind: attrs.Type?.split("/").pop() ?? "", target: outside ? attrs.Target : resolve(part, attrs.Target ?? ""), outside };
  });
};

/** 사용자가 눌러 열어도 되는 주소. 파일에는 무엇이든 적혀 있을 수 있다 */
export const isOpenable = (url: string) => /^(?:https?:\/\/|mailto:|tel:)/i.test(url);

/** 한 링크가 덮는 칸의 상한. 열 하나를 통째로 이은 파일도 있다 */
const MAX_LINKED = 2000;

type TPlace = { sheetName: string; cell?: string };
const placeOf = (location: string): TPlace | null => {
  const match = /^#?(?:'((?:[^']|'')+)'|([^'!]+))!\$?([A-Z]+)\$?(\d+)(?::.*)?$/i.exec(location);
  return match ? { sheetName: (match[1] ?? match[2]).replace(/''/g, "'"), cell: `${match[3].toUpperCase()}${match[4]}` } : null;
};

/** 시트의 링크를 읽어 칸에 붙인다. ids는 시트 이름(소문자)과 id. 돌려주는 것은 옮기지 못한 수 */
export const readLinks = (root: TXmlNode | undefined, relations: TRelation[], ids: Map<string, string>, sheet?: TBookSheet): number => {
  let lost = 0;
  for (const { attrs } of childrenOf(child(root, "hyperlinks"), "hyperlink")) {
    const range = rangeOfName(attrs.ref ?? "");
    const target = relations.find(({ id }) => id === attrs.id)?.target;
    const place = !target && attrs.location ? placeOf(attrs.location) : null;
    const id = place && ids.get(place.sheetName.toLowerCase());
    const link: TBookLink | null = target ? { url: attrs.location ? `${target}#${attrs.location}` : target } : id ? { sheet: id, cell: place?.cell } : null;
    if (!range || !link) {
      lost += 1;
      continue;
    }
    let left = MAX_LINKED;
    for (let r = range.startRow; sheet && r <= range.endRow; r += 1) {
      for (let c = range.startColumn; c <= range.endColumn && left; c += 1) {
        left -= 1;
        const cell = sheet.cellData[r]?.[c];
        if (cell) cell.custom = { link };
      }
    }
  }
  return lost;
};

/** @param nameOf 시트 id로 파일에 적을 이름을. @param relate 바깥 주소를 잇고 그 번호를 받는다 */
export const linksXml = (sheet: TBookSheet, nameOf: (id: string) => string | undefined, relate: (url: string) => string): string => {
  const found: string[] = [];
  for (const [r, line] of Object.entries(sheet.cellData)) {
    for (const [c, cell] of Object.entries(line)) {
      const link = cell?.custom?.link;
      const value = cellValue(cell);
      if (!link || (!cell.f && (value === null || value === ""))) continue;
      const [startRow, startColumn] = [Number(r), Number(c)];
      const ref = rangeName({ startRow, startColumn, endRow: startRow, endColumn: startColumn });
      if ("url" in link) found.push(`<hyperlink ref="${ref}" r:id="${relate(link.url)}"/>`);
      else {
        const name = nameOf(link.sheet);
        if (name) found.push(`<hyperlink ref="${ref}" location="${xmlText(`'${name.replace(/'/g, "''")}'!${link.cell ?? "A1"}`)}"/>`);
      }
    }
  }
  return found.length ? `<hyperlinks>${found.join("")}</hyperlinks>` : "";
};
