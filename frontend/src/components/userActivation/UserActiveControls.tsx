/**
 * 사용자 목록 위의 활성 상태 필터 + 선택 활성화/비활성화 버튼
 *
 * 졸업·퇴직한 사용자는 비활성화하면 로그인할 수 없고, 새 학기에 등록되지 않으며,
 * ALT 활성 사용자(과금) 수에서 빠진다. 기록은 남는다.
 */
import { useState } from "react";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import {
  countUsersByActive,
  describeActivationResult,
  TActiveFilter,
} from "./userActivation";

type Props = {
  users: { _id: string; isActive?: boolean }[];
  filter: TActiveFilter;
  onFilterChange: (next: TActiveFilter) => void;
  /** 표에서 체크한 행 */
  getSelected: () => { _id: string }[];
  onUpdated: (updatedIds: string[], isActive: boolean) => void;
  /** 소유자가 다른 아카데미 사용자를 바꿀 때 */
  academyId?: string;
};

const FILTERS: { key: TActiveFilter; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "active", label: "활성" },
  { key: "inactive", label: "비활성" },
];

const UserActiveControls = ({
  users,
  filter,
  onFilterChange,
  getSelected,
  onUpdated,
  academyId,
}: Props) => {
  const { UserAPI } = useAPIv2();
  const [busy, setBusy] = useState(false);
  const counts = countUsersByActive(users);
  const countOf = (key: TActiveFilter) =>
    key === "all" ? users.length : counts[key];

  const run = async (isActive: boolean) => {
    const selected = getSelected();
    if (selected.length === 0) {
      alert("선택된 사용자가 없습니다.");
      return;
    }
    const message = isActive
      ? `선택한 ${selected.length}명을 활성화할까요?\n활성 사용자 수(과금 기준)에 다시 포함됩니다.`
      : `선택한 ${selected.length}명을 비활성화할까요?\n로그인할 수 없게 되고 활성 사용자 수(과금 기준)에서 빠집니다. 기록은 남습니다.`;
    if (!window.confirm(message)) return;

    setBusy(true);
    try {
      const { updated, skipped } = await UserAPI.UUsersActive({
        data: {
          userIds: selected.map((user) => user._id),
          isActive,
          ...(academyId ? { academyId } : {}),
        },
      });
      onUpdated(updated, isActive);
      alert(describeActivationResult(isActive, updated.length, skipped));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        margin: "0 12px 12px",
      }}
    >
      <div role="group" aria-label="계정 상태 필터" style={{ display: "flex", gap: 4 }}>
        {FILTERS.map(({ key, label }) => {
          const selected = filter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              onClick={() => onFilterChange(key)}
              style={{
                cursor: "pointer",
                borderRadius: 4,
                height: 32,
                padding: "0 12px",
                border: "var(--border-default)",
                fontWeight: selected ? 600 : 400,
                color: selected ? "var(--primary-text-color)" : "var(--accent-2)",
                background: selected
                  ? "var(--primary-background-color)"
                  : "var(--background-color)",
              }}
            >
              {`${label} ${countOf(key).toLocaleString("ko-KR")}`}
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <Button
          type="ghost"
          disabled={busy}
          onClick={() => run(false)}
          style={{ borderRadius: 4, height: 32 }}
        >
          선택 비활성화
        </Button>
        <Button
          type="ghost"
          disabled={busy}
          onClick={() => run(true)}
          style={{ borderRadius: 4, height: 32 }}
        >
          선택 활성화
        </Button>
      </div>
    </div>
  );
};

export default UserActiveControls;
