/**
 * 자료 목록(#2386)의 표시 규칙. 화면 없이 시험할 수 있게 순수 함수로 둔다.
 */
import { altSheetRowNotificationPath } from "layout/navbar/altSheetRowNotificationPath";
import { TMaterial, TMaterialKind, TMaterialQuery } from "types/material";

export type TMaterialHome =
  { scope: "board"; boardId: string } | { scope: "room"; roomId: string };

export type TKindFilter = "all" | TMaterialKind;

export const KIND_LABELS: Record<TKindFilter, string> = {
  all: "전체",
  response: "내 응답",
  file: "파일",
  alter: "Alter",
};

export const HOME_LABELS: Record<TMaterialHome["scope"], string> = {
  board: "이 보드",
  room: "이 채팅방",
};

/**
 * 고를 수 있는 종류. 채팅방에는 파일만 있고, Alter 결과물은 전체 범위에만 있다.
 * 하나뿐이면 고를 것이 없으므로 빈 배열.
 */
export const kindOptions = (
  home: TMaterialHome,
  wide: boolean,
): TKindFilter[] => {
  if (wide) return ["all", "response", "file", "alter"];
  return home.scope === "board" ? ["all", "response", "file"] : [];
};

/** 목록 조회 조건. 전체 범위는 지금 학교·학기의 보드와 내 채팅. */
export const materialQuery = (args: {
  home: TMaterialHome;
  wide: boolean;
  kind: TKindFilter;
  q: string;
  schoolId?: string;
  seasonId?: string;
  before?: string;
}): TMaterialQuery => {
  const kind = kindOptions(args.home, args.wide).includes(args.kind)
    ? args.kind
    : "all";
  const where: TMaterialQuery = args.wide
    ? { scope: "all", school: args.schoolId, season: args.seasonId }
    : args.home.scope === "board"
      ? { scope: "board", board: args.home.boardId }
      : { scope: "room", room: args.home.roomId };
  return { ...where, kind, q: args.q.trim() || undefined, before: args.before };
};

/** 출처 글. 전체 범위에서는 어느 보드인지가 먼저 온다. */
export const sourceLabel = (item: TMaterial, wide: boolean): string => {
  const { place, title, boardName } = item.source;
  const head = wide && boardName ? boardName : place;
  const tail = wide && boardName && !title ? place : title;
  return [head, tail].filter(Boolean).join(" · ");
};

/** 출처 화면 주소. 화면 주소가 없는 출처(보드 밖 채팅, Alter 대화)는 null. */
export const sourcePath = (item: TMaterial): string | null => {
  const { type, boardId, postId, formId, rowId, roomId } = item.source;
  if (!boardId) return null;
  const board = encodeURIComponent(boardId);
  if (type === "post" && postId)
    return `/boards/${board}/post/${encodeURIComponent(postId)}`;
  if (type === "form" && rowId)
    return altSheetRowNotificationPath({ boardId, formId, rowId });
  if (type === "chat" && roomId)
    return `/boards/${board}?boardChatRoom=${encodeURIComponent(roomId)}#채팅`;
  return null;
};

/** 남에게 보낼 수 있는 출처 화면의 전체 주소. 받은 사람은 그 화면을 볼 권한이 있을 때만 열린다. */
export const sourceLink = (
  item: TMaterial,
  origin: string,
  prefix: string,
): string | null => {
  const path = sourcePath(item);
  return path ? `${origin}${prefix}${path}` : null;
};

export const formatSize = (bytes?: number): string => {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * 날짜 글. 응답은 같은 양식에 여러 번 내면 이름이 같으므로 시각까지 보여 줄을 구분한다.
 */
export const formatDate = (iso: string, withTime = false): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return withTime
    ? date.toLocaleString("ko-KR", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : date.toLocaleDateString("ko-KR", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

/** 머리줄의 개수. 더 읽을 것이 남아 있으면 지금까지 읽은 수에 +를 붙인다(전체 개수는 세지 않는다). */
export const countLabel = (loaded: number, more: boolean): string =>
  more ? `${loaded}+` : String(loaded);

/** 쪽을 이어 붙인다. 같은 id가 다시 오면 한 번만 둔다. */
export const appendMaterials = (
  current: TMaterial[],
  incoming: TMaterial[],
): TMaterial[] => {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !seen.has(item.id))];
};
