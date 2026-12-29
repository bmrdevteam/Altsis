/** Word 문서의 용지(구역 설정)와 머리글·바닥글·각주 파일. docx.js가 묶는다. */
const MAIN = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const TYPES = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
/** 1mm = 1440/25.4 트윕 */
const twips = (mm) => Math.round((mm * 1440) / 25.4);
const A4 = { short: 11906, long: 16838 };
const SMALL = '<w:rPr><w:sz w:val="18"/></w:rPr>';

const text = (value, xmlText) => `<w:r>${SMALL}<w:t xml:space="preserve">${xmlText(value)}</w:t></w:r>`;
const field = (name) => `<w:fldSimple w:instr=" ${name} "><w:r>${SMALL}<w:t>1</w:t></w:r></w:fldSimple>`;

/**
 * @param {ReturnType<import("./documentBlocks.js").sanitizePage>} page 없으면 예전 모양(머리글·쪽 번호 없음)
 * @param {(value: string) => string} xmlText
 * @returns {{ section: string, files: { name: string, data: string }[], relations: string, types: string }}
 */
export const pageParts = (page, xmlText) => {
  if (!page) {
    return {
      section: `<w:sectPr><w:pgSz w:w="${A4.short}" w:h="${A4.long}"/><w:pgMar w:top="1440" w:right="1300" w:bottom="1440" w:left="1300" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>`,
      files: [],
      relations: "",
      types: "",
    };
  }
  const { landscape, margin, header, footer, number } = page;
  const [width, height] = landscape ? [A4.long, A4.short] : [A4.short, A4.long];
  const [top, side] = [twips(margin.top), twips(margin.side)];
  const body = width - side * 2;
  const parts = [];
  const add = (kind, type, inner) => {
    const name = `${kind}${parts.length + 1}.xml`;
    const tag = kind === "header" ? "hdr" : "ftr";
    parts.push({ kind, type, name, data: `${HEAD}<w:${tag} xmlns:w="${MAIN}"><w:p>${inner}</w:p></w:${tag}>` });
  };
  const headerLine = `<w:pPr><w:jc w:val="center"/></w:pPr>${text(header, xmlText)}`;
  // 바닥글은 왼쪽, 쪽 번호는 가운데
  const footerLine = (numbered) =>
    `<w:pPr><w:tabs><w:tab w:val="center" w:pos="${Math.round(body / 2)}"/></w:tabs></w:pPr>${text(footer, xmlText)}` +
    (numbered ? `<w:r><w:tab/></w:r>${field("PAGE")}${text(" / ", xmlText)}${field("NUMPAGES")}` : "");
  if (header) add("header", "default", headerLine);
  if (footer || number !== "none") add("footer", "default", footerLine(number !== "none"));
  const isFirstApart = number === "auto";
  if (isFirstApart && header) add("header", "first", headerLine);
  if (isFirstApart) add("footer", "first", footerLine(false));
  const references = parts.map(({ kind, type }, at) => `<w:${kind}Reference w:type="${type}" r:id="rPage${at + 1}"/>`).join("");
  const edge = Math.round(top / 2);
  return {
    section:
      `<w:sectPr>${references}<w:pgSz w:w="${width}" w:h="${height}"${landscape ? ' w:orient="landscape"' : ""}/>` +
      `<w:pgMar w:top="${top}" w:right="${side}" w:bottom="${top}" w:left="${side}" w:header="${edge}" w:footer="${edge}" w:gutter="0"/>${isFirstApart ? "<w:titlePg/>" : ""}</w:sectPr>`,
    files: parts.map(({ name, data }) => ({ name: `word/${name}`, data })),
    relations: parts.map(({ kind, name }, at) => `<Relationship Id="rPage${at + 1}" Type="${OFFICE}/${kind}" Target="${name}"/>`).join(""),
    types: parts.map(({ kind, name }) => `<Override PartName="/word/${name}" ContentType="${TYPES}.${kind}+xml"/>`).join(""),
  };
};

/** 각주의 글들. Word는 구분선 두 가지(-1, 0번)를 함께 두어야 연다. 각주는 1번부터다 */
export const footnoteParts = (notes, xmlText) => {
  if (!notes.length) return { files: [], relations: "", types: "" };
  const line = (id, type, tag) => `<w:footnote w:type="${type}" w:id="${id}"><w:p><w:r><w:${tag}/></w:r></w:p></w:footnote>`;
  const items = notes.map(
    (note, at) =>
      `<w:footnote w:id="${at + 1}"><w:p><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r>${text(` ${note}`, xmlText)}</w:p></w:footnote>`,
  );
  return {
    files: [{ name: "word/footnotes.xml", data: `${HEAD}<w:footnotes xmlns:w="${MAIN}">${line(-1, "separator", "separator")}${line(0, "continuationSeparator", "continuationSeparator")}${items.join("")}</w:footnotes>` }],
    relations: `<Relationship Id="rNotes" Type="${OFFICE}/footnotes" Target="footnotes.xml"/>`,
    types: `<Override PartName="/word/footnotes.xml" ContentType="${TYPES}.footnotes+xml"/>`,
  };
};

/** 목차. 쪽 번호는 Word가 셈하므로 열 때 새로 만들게(dirty) 하고, 그 전에 보일 제목을 넣어 둔다 */
export const tocXml = (entries, xmlText) => {
  const mark = (kind, extra = "") => `<w:r><w:fldChar w:fldCharType="${kind}"${extra}/></w:r>`;
  const begin = `${mark("begin", ' w:dirty="true"')}<w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>${mark("separate")}`;
  const lines = entries.length ? entries : [{ level: 1, text: "" }];
  return lines
    .map(({ level, text: label }, at) => `<w:p><w:pPr><w:ind w:left="${(level - 1) * 300}"/></w:pPr>${at ? "" : begin}<w:r><w:t xml:space="preserve">${xmlText(label)}</w:t></w:r>${at === lines.length - 1 ? mark("end") : ""}</w:p>`)
    .join("");
};
