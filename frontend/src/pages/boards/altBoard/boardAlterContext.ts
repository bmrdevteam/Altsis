/**
 * 보드 화면이 Alter에게 알리는 화면 문맥(이름표와 활동 목록 요약).
 * 화면에 보이는 문구가 아니라 Alter가 읽는 글이라 화면 언어와 상관없이 한국어로 둔다
 * (Alter를 화면 언어와 잇는 일은 따로 한다).
 */
import { TAltForm } from "types/altForm";
import { alterBoardPlace } from "utils/alterBoardPlace";

/** Alter 패널에 보이는 지금 화면 이름. 수업에 끼운 활동 탭은 「수업명 · 활동」. */
export const boardAlterLabel = (
  boardName: string | undefined,
  inCourseActivities: boolean
): string => {
  if (inCourseActivities) return `${boardName ? `${boardName} · ` : ""}활동`;
  return boardName ? `보드 · ${boardName}` : "보드";
};

/** 활동 목록 화면의 요약: 어디의 활동 몇 개인지와 앞 20개. */
export const boardActivitySnapshot = (
  boardName: string | undefined,
  forms: Pick<TAltForm, "_id" | "title" | "isDraft">[],
  inCourse: boolean
) => ({
  summary: `${alterBoardPlace(boardName, inCourse).place} 활동 ${forms.length}개${inCourse ? `. ${alterBoardPlace(boardName, true).note}` : ""}`,
  items: forms.slice(0, 20).map((form) => ({
    id: form._id,
    kind: "activity" as const,
    title: form.title || "활동",
    fields: { 상태: form.isDraft ? "비공개" : "공개" },
  })),
  isPartial: forms.length > 20,
  totalCount: forms.length,
});

/** 문서 탭 목록의 화면 이름. 수업에 끼운 문서 탭은 「수업명 · 문서」(#708). */
export const docsAlterLabel = (
  boardName: string | undefined,
  inCourse: boolean
): string =>
  boardName ? `${inCourse ? "" : "보드 · "}${boardName} · 문서` : "보드 문서";

/** 양식 만들기 화면의 이름 */
export const formBuilderAlterLabel = (boardName: string | undefined): string =>
  boardName ? `${boardName} · 활동` : "활동 작성";

/** 응답 작성 화면의 이름 */
export const formResponseAlterLabel = (
  boardName: string | undefined,
  formTitle: string | undefined,
  loaded: boolean
): string => (loaded ? `${boardName || ""} · ${formTitle}`.trim() : boardName || "양식 응답");

/** 응답을 쓰지 않는 활동 화면(응답 보기 등)의 이름 */
export const formViewAlterLabel = (
  boardName: string | undefined,
  formTitle: string | undefined,
  loaded: boolean,
  isReview: boolean
): string =>
  loaded
    ? `${boardName ? `${boardName} · ` : ""}${formTitle || "활동"} · ${isReview ? "응답 보기" : "활동"}`
    : boardName || "활동";

/** 응답을 쓰지 않는 활동 화면의 요약 */
export const formViewAlterSummary = (formTitle: string | undefined, isReview: boolean, count: number): string =>
  `활동 「${formTitle || "활동"}」 ${isReview ? "내 응답 보기" : "보기"} — 내가 제출한 응답 ${count}건. 이 화면에서는 응답을 쓰지 않습니다.`;

/** 기록(시트) 화면의 이름 */
export const sheetAlterLabel = (
  boardName: string | undefined,
  formTitle: string | undefined,
  loaded: boolean
): string => (loaded ? `${boardName ? `${boardName} · ` : ""}${formTitle || "응답 기록"}` : "응답 기록");
