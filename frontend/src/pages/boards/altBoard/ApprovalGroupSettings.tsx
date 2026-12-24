import { useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import style from "./altBoard.module.scss";
import {
  createApprovalGroupId,
  MAX_APPROVAL_GROUPS,
  MAX_GROUP_MEMBERS,
} from "utils/formApprovalGroup";
import type {
  TApprovalPersonGroup,
  TApprovalPersonGroupKind,
} from "types/altForm";
import { TApprovalApprover } from "utils/approvalLine";
import ApprovalCirculationPicker, {
  ApprovalUserSearchInput,
  CirculationUserChips,
} from "./ApprovalCirculationPicker";

type Props = {
  groups: TApprovalPersonGroup[];
  approvalCandidates: TApprovalApprover[];
  circulationCandidates: TApprovalApprover[];
  onChange: (next: TApprovalPersonGroup[]) => void;
};

const KINDS: TApprovalPersonGroupKind[] = ["both", "approver", "circulation"];

const emptyMember = () => ({
  label: "",
  user: { user: "", userId: "", userName: "" },
});

const emptyGroup = (): TApprovalPersonGroup => ({
  id: createApprovalGroupId(),
  title: i18n.t("forms:approvalGroup.newTitle"),
  kind: "both",
  members: [emptyMember()],
});

const moveItem = <T,>(list: T[], from: number, to: number): T[] => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

const kindLabel = (kind: TApprovalPersonGroupKind) =>
  KINDS.includes(kind) ? i18n.t(`forms:approvalGroup.kind.${kind}`) : i18n.t("forms:approvalGroup.fallback");

const groupSummary = (group: TApprovalPersonGroup) => {
  const people = group.members.filter((m) => m.user?.userId).length;
  if (group.kind === "circulation") {
    return i18n.t(people === 1 ? "forms:approvalGroup.summaryPeopleOne" : "forms:approvalGroup.summaryPeopleMany", { kind: kindLabel(group.kind), n: people });
  }
  return i18n.t(group.members.length === 1 ? "forms:approvalGroup.summaryStepsOne" : "forms:approvalGroup.summaryStepsMany", { kind: kindLabel(group.kind), n: group.members.length });
};

const MI = ({ icon, size = 18 }: { icon: string; size?: number }) => (
  <span
    className="material-symbols-outlined"
    style={{ fontSize: size, lineHeight: 1 }}
  >
    {icon}
  </span>
);

const ApprovalGroupSettings = ({
  groups,
  approvalCandidates,
  circulationCandidates,
  onChange,
}: Props) => {
  const { t } = useTranslation("forms");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [groupDrag, setGroupDrag] = useState<number | null>(null);
  const [groupOver, setGroupOver] = useState<number | null>(null);
  const [memberDrag, setMemberDrag] = useState<{
    groupId: string;
    index: number;
  } | null>(null);
  const [memberOver, setMemberOver] = useState<{
    groupId: string;
    index: number;
  } | null>(null);

  const updateGroup = (index: number, patch: Partial<TApprovalPersonGroup>) => {
    onChange(groups.map((g, i) => (i === index ? { ...g, ...patch } : g)));
  };

  const isExpanded = (group: TApprovalPersonGroup) =>
    groups.length === 1 || expandedIds.has(group.id);

  return (
    <div className={style.settingsApprovalGroupsBlock}>
      <div className={style.settingsItemRow}>
        <div className={style.settingsItemText}>
          <span className={style.settingsLabel}>{t("approvalGroup.title")}</span>
          <p className={style.settingsInlineNote}>
            {groups.length === 0
              ? t("approvalGroup.empty")
              : t("approvalGroup.count", { n: groups.length })}
          </p>
        </div>
        <button
          type="button"
          className={style.settingsRubricsAddBtn}
          disabled={groups.length >= MAX_APPROVAL_GROUPS}
          onClick={() => {
            const created = emptyGroup();
            onChange([...groups, created]);
            setExpandedIds(new Set([created.id]));
          }}
        >
          {t("approvalGroup.add")}
        </button>
      </div>

      {groups.length > 0 && (
        <div className={style.settingsApprovalGroupList}>
          {groups.map((group, gi) => {
            const expanded = isExpanded(group);
            const candidates =
              group.kind === "circulation"
                ? circulationCandidates
                : approvalCandidates;
            return (
              <div
                key={group.id}
                className={`${style.settingsRubricCard}${
                  groupDrag === gi ? ` ${style.settingsRubricCardDragging}` : ""
                }${
                  groupOver === gi ? ` ${style.settingsRubricCardDragOver}` : ""
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (groupDrag == null) return;
                  setGroupOver(gi);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (groupDrag == null) return;
                  onChange(moveItem(groups, groupDrag, gi));
                  setGroupDrag(null);
                  setGroupOver(null);
                }}
              >
                <div className={style.settingsRubricCardTop}>
                  <button
                    type="button"
                    className={style.settingsRubricDragHandle}
                    title={t("builder.field.drag")}
                    draggable
                    onDragStart={(e) => {
                      setGroupDrag(gi);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(gi));
                    }}
                    onDragEnd={() => {
                      setGroupDrag(null);
                      setGroupOver(null);
                    }}
                  >
                    <MI icon="drag_indicator" size={18} />
                  </button>
                  {groups.length > 1 && (
                    <button
                      type="button"
                      className={style.settingsRubricCollapseBtn}
                      aria-label={expanded ? t("builder.settings.collapse") : t("builder.settings.expand")}
                      onClick={() =>
                        setExpandedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(group.id)) next.delete(group.id);
                          else next.add(group.id);
                          return next;
                        })
                      }
                    >
                      {expanded ? "▲" : "▼"}
                    </button>
                  )}
                  <input
                    className={style.settingsRubricTitleInput}
                    value={group.title}
                    placeholder={t("approvalGroup.name")}
                    aria-label={t("approvalGroup.name")}
                    onChange={(e) => updateGroup(gi, { title: e.target.value })}
                    onFocus={() => {
                      if (groups.length > 1) {
                        setExpandedIds(new Set([group.id]));
                      }
                    }}
                  />
                  <span className={style.settingsRubricSummaryChip}>
                    {groupSummary(group)}
                  </span>
                  <select
                    className={style.settingsApprovalGroupKind}
                    value={group.kind}
                    aria-label={t("approvalGroup.kindAria")}
                    onChange={(e) => {
                      const kind = e.target.value as TApprovalPersonGroupKind;
                      const nextCandidates =
                        kind === "circulation"
                          ? circulationCandidates
                          : approvalCandidates;
                      const allowedIds = new Set(
                        nextCandidates.map((candidate) => candidate.userId)
                      );
                      if (kind === "circulation") {
                        const members = group.members.filter(
                          (m) =>
                            m.user?.userId &&
                            allowedIds.has(m.user.userId)
                        );
                        updateGroup(gi, {
                          kind,
                          members: members.length ? members : [emptyMember()],
                        });
                        return;
                      }
                      updateGroup(gi, {
                        kind,
                        members: group.members.map((member) =>
                          !member.user?.userId ||
                          allowedIds.has(member.user.userId)
                            ? member
                            : { ...member, user: emptyMember().user }
                        ),
                      });
                    }}
                  >
                    {KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {kindLabel(kind)}
                      </option>
                    ))}
                  </select>
                  <div className={style.settingsRubricCardActions}>
                    <button
                      type="button"
                      className={style.settingsRubricGhostBtn}
                      disabled={groups.length >= MAX_APPROVAL_GROUPS}
                      onClick={() => {
                        const copied: TApprovalPersonGroup = {
                          ...group,
                          id: createApprovalGroupId(),
                          title: t("approvalGroup.copyTitle", { title: group.title || t("approvalGroup.fallback") }),
                          members: group.members.map((m) => ({
                            ...m,
                            user: { ...m.user },
                          })),
                        };
                        const next = [...groups];
                        next.splice(gi + 1, 0, copied);
                        onChange(next);
                        setExpandedIds(new Set([copied.id]));
                      }}
                    >
                      {t("builder.settings.duplicate")}
                    </button>
                    <button
                      type="button"
                      className={style.settingsRubricGhostBtn}
                      onClick={() => {
                        onChange(groups.filter((_, i) => i !== gi));
                        setExpandedIds((prev) => {
                          const next = new Set(prev);
                          next.delete(group.id);
                          return next;
                        });
                      }}
                    >
                      {t("builder.action.delete")}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className={style.settingsRubricCardBody}>
                    {group.kind === "circulation" ? (
                      <ApprovalCirculationPicker
                        selected={group.members
                          .map((m) => m.user)
                          .filter((u) => !!u?.userId)}
                        candidates={candidates}
                        onChange={(users) =>
                          updateGroup(gi, {
                            members: users.map((user) => ({
                              label: "",
                              user,
                            })),
                          })
                        }
                      />
                    ) : (
                      <>
                        <table className={style.settingsRubricTable}>
                          <thead>
                            <tr>
                              <th className={style.settingsRubricLevelDragCell} />
                              <th className={style.settingsApprovalThStep}>
                                {t("approvalGroup.colStep")}
                              </th>
                              <th className={style.settingsApprovalThLabel}>
                                {t("approvalGroup.colName")}
                              </th>
                              <th className={style.settingsApprovalThPerson}>
                                {t("approvalGroup.colPeople")}
                              </th>
                              <th className={style.settingsRubricThActions} />
                            </tr>
                          </thead>
                          <tbody>
                            {group.members.map((member, mi) => {
                              const dragging =
                                memberDrag?.groupId === group.id &&
                                memberDrag.index === mi;
                              const over =
                                memberOver?.groupId === group.id &&
                                memberOver.index === mi;
                              return (
                                <tr
                                  key={`${group.id}-${mi}`}
                                  className={`${
                                    dragging
                                      ? style.settingsRubricLevelDragging
                                      : ""
                                  }${
                                    over
                                      ? ` ${style.settingsRubricLevelDragOver}`
                                      : ""
                                  }`}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    if (memberDrag?.groupId !== group.id) return;
                                    setMemberOver({
                                      groupId: group.id,
                                      index: mi,
                                    });
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    if (memberDrag?.groupId !== group.id) return;
                                    updateGroup(gi, {
                                      members: moveItem(
                                        group.members,
                                        memberDrag.index,
                                        mi
                                      ),
                                    });
                                    setMemberDrag(null);
                                    setMemberOver(null);
                                  }}
                                >
                                  <td className={style.settingsRubricLevelDragCell}>
                                    <button
                                      type="button"
                                      className={style.settingsRubricDragHandle}
                                      title={t("builder.field.drag")}
                                      draggable
                                      onDragStart={(e) => {
                                        setMemberDrag({
                                          groupId: group.id,
                                          index: mi,
                                        });
                                        e.dataTransfer.effectAllowed = "move";
                                      }}
                                      onDragEnd={() => {
                                        setMemberDrag(null);
                                        setMemberOver(null);
                                      }}
                                    >
                                      <MI icon="drag_indicator" size={16} />
                                    </button>
                                  </td>
                                  <td className={style.settingsApprovalStepCell}>
                                    {t("builder.approval.stepNo", { n: mi + 1 })}
                                  </td>
                                  <td>
                                    <input
                                      className={style.settingsRubricLevelInput}
                                      value={member.label}
                                      placeholder={t("builder.approval.stepName")}
                                      aria-label={t("approvalGroup.stepNameAria", { n: mi + 1 })}
                                      onChange={(e) => {
                                        const members = group.members.map(
                                          (m, i) =>
                                            i === mi
                                              ? { ...m, label: e.target.value }
                                              : m
                                        );
                                        updateGroup(gi, { members });
                                      }}
                                    />
                                  </td>
                                  <td className={style.settingsApprovalPersonCell}>
                                    {member.user?.userId ? (
                                      <CirculationUserChips
                                        users={[member.user]}
                                        onRemove={() => {
                                          const members = group.members.map(
                                            (m, i) =>
                                              i === mi
                                                ? {
                                                    ...m,
                                                    user: emptyMember().user,
                                                  }
                                                : m
                                          );
                                          updateGroup(gi, { members });
                                        }}
                                      />
                                    ) : (
                                      <ApprovalUserSearchInput
                                        candidates={candidates}
                                        excludeIds={group.members
                                          .map((m) => m.user.userId)
                                          .filter(Boolean)}
                                        placeholder={t("builder.approval.search")}
                                        ariaLabel={t("approvalGroup.searchAria", { n: mi + 1 })}
                                        onPick={(u) => {
                                          const members = group.members.map(
                                            (m, i) =>
                                              i === mi
                                                ? {
                                                    ...m,
                                                    user: {
                                                      user: u.user,
                                                      userId: u.userId,
                                                      userName: u.userName,
                                                    },
                                                  }
                                                : m
                                          );
                                          updateGroup(gi, { members });
                                        }}
                                      />
                                    )}
                                  </td>
                                  <td className={style.settingsRubricThActions}>
                                    <button
                                      type="button"
                                      className={style.removeBtn}
                                      title={t("builder.approval.removeStep")}
                                      aria-label={t("approvalGroup.removeStepAria", { n: mi + 1 })}
                                      disabled={group.members.length <= 1}
                                      onClick={() =>
                                        updateGroup(gi, {
                                          members: group.members.filter(
                                            (_, i) => i !== mi
                                          ),
                                        })
                                      }
                                    >
                                      ×
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {group.members.length < MAX_GROUP_MEMBERS && (
                          <button
                            type="button"
                            className={style.settingsRubricAddLevel}
                            onClick={() =>
                              updateGroup(gi, {
                                members: [...group.members, emptyMember()],
                              })
                            }
                          >
                            {t("approvalGroup.addStep")}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ApprovalGroupSettings;
