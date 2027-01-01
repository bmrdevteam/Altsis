/**
 * 학원 양식(시간표·강의계획서·출력) 템플릿 화면이 쓰는 셈(#2787). 화면 없이 시험할 수 있게 따로 둔다.
 */
import { issueLabelOf } from "editor/functions/issueFields";
import i18n from "i18n";
import type { EditorKey } from "components/markdown/editorKey";
import { TTemplateKind, TTemplatePreviewRow } from "types/template";
import { FORM_TAB_HASH, TFormTab } from "./formTabs";

/** 양식 관리 화면이 다루는 템플릿 종류(탭 순서와 같다) */
export const FORM_TEMPLATE_KINDS = ["timetable", "syllabus", "print"] as const;
export type TFormTemplateKind = (typeof FORM_TEMPLATE_KINDS)[number];

export const isFormTemplateKind = (
  value: unknown,
): value is TFormTemplateKind =>
  FORM_TEMPLATE_KINDS.includes(value as TFormTemplateKind);

/** 열린 탭이 가리키는 종류. 전체·보관됨 탭은 첫 종류(시간표). */
export const formTemplateKindOfTab = (
  tab: TFormTab | null,
): TFormTemplateKind =>
  isFormTemplateKind(tab) ? tab : FORM_TEMPLATE_KINDS[0];

/** 그 종류 양식이 보이는 탭의 주소 해시 */
export const formTabHashOfKind = (kind: TFormTemplateKind) =>
  `#${FORM_TAB_HASH[kind]}`;

/**
 * 적용할 때 서버에 보낼 값. 출력 양식은 자료 연결 경로에 넣을 학교(지금 학교의 _id)를 함께 보낸다.
 */
export const formTemplateApplyData = (
  kind: TTemplateKind,
  title: string,
  schoolId?: string,
): { title: string; school?: string } =>
  kind === "print" && schoolId ? { title, school: schoolId } : { title };

const BLOCK_LABEL_KEYS: Record<string, EditorKey> = {
  paragraph: "editor:block.text",
  table: "editor:c.table",
  divider: "editor:c.divider",
  image: "editor:c.image",
  chart: "editor:block.chart",
};

/** 미리 보기 한 줄에 싣는 글자 수 */
const PREVIEW_TEXT_MAX = 80;

export const plainText = (html: unknown) =>
  typeof html === "string"
    ? html
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "";

/** 자료 연결 경로(`학교//archive//인적사항//이름`)에서 보여 줄 이름(맨 끝 마디) */
const dataName = (location: unknown) =>
  typeof location === "string"
    ? (issueLabelOf(location) ?? (location.split("//").filter(Boolean).slice(1).pop() || ""))
    : "";

/** 자료를 잇는 칸의 조각들. 글은 그대로, 연결은 자료의 이름으로 */
export const linkedPieces = (cell: any): { text: string; isData: boolean; location?: string }[] =>
  (Array.isArray(cell?.dataText) ? cell.dataText : []).map((piece: any) =>
    typeof piece === "string" ? { text: piece, isData: false } : { text: dataName(piece?.location), isData: true, location: piece?.location },
  );

/** 표 칸 하나의 글: 직접 쓴 글, 자료 연결이면 연결한 항목 이름, 입력 칸이면 칸 이름 */
export const cellText = (cell: any): string => {
  if (!cell || typeof cell !== "object") return "";
  const linked = linkedPieces(cell)
    .map(({ text }) => text)
    .join(" ");
  return (
    plainText(cell.data?.text) || plainText(linked) || plainText(cell.name)
  );
};

const clip = (text: string) =>
  text.length > PREVIEW_TEXT_MAX
    ? `${text.slice(0, PREVIEW_TEXT_MAX - 1)}…`
    : text;

/**
 * 템플릿 본문(변환기가 내보낸 `{ type, title, data: 블록[] }`)에서 미리 보기 줄을 뽑는다.
 * 블록마다 한 줄: 글 블록은 글, 표는 앞쪽 칸의 글, 그 밖은 블록 종류 이름. 빈 글 블록은 건너뛴다.
 */
export const formTemplatePreviewRows = (
  payload: any,
): TTemplatePreviewRow[] => {
  const blocks: any[] = Array.isArray(payload?.data) ? payload.data : [];
  const rows: TTemplatePreviewRow[] = [];
  blocks.forEach((block, index) => {
    if (!block || typeof block !== "object") return;
    const typeName = i18n.t(
      BLOCK_LABEL_KEYS[block.type] || "editor:block.block",
    );
    let text = "";
    if (block.type === "paragraph") {
      text = plainText(block.data?.text);
      if (!text) return;
    } else if (Array.isArray(block.data?.table)) {
      text = block.data.table.flat().map(cellText).filter(Boolean).join(" · ");
    }
    rows.push({
      key: `${index}-${block.id ?? ""}`,
      label: text ? clip(text) : typeName,
      meta: text ? typeName : undefined,
    });
  });
  return rows;
};
