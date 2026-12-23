/**
 * 사용자 목록 위의 활성 상태 필터 + 선택 활성화/비활성화 버튼
 *
 * 졸업·퇴직한 사용자는 비활성화하면 로그인할 수 없고, 새 학기에 등록되지 않으며,
 * ALT 활성 사용자(과금) 수에서 빠진다. 기록은 남는다.
 */
import i18n from "i18n";
import { intlLocale } from "i18n/format";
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

const FILTERS: TActiveFilter[] = ["all", "active", "inactive"];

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
      alert(i18n.t("common:ui.active.noneSelected"));
      return;
    }
    const message = isActive
      ? i18n.t(selected.length === 1 ? "common:ui.active.confirmOnOne" : "common:ui.active.confirmOnMany", { n: selected.length })
      : i18n.t(selected.length === 1 ? "common:ui.active.confirmOffOne" : "common:ui.active.confirmOffMany", { n: selected.length });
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
      <div role="group" aria-label={i18n.t("common:ui.active.filterAria")} style={{ display: "flex", gap: 4 }}>
        {FILTERS.map((key) => {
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
              {`${i18n.t(`common:ui.active.${key}`)} ${countOf(key).toLocaleString(intlLocale())}`}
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
          {i18n.t("common:ui.active.deactivate")}
        </Button>
        <Button
          type="ghost"
          disabled={busy}
          onClick={() => run(true)}
          style={{ borderRadius: 4, height: 32 }}
        >
          {i18n.t("common:ui.active.activate")}
        </Button>
      </div>
    </div>
  );
};

export default UserActiveControls;
