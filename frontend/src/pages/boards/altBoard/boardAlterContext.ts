/**
 * 보드 화면이 Alter에게 알리는 화면 문맥(이름표와 활동 목록 요약).
 * 화면에 보이는 문구가 아니라 Alter가 읽는 글이라 화면 언어와 상관없이 한국어로 둔다
 * (Alter를 화면 언어와 잇는 일은 따로 한다).
 */
import { localDateTimeText } from "utils/localDateText";
import { TAltForm } from "types/altForm";
import { ALTER_CHAT_SNAPSHOT_LIMITS } from "utils/alterChatSnapshot";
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

/** 문서 쓰기 화면의 이름 */
export const postWriteAlterLabel = (boardName: string | undefined): string =>
  boardName ? `${boardName} · 문서` : "문서 작성";

/** 글 보기 화면의 이름 */
export const postReadAlterLabel = (title: string | undefined): string => (title ? `보드 글 · ${title}` : "보드 글");

type TAlterComment = { parentComment?: unknown; authorName?: string; createdAt?: unknown; content?: unknown };

/** 글 보기 화면의 요약: 글 본문과 보이는 댓글 앞 30개 */
export const postReadAlterSnapshot = (
  boardName: string | undefined,
  post: { title?: string; content?: unknown; isDraft?: boolean },
  comments: TAlterComment[]
) => ({
  summary: `보드 「${boardName || "보드"}」의 글 「${post.title || "제목 없음"}」${post.isDraft ? "(비공개 초안)" : ""}`,
  items: [
    { title: post.title || "글", fields: { 본문: String(post.content || "").slice(0, ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS) } },
    ...comments.slice(0, 30).map((c) => ({
      title: `${c.parentComment ? "답글" : "댓글"} · ${c.authorName || "이름 없음"}`,
      fields: {
        시각: localDateTimeText(c.createdAt), // 화면과 같은 이 기기 시각(#2629)
        내용: String(c.content || "").slice(0, 300),
      },
    })),
  ],
  isPartial: String(post.content || "").length > ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS || comments.length > 30,
  totalCount: 1 + comments.length,
});

/** 보드 채팅 화면의 이름 */
export const chatAlterLabel = (boardName: string | undefined, roomName: string): string =>
  `${boardName || "보드"} · ${roomName}`;
