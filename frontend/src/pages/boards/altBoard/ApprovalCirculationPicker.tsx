import i18n from "i18n";
import { useMemo, useState } from "react";
import style from "./altBoard.module.scss";
import { formatApproverLabel, TApprovalApprover } from "utils/approvalLine";
import { nameWithLoginId } from "utils/personId";
import type { TBoard, TBoardMembers, TMemberUser } from "types/board";
import { isSchoolManager } from "utils/schoolManager";
import { isAccessListCustom } from "./formAccess";

export function uniqueApprovalCandidates(
  ...lists: Array<
    | Array<{ user?: string; userId?: string; userName?: string }>
    | undefined
  >
): TApprovalApprover[] {
  const seen = new Set<string>();
  const out: TApprovalApprover[] = [];
  for (const list of lists) {
    for (const u of list || []) {
      if (!u?.userId || seen.has(u.userId)) continue;
      seen.add(u.userId);
      out.push({
        user: String(u.user || ""),
        userId: u.userId,
        userName: u.userName || u.userId,
      });
    }
  }
  return out;
}

const boardCreator = (board: TBoard): TMemberUser[] =>
  board.creator && board.creatorId
    ? [
        {
          user: board.creator,
          userId: board.creatorId,
          userName: board.creatorName || board.creatorId,
        },
      ]
    : [];

const memberMatchesFormWriterGroup = (
  member: TMemberUser,
  groups?: TBoardMembers["groups"],
  schoolRef?: unknown
) => {
  if (!groups) return false;
  if (groups.manager && isSchoolManager(member, schoolRef)) return true;
  return !!(member.role && groups[member.role]);
};

type TApprovalFormWriters = { writers?: TBoardMembers | null; schoolApprovers?: TApprovalApprover[] };

/** 양식 작성 권한이 지정되면 그 명단. 아니면 보드 작성자 + 보드 관리자. 결재자 범위가 「학교」면 학교의 교사와 관리자를 잇는다. */
export function approvalCandidatesForForm(
  form: TApprovalFormWriters | null | undefined,
  board: TBoard,
  resolvedMembers: TMemberUser[] = []
): TApprovalApprover[] {
  if (isAccessListCustom(form?.writers)) {
    const groups = form?.writers?.groups;
    const fromGroups =
      groups?.manager || groups?.teacher || groups?.student
        ? resolvedMembers.filter((member) =>
            memberMatchesFormWriterGroup(
              member,
              groups,
              board.school || board.schoolId
            )
          )
        : [];
    return uniqueApprovalCandidates(form?.writers?.users, fromGroups, form?.schoolApprovers);
  }

  const roleBased = resolvedMembers.filter((member) => {
    const boardRole = board.altBoardRole?.[String(member.user)];
    return boardRole === "admin" || boardRole === "writer";
  });
  return uniqueApprovalCandidates(
    board.writers?.users,
    roleBased,
    boardCreator(board),
    form?.schoolApprovers
  );
}

export function circulationCandidatesForBoard(
  board: TBoard,
  resolvedMembers: TMemberUser[] = []
): TApprovalApprover[] {
  return uniqueApprovalCandidates(
    board.circulationCandidates,
    resolvedMembers,
    board.members?.users,
    board.writers?.users,
    boardCreator(board)
  );
}

export function filterApprovalCandidates(
  candidates: TApprovalApprover[],
  query: string,
  excludeIds?: Iterable<string>
): TApprovalApprover[] {
  const excluded =
    excludeIds instanceof Set ? excludeIds : new Set(excludeIds || []);
  const q = query.trim();
  return candidates.filter((u) => {
    if (excluded.has(u.userId)) return false;
    if (!q) return true;
    return (
      u.userName.includes(q) ||
      u.userId.toLowerCase().includes(q.toLowerCase())
    );
  });
}

type SearchInputProps = {
  candidates: TApprovalApprover[];
  excludeIds?: Iterable<string>;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  onPick: (user: TApprovalApprover) => void;
};

export function ApprovalUserSearchInput({
  candidates,
  excludeIds,
  disabled,
  placeholder = i18n.t("forms:builder.approval.search"),
  ariaLabel = i18n.t("forms:builder.approval.search"),
  onPick,
}: SearchInputProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const excluded = useMemo(
    () => (excludeIds instanceof Set ? excludeIds : new Set(excludeIds || [])),
    [excludeIds]
  );
  const remainingCount = useMemo(
    () => candidates.filter((u) => !excluded.has(u.userId)).length,
    [candidates, excluded]
  );
  const matches = useMemo(
    () => filterApprovalCandidates(candidates, query, excluded),
    [candidates, query, excluded]
  );
  const canOpen = remainingCount > 0;
  const showList = open && canOpen;

  const pick = (u: TApprovalApprover) => {
    onPick(u);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className={style.userSearchWrap}>
      <input
        className={style.textInput}
        placeholder={placeholder}
        value={query}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={showList}
        aria-haspopup="listbox"
        onFocus={() => {
          if (canOpen) setOpen(true);
        }}
        onMouseDown={() => {
          if (!disabled && canOpen) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value);
          if (canOpen) setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            setOpen(false);
          }
        }}
      />
      {showList && (
        <div
          className={style.userSearchDropdown}
          data-user-search-dropdown
          role="listbox"
        >
          {matches.length > 0 ? (
            matches.map((u) => (
              <div
                key={u.userId}
                className={style.userSearchItem}
                role="option"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(u)}
              >
                {nameWithLoginId(u, " ")}
              </div>
            ))
          ) : (
            <div className={style.userSearchEmpty} role="status">
              {i18n.t("forms:misc.picker.noResults")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type ChipProps = {
  users: TApprovalApprover[];
  onRemove?: (userId: string) => void;
};

export function CirculationUserChips({ users, onRemove }: ChipProps) {
  if (!users.length) return null;
  return (
    <div className={style.circulationChips}>
      {users.map((u) => (
        <span
          key={u.userId}
          className={`${style.circulationChip}${
            onRemove ? ` ${style.circulationChipRemovable}` : ""
          }`}
        >
          {formatApproverLabel(u)}
          {onRemove && (
            <button
              type="button"
              className={style.removeBtn}
              aria-label={i18n.t("forms:misc.picker.removeAria", { name: u.userName || u.userId })}
              onClick={() => onRemove(u.userId)}
            >
              ×
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

type Props = {
  selected: TApprovalApprover[];
  candidates: TApprovalApprover[];
  disabled?: boolean;
  onChange: (next: TApprovalApprover[]) => void;
  placeholder?: string;
};

const ApprovalCirculationPicker = ({
  selected,
  candidates,
  disabled,
  onChange,
  placeholder = i18n.t("forms:builder.approval.search"),
}: Props) => {
  const selectedIds = selected.map((u) => u.userId);

  return (
    <div className={style.userSelectContainer}>
      <CirculationUserChips
        users={selected}
        onRemove={
          disabled
            ? undefined
            : (userId) =>
                onChange(selected.filter((s) => s.userId !== userId))
        }
      />
      {!disabled && (
        <ApprovalUserSearchInput
          candidates={candidates}
          excludeIds={selectedIds}
          placeholder={placeholder}
          ariaLabel={i18n.t("forms:misc.picker.circAria")}
          onPick={(u) =>
            onChange([
              ...selected,
              {
                user: u.user,
                userId: u.userId,
                userName: u.userName,
              },
            ])
          }
        />
      )}
    </div>
  );
};

export default ApprovalCirculationPicker;
