import i18n from "i18n";
import { useMemo, useState } from "react";
import { TMemberUser } from "types/board";
import { formatMemberIdentity, memberMatchesQuery } from "./memberLabel";
import style from "./boardChatContainer.module.scss";

type Props = {
  members: TMemberUser[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  emptyText?: string;
};

const MemberInvitePicker = ({
  members,
  selectedIds,
  onChange,
  emptyText = i18n.t("forms:misc.invite.empty"),
}: Props) => {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!query.trim()) return members;
    return members.filter((m) => memberMatchesQuery(m, query));
  }, [members, query]);

  const filteredIds = filtered.map((m) => m.user);
  const allFilteredSelected =
    filteredIds.length > 0 &&
    filteredIds.every((id) => selectedIds.includes(id));

  const toggleOne = (userId: string) => {
    if (selectedIds.includes(userId)) {
      onChange(selectedIds.filter((id) => id !== userId));
    } else {
      onChange([...selectedIds, userId]);
    }
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const remove = new Set(filteredIds);
      onChange(selectedIds.filter((id) => !remove.has(id)));
    } else {
      const next = new Set(selectedIds);
      filteredIds.forEach((id) => next.add(id));
      onChange(Array.from(next));
    }
  };

  if (members.length === 0) {
    return (
      <div className={style.member_checklist}>
        <div className={style.member_checklist_empty}>{emptyText}</div>
      </div>
    );
  }

  return (
    <div className={style.member_picker}>
      <input
        className={style.member_search}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={i18n.t("forms:misc.invite.search")}
        aria-label={i18n.t("forms:misc.invite.searchAria")}
      />
      <div className={style.member_picker_toolbar}>
        <label className={style.member_check_item}>
          <input
            type="checkbox"
            checked={allFilteredSelected}
            onChange={toggleSelectAllFiltered}
            disabled={filtered.length === 0}
          />
          <span>
            {query.trim()
              ? i18n.t("forms:misc.invite.selectFiltered", { n: filtered.length })
              : i18n.t("forms:misc.invite.selectAll", { n: members.length })}
          </span>
        </label>
        <span className={style.member_selected_count}>
          {i18n.t("forms:misc.invite.selected", { n: selectedIds.length })}
        </span>
      </div>
      <div className={style.member_checklist}>
        {filtered.length === 0 ? (
          <div className={style.member_checklist_empty}>
            {i18n.t("forms:misc.invite.noResults")}
          </div>
        ) : (
          filtered.map((member) => (
            <label key={member.user} className={style.member_check_item}>
              <input
                type="checkbox"
                checked={selectedIds.includes(member.user)}
                onChange={() => toggleOne(member.user)}
              />
              <span>{formatMemberIdentity(member)}</span>
            </label>
          ))
        )}
      </div>
    </div>
  );
};

export default MemberInvitePicker;
