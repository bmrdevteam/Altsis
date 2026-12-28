/**
 * 사용자 계정 활성화 — 화면 공용 순수 함수
 * (관리자 사용자 관리 · 소유자 아카데미 사용자 탭)
 */
import i18n from "i18n";
import type { TTableHeader } from "components/tableV2/Table";

export type TActiveFilter = "all" | "active" | "inactive";

export type TActivationSkip = {
  _id: string;
  reason: "OWNER" | "SELF" | "NOT_FOUND";
};

type TActiveFlag = { _id: string; isActive?: boolean };

/** isActive가 없으면(기존 계정) 활성으로 본다. */
export const isUserActive = (user: { isActive?: boolean } | null | undefined) =>
  user?.isActive !== false;

export const filterUsersByActive = <T extends TActiveFlag>(
  users: T[],
  filter: TActiveFilter
): T[] => {
  if (filter === "all") return users;
  const wantActive = filter === "active";
  return users.filter((user) => isUserActive(user) === wantActive);
};

export const countUsersByActive = (users: TActiveFlag[]) => {
  let active = 0;
  for (const user of users) if (isUserActive(user)) active += 1;
  return { active, inactive: users.length - active };
};

/** 서버가 바꾼 사용자만 목록에 반영한다. */
export const applyActiveState = <T extends TActiveFlag>(
  users: T[],
  updatedIds: string[],
  isActive: boolean
): T[] => {
  const updated = new Set(updatedIds);
  return users.map((user) =>
    updated.has(user._id)
      ? {
          ...user,
          isActive,
          deactivatedAt: isActive ? (user as any).deactivatedAt : new Date().toISOString(),
        }
      : user
  );
};

/** 표의 상태 열에 쓸 값 */
export const withActiveStatus = <T extends TActiveFlag>(user: T) => ({
  ...user,
  activeStatus: isUserActive(user) ? "active" : "inactive",
});

/** 표의 상태 열. 이름은 화면 언어를 따르므로 그릴 때 부른다. */
export const activeStatusColumn = (): TTableHeader => ({
  text: i18n.t("common:ui.active.column"),
  key: "activeStatus",
  type: "status",
  textAlign: "center",
  fontSize: "12px",
  fontWeight: "600",
  status: {
    active: { text: i18n.t("common:ui.active.active"), color: "green", usual: true },
    inactive: { text: i18n.t("common:ui.active.inactive"), color: "gray" },
  },
  width: "80px",
});

/** 결과 안내 문구 */
export const describeActivationResult = (
  isActive: boolean,
  updatedCount: number,
  skipped: TActivationSkip[]
) => {
  const lines = [
    updatedCount > 0
      ? i18n.t(`common:ui.active.${isActive ? "doneOn" : "doneOff"}${updatedCount === 1 ? "One" : "Many"}`, { n: updatedCount })
      : i18n.t(isActive ? "common:ui.active.noneOn" : "common:ui.active.noneOff"),
  ];
  const byReason = new Map<string, number>();
  for (const skip of skipped) {
    byReason.set(skip.reason, (byReason.get(skip.reason) || 0) + 1);
  }
  byReason.forEach((count, reason) => {
    lines.push(
      i18n.t("common:ui.active.skipped", { what: i18n.exists(`common:ui.active.skip.${reason}`) ? i18n.t(`common:ui.active.skip.${reason}` as "common:ui.active.skip.OWNER") : reason, n: count })
    );
  });
  return lines.join("\n");
};

type TSelectable = { isActive?: boolean; userActive?: boolean };

/** 사용자(isActive)·학기 등록(userActive) 모두에서 선택 후보로 쓸 수 있는지 */
export const isSelectableUser = (entry: TSelectable | null | undefined) =>
  entry?.isActive !== false && entry?.userActive !== false;

/**
 * 수업·보드 선택 목록에서 비활성 계정(졸업·퇴직)을 뺀다.
 * 이미 선택된 사람(keepIds)은 남겨서, 저장할 때 조용히 빠지지 않게 한다.
 */
export const selectableUsers = <T extends TSelectable>(
  list: T[],
  getId: (entry: T) => string,
  keepIds: Iterable<string> = []
): T[] => {
  const keep = new Set(keepIds);
  return list.filter((entry) => isSelectableUser(entry) || keep.has(getId(entry)));
};
