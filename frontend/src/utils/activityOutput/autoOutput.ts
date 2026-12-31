/** 문항만 보고 기본 문서를 만든다(「자동 만들기」): 결재란, 제목, 답 표, 붙임, 날짜와 서명, 받는 곳. */
import i18n from "i18n";
import { attributeText } from "components/markdown/extensions/attributeText";
import type { TOutputField } from "./fill";
import { approvalHtml, markHtml } from "./marks";

const HEAD = "background-color: #f1f2f4";
const LONG = ["textarea", "checkbox", "multiSelect", "link", "location", "file", "circulation"];
const LEFT_OUT = ["content", "aiChat", "approval", "docResponse", "signature", "drawing"];

const mark = (field: TOutputField, kind: "field" | "boxes" = "field") => markHtml({ kind, fieldId: String(field._id) }, field.label);
const th = (text: string) => `<th colwidth="100" style="${HEAD}"><p>${attributeText(text)}</p></th>`;
const td = (html: string, wide = false) => `<td${wide ? ' colspan="3" colwidth="225,100,225"' : ' colwidth="225"'}><p>${html}</p></td>`;
const centered = (html: string) => `<p style="text-align: center">${html}</p>`;
const right = (html: string) => `<p style="text-align: right">${html}</p>`;

export const autoOutput = (title: string, allFields: TOutputField[]): string => {
  // 받는 사람이 나중에 적는 칸(처리 상태 등)은 낸 사람의 문서에 넣지 않는다. 필요하면 만든 사람이 꽂는다
  const fields = allFields.filter((field) => field.label?.trim() && field.permission !== "owner");
  const answers = fields.filter((field) => !LEFT_OUT.includes(field.type));
  const rows: string[] = [];
  let waiting: TOutputField | null = null;
  const flush = (next?: TOutputField) => {
    if (!waiting) return;
    rows.push(next ? `<tr>${th(waiting.label)}${td(mark(waiting))}${th(next.label)}${td(mark(next))}</tr>` : `<tr>${th(waiting.label)}${td(mark(waiting), true)}</tr>`);
    waiting = null;
  };
  for (const field of answers) {
    if (LONG.includes(field.type)) {
      flush();
      rows.push(`<tr>${th(field.label)}${td(mark(field), true)}</tr>`);
    } else if (waiting) flush(field);
    else waiting = field;
  }
  flush();
  const signatures = fields.filter((field) => field.type === "signature");
  const submitter = markHtml({ kind: "submitter" }, i18n.t("forms:output.auto.submitter"));
  const school = markHtml({ kind: "school" }, i18n.t("forms:output.auto.school"));
  return [
    ...allFields.filter((field) => field.type === "approval").map((field) => approvalHtml(String(field._id))),
    `<h1 style="text-align: center">${attributeText(title) || i18n.t("forms:output.auto.title")}</h1>`,
    rows.length ? `<table><tbody>${rows.join("")}</tbody></table>` : "",
    ...fields.filter((field) => field.type === "docResponse" || field.type === "drawing").flatMap((field) => [`### ${attributeText(field.label)}`, mark(field)]),
    "<p></p>",
    centered(markHtml({ kind: "submittedAt" }, i18n.t("forms:output.auto.submittedAt"))),
    ...(signatures.length ? signatures.map((field) => right(`${attributeText(field.label)} ${mark(field)}`)) : [right(submitter)]),
    `<h2 style="text-align: center">${i18n.t("forms:output.auto.addressee", { school: "%s" }).replace("%s", school)}</h2>`,
  ]
    .filter(Boolean)
    .join("\n\n");
};
