/**
 * 자료 목록(#2386)의 표시 규칙. 화면 없이 시험할 수 있게 순수 함수로 둔다.
 */
import i18n from "i18n";
import { formatDateTimeWith, formatDateWith } from "i18n/format";
import { screenParts } from "i18n/schoolTime";
import { BOARD_TAB } from "utils/boardTabs";
import { altSheetRowNotificationPath } from "layout/navbar/altSheetRowNotificationPath";
import {
  TMaterial,
  TMaterialFileType,
  TMaterialKind,
  TMaterialQuery,
} from "types/material";

export type TMaterialHome =
  { scope: "board"; boardId: string } | { scope: "room"; roomId: string };

export type TKindFilter = "all" | TMaterialKind | TMaterialFileType;

export const FILE_TYPES: TMaterialFileType[] = [
  "image",
  "pdf",
  "doc",
  "sheet",
  "slide",
  "other",
];

/** 주소에서 받는 종류 값 전부 */
const ALL_KINDS: TKindFilter[] = ["all", "response", "file", ...FILE_TYPES];

/** 종류 이름. 화면 언어를 따른다. */
export const kindLabel = (kind: TKindFilter): string => i18n.t(`common:ui.material.kind.${kind}`);

/** 범위 이름(이 보드 / 이 채팅방) */
export const homeLabel = (scope: TMaterialHome["scope"]): string => i18n.t(`common:ui.material.home.${scope}`);

/**
 * 고를 수 있는 종류. 파일은 유형별로 고른다. 채팅방에는 파일만 있어 「내 응답」이 없다.
 */
export const kindOptions = (
  home: TMaterialHome,
  wide: boolean,
): TKindFilter[] =>
  wide || home.scope === "board"
    ? ["all", "response", ...FILE_TYPES]
    : ["all", ...FILE_TYPES];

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

/**
 * 자료가 있는 곳, 바깥에서 안쪽 순서. 전체 범위에서는 어느 보드인지가 먼저 온다.
 * 글 첨부는 글 제목이 곧 위치라 「문서」를 따로 넣지 않는다.
 */
export const locationParts = (item: TMaterial, wide: boolean): string[] => {
  const { type, place, title, boardName } = item.source;
  const inBoard = wide && boardName;
  const parts = inBoard
    ? [boardName, type === "post" && title ? "" : place, title]
    : [place, title];
  return parts.filter((part): part is string => Boolean(part));
};

/** 출처 화면 주소. 화면 주소가 없는 출처(보드 밖 채팅)는 null. */
export const sourcePath = (item: TMaterial): string | null => {
  const { type, boardId, postId, formId, rowId, roomId } = item.source;
  if (!boardId) return null;
  const board = encodeURIComponent(boardId);
  if (type === "post" && postId)
    return `/boards/${board}/post/${encodeURIComponent(postId)}`;
  if (type === "form" && rowId)
    return altSheetRowNotificationPath({ boardId, formId, rowId });
  if (type === "chat" && roomId)
    return `/boards/${board}?boardChatRoom=${encodeURIComponent(roomId)}#${BOARD_TAB.chat}`;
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
 * 날짜 글. 올해 것은 연도를 빼 짧게 쓴다.
 * 응답은 같은 양식에 여러 번 내면 이름이 같으므로 시각까지 보여 줄을 구분한다.
 */
export const formatDate = (
  iso: string,
  withTime = false,
  now: Date = new Date(),
): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const year =
    screenParts(date).year === screenParts(now).year
      ? {}
      : { year: "numeric" as const };
  return withTime
    ? formatDateTimeWith(date, {
        ...year,
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : formatDateWith(date, {
        ...year,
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

/** 고른 조건(범위·종류·검색어). */
export type TMaterialFilter = { wide: boolean; kind: TKindFilter; q: string };

export const EMPTY_FILTER: TMaterialFilter = {
  wide: false,
  kind: "all",
  q: "",
};

const FILTER_PARAMS = { wide: "mScope", kind: "mKind", q: "mQ" } as const;

/** 주소에 담아 둔 조건을 읽는다. 모르는 값은 기본값으로 본다. */
export const readFilter = (search: string): TMaterialFilter => {
  const params = new URLSearchParams(search);
  const kind = params.get(FILTER_PARAMS.kind) as TKindFilter | null;
  return {
    wide: params.get(FILTER_PARAMS.wide) === "all",
    kind: kind && ALL_KINDS.includes(kind) ? kind : "all",
    q: params.get(FILTER_PARAMS.q) || "",
  };
};

/**
 * 조건을 주소에 담는다. 다른 화면에 갔다가 뒤로 돌아왔을 때 같은 목록이 열리게 하려는 것이다.
 * 기본값은 적지 않고, 주소의 다른 값은 그대로 둔다. 돌려주는 값은 "?..." 또는 빈 문자열.
 */
export const writeFilter = (
  search: string,
  filter: TMaterialFilter,
): string => {
  const params = new URLSearchParams(search);
  const set = (key: string, value: string) =>
    value ? params.set(key, value) : params.delete(key);
  set(FILTER_PARAMS.wide, filter.wide ? "all" : "");
  set(FILTER_PARAMS.kind, filter.kind === "all" ? "" : filter.kind);
  set(FILTER_PARAMS.q, filter.q.trim());
  const text = params.toString();
  return text ? `?${text}` : "";
};
