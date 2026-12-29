/**
 * Alter에 붙인 파일을 양식의 파일 칸에 넣는 일(어느 칸에, 무엇을, 언제).
 *
 * 응답 초안을 반영할 때, 같은 요청에 첨부한 파일을 양식의 파일 칸에 넣을지 고른다.
 * 사진(영수증·증빙)은 넣고, 글을 읽으려고 붙인 문서는 사용자가 「첨부」라고 말했을 때만 넣는다.
 * 파일 칸이 여럿이면 말에 나온 칸, 다음은 이름이 맞는 칸 하나를 고르고, 못 고르면 넣지 않고 칸 이름을 알린다.
 *
 * 「첨부한 사진을 첨부 파일에 넣어 주세요」처럼 넣기만 하는 말은 AI가 할 일이 없다. 예전에는 초안이 다 써져야 파일도
 * 들어가서, AI가 요청을 거절하면 사진까지 빠졌다(2026-12-30). 이런 말은 asksOnlyToAttach로 가려 모델 없이 넣는다.
 */

import { notice, noticeHistory, type TLocalNotice } from "./localNotice";
import type { TAlterPageContext, TFormFileItem } from "contexts/alterContext";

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

/** 파일을 넣어 달라고 말했는가. */
export const asksToAttach = (text = "") => ASKS_ATTACH.test(text);

// 넣기만 하는 말에 나오는 조각. 말의 모든 낱말이 이 조각만으로 이어져야 「넣기만」이다. 모르는 낱말이 하나라도 있으면
// (「사진 내용」·「금액을 읽어」·「기안문에」·「넣지 마세요」) AI가 읽는다.
const THINGS = "첨부 첨부한 첨부된 붙인 올린 보낸 사진 파일 이미지 그림 영수증 증빙 자료 칸 란 들 이 이거 이걸 이것 위 위에 여기 여기에 방금 모두 전부 다 그냥 바로 좀".split(" ");
const PARTICLES = "을 를 은 는 도 만 에 에다 에다가 으로 로".split(" ");
const PUTS = "넣어 올려 붙여 추가 추가해 등록 등록해 업로드 업로드해 첨부해".split(" ");
const ENDINGS = "줘 줘요 주세요 주십시오 주라 줄래 줄래요 주시겠어요 부탁해 부탁해요 부탁드려요 부탁드립니다 해줘 해주세요".split(" ");
const EN_PUTS = "attach add put upload insert".split(" ");
const EN_WORDS = new Set([...EN_PUTS, ..."please can could you this these the my it them all attached photo photos image images picture pictures file files receipt receipts attachment attachments to in into on field section here".split(" ")]);

/** 낱말이 조각만으로 이어지는가. 이어지면 쓴 조각들, 아니면 null. */
const piecesOf = (word: string, pieces: string[]): string[] | null => {
  if (!word) return [];
  for (const piece of pieces) {
    const rest = word.startsWith(piece) ? piecesOf(word.slice(piece.length), pieces) : null;
    if (rest) return [piece, ...rest];
  }
  return null;
};

/**
 * 붙인 파일을 넣기만 해 달라는 말인가. 파일 칸의 이름은 아는 말로 친다.
 * 확실할 때만 참이다: 거짓이면 전처럼 AI가 읽으니 잃는 것이 없다.
 */
export const asksOnlyToAttach = (text: string, fileLabels: string[] = []): boolean => {
  const labels = fileLabels.map((label) => label.trim()).filter((label) => label.length > 1);
  const said = labels.sort((a, b) => b.length - a.length).reduce((left, label) => left.split(label).join(" 칸"), text);
  const words = said.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return false;
  if (words.every((word) => EN_WORDS.has(word) || word === "칸")) return words.some((word) => EN_PUTS.includes(word));
  const known = [...PUTS, ...ENDINGS, ...THINGS, ...PARTICLES];
  const pieces = words.map((word) => piecesOf(word, known));
  return pieces.every(Boolean) && pieces.some((list) => list!.some((piece) => PUTS.includes(piece)));
};

export const planFormFileAttach = (params: {
  fields: TFormFileField[];
  attachments: TTurnAttachment[];
  userText?: string;
  /** 넣기만 해 달라고 한 말. 문서도 넣고, 이름이 같은 파일이 있어도 넣는다(붙여 넣은 화면 사진은 이름이 모두 같다). */
  only?: boolean;
}): TFormFilePlan => {
  const asked = params.only || asksToAttach(params.userText);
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
    const named = fileFields.filter((f) => !!f.label?.trim() && (params.userText || "").includes(f.label.trim()));
    const hinted = fileFields.filter((f) => FILE_LABEL_HINT.test(f.label || ""));
    const empty = fileFields.filter((f) => !fileItems(f.currentValue).length);
    const pick = named.length === 1 ? named : hinted.length === 1 ? hinted : empty.length === 1 ? empty : [];
    if (pick.length !== 1) {
      // 글(note)은 대화 기록용 한국어, 화면은 notice로 그린다(localNotice).
      const why = notice("multiFileFields", { labels: fileFields.map((f) => f.label || "") });
      return { attach: [], note: noticeHistory([why]), notice: why };
    }
    target = pick[0];
  }
  const already = new Set(fileItems(target.currentValue).map((item) => item.originalName));
  const attach = params.only ? candidates : candidates.filter((a) => !already.has(a.name));
  if (!attach.length) return { attach: [] };
  return { attach, fieldId: target.fieldId, fieldLabel: target.label || "파일" };
};

/** 고른 첨부를 양식 첨부로 복사한다(서버가 원본 그대로 복사). 넣지 못한 파일은 까닭을 알린다. */
export const copyFormFiles = async (plan: TFormFilePlan, place: { api: string; season: string }) => {
  const notes: TLocalNotice[] = "notice" in plan && plan.notice ? [plan.notice] : [];
  const files: Record<string, TFormFileItem[]> = {};
  if (!("fieldId" in plan) || !place.season) return { files, notes };
  const copied: TFormFileItem[] = [];
  for (const att of plan.attach) {
    try {
      const res = await fetch(`${place.api}/alter/attachment/form-file`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season: place.season, key: att.key, name: att.name }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.key) copied.push(data as TFormFileItem);
      else notes.push(data?.message ? notice("attachFailedReason", { name: att.name, reason: data.message, code: data.code }) : notice("attachFailedRetry", { name: att.name }));
    } catch {
      notes.push(notice("attachFailed", { name: att.name }));
    }
  }
  if (copied.length) {
    files[plan.fieldId] = copied;
    notes.unshift(notice("attachPut", { n: copied.length, field: plan.fieldLabel }));
  }
  return { files, notes };
};

type TFormPage = Pick<TAlterPageContext, "getFormResponse" | "applyFormResponseDraft"> | null | undefined;
const fieldsOf = (page: TFormPage): TFormFileField[] => (page?.applyFormResponseDraft && page.getFormResponse?.()?.fields) || [];

/** 지금 연 응답 화면에서 AI 없이 파일만 넣으면 되는 요청인가. 넣을 칸이 없으면 아니다. */
export const isFilesOnlyTurn = (page: TFormPage, userText: string, attachments: TTurnAttachment[]): boolean => {
  const fields = fieldsOf(page);
  const labels = fields.filter((f) => f.type === "file").map((f) => f.label || "");
  if (!asksOnlyToAttach(userText, labels)) return false;
  const plan = planFormFileAttach({ fields, attachments, userText, only: true });
  return "fieldId" in plan || !!plan.notice;
};

/**
 * 초안 없이 파일만 넣는다. 보낸 뒤 다른 양식을 열었으면 넣지 않는다.
 * @returns 넣은 수와 대화에 남길 안내
 */
export const putFormFiles = async (
  page: TFormPage,
  ask: { formId?: string; userText: string; attachments: TTurnAttachment[]; only?: boolean },
  place: { api: string; season: string }
): Promise<{ put: number; notes: TLocalNotice[] }> => {
  const failed = () => ({ put: 0, notes: ask.attachments.map((a) => notice("attachFailed", { name: a.name })) });
  if (!page?.applyFormResponseDraft || page.getFormResponse?.()?.formId !== ask.formId) return failed();
  const { files, notes } = await copyFormFiles(planFormFileAttach({ fields: fieldsOf(page), ...ask }), place);
  const put = Object.values(files).reduce((sum, list) => sum + list.length, 0);
  if (!put) return { put, notes };
  return page.applyFormResponseDraft({ byField: {}, fillEmptyOnly: true, files })?.applied ? { put, notes } : failed();
};
