/**
 * 사용자 계정 활성화 — 화면 공용 순수 함수
 * (관리자 사용자 관리 · 소유자 아카데미 사용자 탭)
 */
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

export const ACTIVE_STATUS_COLUMN: TTableHeader = {
  text: "상태",
  key: "activeStatus",
  type: "status",
  textAlign: "center",
  fontSize: "12px",
  fontWeight: "600",
  status: {
    active: { text: "활성", color: "green" },
    inactive: { text: "비활성", color: "gray" },
  },
  width: "80px",
};

const SKIP_LABEL: Record<TActivationSkip["reason"], string> = {
  OWNER: "소유자 계정",
  SELF: "본인 계정",
  NOT_FOUND: "찾을 수 없는 계정",
};

/** 결과 안내 문구 */
export const describeActivationResult = (
  isActive: boolean,
  updatedCount: number,
  skipped: TActivationSkip[]
) => {
  const action = isActive ? "활성화" : "비활성화";
  const lines = [
    updatedCount > 0
      ? `${updatedCount}명을 ${action}했습니다.`
      : `${action}할 사용자가 없습니다. (이미 ${action}된 상태일 수 있습니다)`,
  ];
  const byReason = new Map<string, number>();
  for (const skip of skipped) {
    byReason.set(skip.reason, (byReason.get(skip.reason) || 0) + 1);
  }
  byReason.forEach((count, reason) => {
    lines.push(
      `${SKIP_LABEL[reason as TActivationSkip["reason"]] || reason} ${count}명은 바꾸지 않았습니다.`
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
