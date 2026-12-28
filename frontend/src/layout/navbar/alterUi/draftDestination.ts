/**
 * 초안을 넣을 화면 찾기.
 *
 * 2026-12-10 사용 테스트에서 일정 화면에서 만든 활동·문서 초안을 어디에 넣어야 할지 알 수 없었다.
 * 초안 종류에 맞는 화면(보드 새 활동, 보드 새 글)을 고르고, 사용자의 요청 문장에서 보드 이름을 찾는다.
 * 저장은 하지 않는다. 그 화면으로 옮긴 뒤 초안을 채워 두고, 저장은 선생님이 누른다.
 */
import { BOARD_TAB } from "utils/boardTabs";
import { isSourceMode, TDraftMode } from "components/editorModes/editorModes";
import type { TAlterPageContext } from "contexts/alterContext";
import { isActivityDraft, isDeckDraft, isDocumentDraft, isSheetDraft, isSiteDraft } from "./types";

/** 발표·시트·홈페이지는 그 모드로 연 새 글에 채운다. */
export type TDraftDestinationKind = "activity" | "document" | TDraftMode;

export type TBoardLike = { _id: string; name?: string; isActive?: boolean };

/** 이 초안을 옮겨 채울 수 있는 화면 종류. 해당 없으면 null. */
export const draftDestinationKind = (draft: unknown): TDraftDestinationKind | null => {
  if (!draft) return null;
  if (isActivityDraft(draft as any)) return "activity";
  if (isDocumentDraft(draft as any)) return "document";
  // 열린 것을 고치는 초안은 그것이 열려 있어야 넣을 수 있다. 새로 만든 것만 옮긴다.
  if (isDeckDraft(draft as any)) return (draft as any).edits ? null : "slides";
  if (isSheetDraft(draft as any)) return (draft as any).fresh ? "sheet" : null;
  if (isSiteDraft(draft as any)) return (draft as any).site ? "site" : null;
  return null;
};

const APPLY = {
  activity: "applyActivityDraft",
  document: "applyDocumentDraft",
  slides: "applyDeckDraft",
  sheet: "applySheetDraft",
  site: "applySiteDraft",
} as const;

/** 지금 화면이 이 초안을 바로 받을 수 있는가. 그렇다면 기존 「반영」 버튼을 쓴다. */
export const canApplyHere = (
  kind: TDraftDestinationKind,
  pageContext?: Pick<Partial<TAlterPageContext>, (typeof APPLY)[TDraftDestinationKind]> | null
) => !!pageContext?.[APPLY[kind]];

/** 학교 접두어(/:academyId/:schoolId)를 뺀 앱 경로. useAppNavigate가 접두어를 붙인다. */
export const destinationPath = (kind: TDraftDestinationKind, boardId: string) => {
  const id = encodeURIComponent(boardId);
  return kind === "activity" ? `/boards/${id}?form=new#${BOARD_TAB.activities}` : `/boards/${id}/create`;
};

/** 주소가 어느 보드 안이면 그 보드 */
export const openBoardOf = (pathname: string) => /\/boards\/([a-f0-9]{24})(?:\/|$)/.exec(pathname)?.[1] || "";

/** 새 글 화면이 처음부터 열 모드 */
export const destinationState = (kind: TDraftDestinationKind) => (isSourceMode(kind) ? { importedMode: kind } : undefined);

/** 옮겨 가는 화면의 종류. 문서·발표·시트·홈페이지는 모두 새 글이다. */
export const destinationPlace = (kind: TDraftDestinationKind) => (kind === "activity" ? "activity" : "document");

export const destinationLabel = (kind: TDraftDestinationKind) =>
  kind === "activity" ? "새 활동" : "새 글";

const squash = (value: string) => value.replace(/[\s「」『』"'“”‘’]/g, "").toLowerCase();

/**
 * 요청 문장에 이름이 들어 있는 보드를 고른다. 여럿 맞으면 이름이 가장 긴 것.
 * "나의 보드"처럼 보드 이름 자체가 문장에 있으면 그대로 맞는다.
 */
export const pickBoardForRequest = <T extends TBoardLike>(boards: T[], request: string): T | null => {
  const text = squash(String(request || ""));
  if (!text) return null;
  const matches = (boards || [])
    .filter((board) => board?.isActive !== false && board?.name)
    .filter((board) => {
      const name = squash(String(board.name));
      return name.length >= 2 && text.includes(name);
    })
    .sort((a, b) => squash(String(b.name)).length - squash(String(a.name)).length);
  return matches[0] || null;
};

/**
 * 처음 골라 둘 보드. 요청에 이름이 있거나, 지금 그 보드 안이거나, 보드가 하나뿐일 때만 고른다.
 * 2026-12-11 측정에서 상담 안내문이 목록 첫 보드(공지사항)에 골라져 있었다.
 * 추측으로 고르면 선생님이 모르고 엉뚱한 보드로 옮기므로, 나머지는 빈칸으로 두고 고르게 한다.
 */
export const initialBoardId = (boards: TBoardLike[], request: string, openBoardId = ""): string => {
  const active = (boards || []).filter((board) => board?.isActive !== false);
  const picked = pickBoardForRequest(active, request);
  if (picked) return picked._id;
  if (active.some((board) => board._id === openBoardId)) return openBoardId;
  return active.length === 1 ? active[0]._id : "";
};

/** 옮겨 채우기를 기다리는 초안. 화면을 옮겨도 패널 상태로 들고 간다. */
export type TPendingDraftApply = {
  msgId: string;
  kind: TDraftDestinationKind;
  boardId: string;
  boardName: string;
  draft: unknown;
  createdAt: number;
};

/** 오래 기다린 초안은 버린다(다른 화면에서 엉뚱하게 채우지 않게). */
export const PENDING_APPLY_TTL_MS = 2 * 60 * 1000;

export const isPendingApplyFresh = (pending: TPendingDraftApply | null, now = Date.now()) =>
  !!pending && now - pending.createdAt <= PENDING_APPLY_TTL_MS;

/**
 * 문서 초안을 보드에 넣고 싶다는 요청인가. 시·글을 써 달라는 요청에 "새 글로 이동" 버튼이 붙었다(2026-12-10).
 * "넣어"만으로는 보지 않는다. "남는 5분은 정리 시간에 넣어 줘" 같은 고치기 요청에 보드 찾기 줄이 붙었다(2026-12-12).
 */
export const wantsBoardPlacement = (request: string) =>
  /(보드|게시|올려|올리|공지|가정통신문|안내문)/.test(String(request || ""));
