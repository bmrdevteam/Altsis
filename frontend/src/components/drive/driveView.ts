/** 자료 드라이브의 표시 규칙과 주소. 화면 없이 시험할 수 있게 순수 함수로 둔다. */
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { formatDateWith, formatTimeWith } from "i18n/format";
import { addDays, screenDayKey, screenParts, todayKey } from "i18n/schoolTime";
import { MESSAGE } from "hooks/_message";
import { TDriveFound, TDriveItem, TDriveOrder, TDriveResult, TDriveSort, TDriveSpace } from "types/drive";
import { BOARD_LIST_TAB } from "pages/boards/boardListTabs";

export const MY_SPACE = "me";
export const FILE_LIMIT_BYTES = 50 * 1024 * 1024;
export const FILES_AT_ONCE = 100;
/** 폴더째 올릴 때 한 번에 담는 파일 수 */
export const FOLDER_FILES_AT_ONCE = 500;

/** 크기: 10보다 작을 때만 소수 한 자리. */
export const sizeText = (bytes: number): string => {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit > 0 && value < 10 ? 1 : 0;
  return `${Number(value.toFixed(digits))}${units[unit]}`;
};

const clockText = (date: Date): string => formatTimeWith(date, { hour: "2-digit", minute: "2-digit", hour12: false });

/** 오늘이면 시각, 어제면 「어제」, 올해면 연도 없이. */
export const whenText = (iso: string, now: Date = new Date()): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = screenDayKey(date);
  const today = todayKey(now);
  if (day === today) return i18n.t("boards:drive.today", { time: clockText(date) });
  if (day === addDays(today, -1)) return i18n.t("boards:drive.yesterday");
  const sameYear = screenParts(date).year === screenParts(now).year;
  return formatDateWith(date, { ...(sameYear ? {} : { year: "numeric" }), month: "short", day: "numeric" });
};

/** 지난 날에도 시각을 붙인다. 같은 날 여러 번 저장한 버전을 가려 볼 때 쓴다. */
export const momentText = (iso: string, now: Date = new Date()): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const when = whenText(iso, now);
  return screenDayKey(date) === todayKey(now) ? when : `${when} ${clockText(date)}`;
};

export const spaceName = (space: Pick<TDriveSpace, "type" | "name">): string =>
  space.type === "user" ? i18n.t("boards:drive.mine") : space.name;

/** 찾은 것이 있는 곳, 버린 것이 있던 곳: 자리부터 폴더까지의 길. 길을 보내지 않는 예전 서버면 자리만 적는다. */
export const placeText = ({ spaceName: name, space, path }: Pick<TDriveFound, "spaceName" | "space"> & Partial<Pick<TDriveFound, "path">>): string =>
  [space === MY_SPACE ? i18n.t("boards:drive.mine") : name, ...(path ?? []).map((step) => step.name)].join(" › ");

export const amountText = (item: TDriveItem): string =>
  item.kind === "folder"
    ? item.count == null
      ? ""
      : i18n.t(`boards:${countKey("drive.count", item.count)}`, { n: item.count })
    : sizeText(item.size ?? 0);

/** 휴지통에서 지워지기까지 남은 날. 오늘 지워지면 0. */
export const daysLeft = (purgeAt: string, now: Date = new Date()): number =>
  Math.max(0, Math.ceil((new Date(purgeAt).getTime() - now.getTime()) / 86400000));

/** 서버 오류 코드의 글. */
export const reasonText = (code?: string): string =>
  MESSAGE.get(code ?? "UNKNOWN") ?? MESSAGE.get("UNKNOWN") ?? "";

/** 여러 개 가운데 막힌 것의 알림 글. 모두 되었으면 빈 글. 까닭은 처음 것 하나만 적는다. */
export const failureText = (results: TDriveResult[]): string => {
  const failed = results.filter((result) => !result.ok);
  if (!failed.length) return "";
  const reason = reasonText(failed[0].message);
  return results.length === 1
    ? reason
    : i18n.t("boards:drive.someFailed", { total: results.length, failed: failed.length, reason });
};

/** 한 기기에 남기는 보기 설정. */
export type TDrivePrefs = { sort: TDriveSort; order: TDriveOrder; view: "list" | "grid" };
const PREFS_KEY = "drivePrefs";
const DEFAULT_PREFS: TDrivePrefs = { sort: "modified", order: "desc", view: "list" };
/** 정렬을 새로 고를 때의 방향: 이름은 가나다순, 나머지는 큰 것부터. */
export const firstOrder = (sort: TDriveSort): TDriveOrder => (sort === "name" ? "asc" : "desc");

export const readPrefs = (): TDrivePrefs => {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return {
      sort: ["modified", "name", "size"].includes(saved.sort) ? saved.sort : DEFAULT_PREFS.sort,
      order: ["asc", "desc"].includes(saved.order) ? saved.order : DEFAULT_PREFS.order,
      view: saved.view === "grid" ? "grid" : "list",
    };
  } catch {
    return DEFAULT_PREFS;
  }
};
export const storePrefs = (prefs: TDrivePrefs) => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // 저장이 막힌 브라우저에서는 이번 화면에서만 쓴다.
  }
};

/** 왼쪽 칸을 접었는지, 보드 목록을 접었는지. 한 기기에 남긴다. */
export type TNavFolds = { nav: boolean; boards: boolean };
const FOLDS_KEY = "driveNavFolds";
export const readFolds = (): TNavFolds => {
  try {
    const saved = JSON.parse(localStorage.getItem(FOLDS_KEY) || "{}");
    return { nav: saved.nav === true, boards: saved.boards === true };
  } catch {
    return { nav: false, boards: false };
  }
};
export const storeFolds = (folds: TNavFolds) => {
  try {
    localStorage.setItem(FOLDS_KEY, JSON.stringify(folds));
  } catch {
    // 저장이 막힌 브라우저에서는 이번 화면에서만 쓴다.
  }
};

/**
 * 주소에 담는 자리: 자리(내 자료·보드·받은 파일·휴지통), 폴더, 링크로 연 항목.
 * open은 화면 가득 연 파일이고, as는 그것을 어떻게 열었는지(없으면 보기)다.
 */
export type TOpenAs = "" | "edit" | "versions";
export type TDrivePlace = { drive: string; folder: string; item: string; open: string; as: TOpenAs };
/** 보드 고르기 */
export const BOARDS = "boards";
export const RECEIVED = "received";
export const TRASH = "trash";

const PLACE_KEYS = ["drive", "folder", "item", "open", "as"] as const;

export const readPlace = (search: string): TDrivePlace => {
  const params = new URLSearchParams(search);
  const [drive, folder, item, open, as] = PLACE_KEYS.map((key) => params.get(key) || "");
  return { drive, folder, item, open, as: as === "edit" || as === "versions" ? as : "" };
};

export const writePlace = (search: string, place: Partial<TDrivePlace>): string => {
  const params = new URLSearchParams(search);
  PLACE_KEYS.forEach((key) => {
    const value = place[key];
    if (value) params.set(key, value);
    else params.delete(key);
  });
  const text = params.toString();
  return text ? `?${text}` : "";
};

/** 남에게 보내는 주소. 받은 사람은 볼 수 있는 자료일 때만 열린다. */
export const itemPath = (id: string): string => `/boards${writePlace("", { item: id })}#${BOARD_LIST_TAB.materials}`;

/** 이름을 고칠 때 바꾸지 않는 형식(「.md」)을 떼어 놓는다. */
export const nameParts = (name: string, ext?: string): { stem: string; tail: string } => {
  const tail = ext && name.toLowerCase().endsWith(`.${ext.toLowerCase()}`) ? name.slice(-ext.length - 1) : "";
  return { stem: tail ? name.slice(0, -tail.length) : name, tail };
};
