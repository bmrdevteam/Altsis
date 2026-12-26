/**
 * 자료 목록(#2386)의 표시 규칙. 화면 없이 시험할 수 있게 순수 함수로 둔다.
 */
import i18n from "i18n";
import { formatDateTimeWith, formatDateWith } from "i18n/format";
import { screenParts } from "i18n/schoolTime";
import { BOARD_LIST_TAB } from "pages/boards/boardListTabs";
import { BOARD_TAB } from "utils/boardTabs";
import {
  TMaterial,
  TMaterialFileType,
  TMaterialKind,
  TMaterialQuery,
} from "types/material";

/**
 * 목록이 놓인 곳. 보드 메인의 「자료」 탭은 내 보드와 내 채팅 전체에서 읽고(보드 하나로 좁힐 수 있다),
 * 채팅 「내 파일」은 그 채팅방에서 읽는다(전체로 넓힐 수 있다).
 */
export type TMaterialHome =
  { scope: "all" } | { scope: "room"; roomId: string };

/** 보드로 좁힐 때 고를 보드 */
export type TMaterialBoardOption = { id: string; name: string };

export type TKindFilter = "all" | TMaterialKind | TMaterialFileType;

export const FILE_TYPES: TMaterialFileType[] = [
  "image",
  "pdf",
  "doc",
  "sheet",
  "slide",
  "other",
];

/** 유형마다 다른 그림(assets/svg). 그림이 없는 PDF는 글자로 적는다(더 빨리 읽힌다). 색은 materialTones. */
export const FILE_ICON: Record<TMaterialFileType, string | undefined> = {
  image: "image",
  pdf: undefined,
  doc: "article",
  sheet: "table",
  slide: "dashboard",
  other: "file",
};

/** 주소에서 받는 종류 값 전부 */
const ALL_KINDS: TKindFilter[] = ["all", "file", ...FILE_TYPES];

/** 종류 이름. 화면 언어를 따른다. */
export const kindLabel = (kind: TKindFilter): string =>
  i18n.t(`common:ui.material.kind.${kind}`);

/** 채팅방 범위 이름(이 채팅방) */
export const roomLabel = (): string => i18n.t("common:ui.material.home.room");

/** 고를 수 있는 종류: 전체와 파일 유형. */
export const KIND_OPTIONS: TKindFilter[] = ["all", ...FILE_TYPES];

/** 보드 이름을 위치에 함께 보일지: 여러 보드의 것이 섞여 나올 때. */
export const showsBoardName = (
  home: TMaterialHome,
  filter: { wide: boolean; board: string },
): boolean => (home.scope === "all" ? !filter.board : filter.wide);

/** 목록 조회 조건. 전체 범위는 지금 학교·학기의 보드와 내 채팅. */
export const materialQuery = (args: {
  home: TMaterialHome;
  wide: boolean;
  /** 보드 메인에서 고른 보드(없으면 전체) */
  board?: string;
  kind: TKindFilter;
  q: string;
  schoolId?: string;
  seasonId?: string;
  before?: string;
}): TMaterialQuery => {
  const kind = KIND_OPTIONS.includes(args.kind) ? args.kind : "all";
  const everywhere: TMaterialQuery = {
    scope: "all",
    school: args.schoolId,
    season: args.seasonId,
  };
  const where: TMaterialQuery =
    args.home.scope === "all"
      ? args.board
        ? { scope: "board", board: args.board }
        : everywhere
      : args.wide
        ? everywhere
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
  const { type, boardId, postId, roomId } = item.source;
  if (!boardId) return null;
  const board = encodeURIComponent(boardId);
  if (type === "post" && postId)
    return `/boards/${board}/post/${encodeURIComponent(postId)}`;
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
export type TMaterialFilter = {
  /** 채팅 「내 파일」에서 전체로 넓혔는지 */
  wide: boolean;
  /** 보드 메인에서 좁힌 보드 id(없으면 빈 문자열) */
  board: string;
  kind: TKindFilter;
  q: string;
};

export const EMPTY_FILTER: TMaterialFilter = {
  wide: false,
  board: "",
  kind: "all",
  q: "",
};

const FILTER_PARAMS = {
  wide: "mScope",
  board: "mBoard",
  kind: "mKind",
  q: "mQ",
} as const;

/** 주소에 담아 둔 조건을 읽는다. 모르는 값은 기본값으로 본다. */
export const readFilter = (search: string): TMaterialFilter => {
  const params = new URLSearchParams(search);
  const kind = params.get(FILTER_PARAMS.kind) as TKindFilter | null;
  return {
    wide: params.get(FILTER_PARAMS.wide) === "all",
    board: params.get(FILTER_PARAMS.board) || "",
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
  set(FILTER_PARAMS.board, filter.board);
  set(FILTER_PARAMS.kind, filter.kind === "all" ? "" : filter.kind);
  set(FILTER_PARAMS.q, filter.q.trim());
  const text = params.toString();
  return text ? `?${text}` : "";
};

/** 보드 메인의 자료 탭을 그 보드로 좁혀 여는 주소(`/boards?mBoard=…#materials`). */
export const boardMaterialsPath = (boardId: string): string =>
  `/boards${writeFilter("", { ...EMPTY_FILTER, board: boardId })}#${BOARD_LIST_TAB.materials}`;
