/**
 * 응답 초안을 반영할 때, 같은 요청에 첨부한 파일을 양식의 파일 칸에 넣을지 고른다.
 * 사진(영수증·증빙)은 넣고, 글을 읽으려고 붙인 문서는 사용자가 「첨부」라고 말했을 때만 넣는다.
 * 파일 칸이 여럿이면 이름이 맞는 칸 하나를 고르고, 못 고르면 넣지 않고 칸 이름을 알린다.
 */

import { notice, noticeHistory, type TLocalNotice } from "./localNotice";

export type TFormFileField = {
  fieldId: string;
  label?: string;
  type: string;
  permission?: string;
  currentValue?: unknown;
};

export type TTurnAttachment = {
  kind: "text" | "image";
  name: string;
  key?: string;
  mimeType?: string;
};

export type TFormFilePlan =
  | { attach: TTurnAttachment[]; fieldId: string; fieldLabel: string }
  | { attach: []; note?: string; notice?: TLocalNotice };

const ASKS_ATTACH = /첨부|증빙|영수증|파일\s*(도|을|를)?\s*(넣|올리|올려|붙)|사진\s*(도|을|를)?\s*(넣|올리|올려|붙)/;
const FILE_LABEL_HINT = /영수증|증빙|첨부|사진|파일|이미지|자료/;

const fileItems = (value: unknown): Array<{ originalName?: string }> =>
  Array.isArray(value) ? (value as Array<{ originalName?: string }>) : [];

export const planFormFileAttach = (params: {
  fields: TFormFileField[];
  attachments: TTurnAttachment[];
  userText?: string;
}): TFormFilePlan => {
  const asked = ASKS_ATTACH.test(params.userText || "");
  const candidates = (params.attachments || []).filter(
    (a) => !!a.key && (a.kind === "image" || asked)
  );
  if (!candidates.length) return { attach: [] };
  const fileFields = (params.fields || []).filter(
    (f) => f.type === "file" && f.permission !== "owner"
  );
  if (!fileFields.length) return { attach: [] };
  let target = fileFields[0];
  if (fileFields.length > 1) {
    const hinted = fileFields.filter((f) => FILE_LABEL_HINT.test(f.label || ""));
    const empty = fileFields.filter((f) => !fileItems(f.currentValue).length);
    const pick = hinted.length === 1 ? hinted : empty.length === 1 ? empty : [];
    if (pick.length !== 1) {
      // 글(note)은 대화 기록용 한국어, 화면은 notice로 그린다(localNotice).
      const why = notice("multiFileFields", { labels: fileFields.map((f) => f.label || "") });
      return { attach: [], note: noticeHistory([why]), notice: why };
    }
    target = pick[0];
  }
  const already = new Set(fileItems(target.currentValue).map((item) => item.originalName));
  const attach = candidates.filter((a) => !already.has(a.name));
  if (!attach.length) return { attach: [] };
  return { attach, fieldId: target.fieldId, fieldLabel: target.label || "파일" };
};
