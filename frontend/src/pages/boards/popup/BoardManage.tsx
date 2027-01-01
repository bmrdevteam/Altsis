/**
 * @file Board Manage Popup
 *
 * @author
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 */

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BOARD_TAB, courseBoardTabName } from "utils/boardTabs";
import { selectableUsers } from "components/userActivation/userActivation";
import _ from "lodash";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import BoardTransferBar from "./BoardTransferBar";
import BoardRoleGroups, { TBoardRole } from "./BoardRoleGroups";
import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Button from "components/button/Button";
import Textarea from "components/textarea/Textarea";
import CourseCoverImageEditor from "pages/courses/view/CourseCoverImageEditor";
import { saveBoardCover } from "./saveBoardCover";

import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";

import {
  TBoard,
  TBoardContentViewMode,
  TBoardMembers,
  TBoardNotificationEvents,
  TMemberUser,
} from "types/board";

import bStyle from "../boards.module.scss";
import { BoardLinkSyllabusPicker } from "./BoardDuplicateFlow";
import BoardChatIconPicker from "./BoardChatIconPicker";
import { useAppNavigate } from "hooks/useAppNavigate";
import {
  formatMemberIdentity,
  memberMatchesQuery,
} from "../altBoard/memberLabel";

type Props = {
  board: TBoard;
  setState: (state: boolean) => void;
  onSuccess?: () => void; onDeleted?: () => void; // 지운 뒤 할 일(없으면 onSuccess). 보드 화면은 지운 보드를 다시 읽지 않고 목록으로(#2484)
  onDuplicateRequest?: () => void;
};

/** board.members가 없으면 레거시 permissionRead에서 변환 */
const resolveMembers = (board: TBoard): TBoardMembers => {
  if (board.members?.groups) return board.members;
  if (board.permissionRead) {
    return {
      groups: {
        manager: board.permissionRead.manager ?? true,
        teacher: board.permissionRead.teacher ?? true,
        student: board.permissionRead.student ?? true,
      },
      users: (board.permissionRead.exceptions || [])
        .filter((e) => e.isAllowed)
        .map((e) => ({ user: e.user, userId: e.userId, userName: e.userName })),
    };
  }
  return { groups: { manager: true, teacher: true, student: true }, users: [] };
};

/** board.writers가 없으면 레거시 permissionWrite에서 변환 */
const resolveWriters = (board: TBoard): TBoardMembers => {
  if (board.writers?.groups) return board.writers;
  if (board.permissionWrite) {
    return {
      groups: {
        manager: board.permissionWrite.manager ?? true,
        teacher: board.permissionWrite.teacher ?? true,
        student: board.permissionWrite.student ?? false,
      },
      users: (board.permissionWrite.exceptions || [])
        .filter((e) => e.isAllowed)
        .map((e) => ({ user: e.user, userId: e.userId, userName: e.userName })),
    };
  }
  return {
    groups: { manager: true, teacher: true, student: false },
    users: [],
  };
};

/** 알림 설정 줄의 순서. 이름과 설명은 사전(boards:manage.notif)에서 찾는다. */
const NOTIF_KEYS: (keyof TBoardNotificationEvents)[] = [
  "newPost", "boardInvitation", "altFormApprovalRequest", "altFormApprovalResult", "formDeadlineCalendar",
];

const BoardManagePopup = ({
  board,
  setState,
  onSuccess, onDeleted,
  onDuplicateRequest,
}: Props) => {
  const { t } = useTranslation("boards");
  const { currentRegistration, currentSeason, currentSchool } = useAuth();
  const { BoardAPI, RegistrationAPI, UserAPI } = useAPIv2();
  const navigate = useAppNavigate();
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description || "");

  // 새 멤버/작성자 구조
  const initialMembers = resolveMembers(board);
  const initialWriters = resolveWriters(board);
  const [members, setMembers] = useState<TBoardMembers>(initialMembers);
  const [writers, setWriters] = useState<TBoardMembers>(initialWriters);

  const [notifEvents, setNotifEvents] = useState<TBoardNotificationEvents>(
    board.notificationEvents || {
      newPost: false,
      boardInvitation: false,
      altFormApprovalRequest: false,
      altFormApprovalResult: false,
      formDeadlineCalendar: false,
    }
  );

  const [chatEnabled, setChatEnabled] = useState(board.chatEnabled !== false);
  const [chatIcon, setChatIcon] = useState(board.chatIcon || "");
  const [contentViewMode, setContentViewMode] = useState<TBoardContentViewMode>(
    board.contentViewMode === "blog" ? "blog" : "table"
  );

  const [coverColor, setCoverColor] = useState(board.coverColor || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const schoolChatEnabled =
    currentSchool?.chatEnabled !== false &&
    currentSchool?.academyFeatures?.chatEnabled !== false;

  // 쿼터 사용자 목록 (초대용)
  const [registrationList, setRegistrationList] = useState<any[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [writerSearch, setWriterSearch] = useState("");

  const coverFileRef = useRef<File | null>(null);
  const coverUrlRef = useRef<string>("");
  const [coverRemoved, setCoverRemoved] = useState(false);

  useEffect(() => {
    const seasonId =
      board.scope === "season" && board.season
        ? board.season
        : currentRegistration?.season || currentSeason?._id;

    const applyCandidateList = (list: any[]) => {
      // 초대 후보에서 비활성(졸업·퇴직) 계정은 숨긴다.
      // 이미 멤버·작성자인 사람은 남겨 체크를 해제할 수 있게 한다.
      setRegistrationList(
        selectableUsers(
          list,
          (entry: any) => entry.userId,
          [...initialMembers.users, ...initialWriters.users].map(
            (member) => member.userId
          )
        )
      );

      // altBoardRole에서 멤버 자동 복원 (기존 보드 마이그레이션)
      if (board.altBoardRole && initialMembers.users.length === 0) {
        const altMembers: { user: string; userId: string; userName: string }[] =
          [];
        const altWriters: { user: string; userId: string; userName: string }[] =
          [];
        for (const [userOid, role] of Object.entries(board.altBoardRole)) {
          const reg = list.find(
            (r: any) => r.user === userOid || r._id === userOid
          );
          if (reg) {
            altMembers.push({
              user: reg.user || reg._id,
              userId: reg.userId,
              userName: reg.userName,
            });
            if (role === "admin" || role === "writer") {
              altWriters.push({
                user: reg.user || reg._id,
                userId: reg.userId,
                userName: reg.userName,
              });
            }
          }
        }
        if (altMembers.length > 0) {
          setMembers((prev) => ({
            ...prev,
            users: _.uniqBy([...prev.users, ...altMembers], (x) => x.userId),
          }));
        }
        if (altWriters.length > 0) {
          setWriters((prev) => ({
            ...prev,
            users: _.uniqBy([...prev.users, ...altWriters], (x) => x.userId),
          }));
        }
      }
    };

    if (seasonId) {
      RegistrationAPI.RRegistrations({
        query: { season: seasonId },
      })
        .then(({ registrations }) => {
          applyCandidateList(_.uniqBy(registrations, "userId"));
        })
        .catch(() => {});
    } else if (currentSchool?._id) {
      // 시즌 없음: 학교 소속 사용자를 초대 후보로 (규칙 A)
      UserAPI.RUsers({ query: { sid: currentSchool._id } })
        .then(({ users }) => {
          const list = _.uniqBy(
            users.map((u: any) => ({
              user: u._id,
              userId: u.userId,
              userName: u.userName,
              isActive: u.isActive,
              role: isSchoolManager(u, currentSchool?._id)
                ? "manager"
                : undefined,
            })),
            "userId"
          );
          applyCandidateList(list);
        })
        .catch(() => {});
    }
  }, []);

  /** 멤버 체크박스 토글 */
  const handleToggleMember = (
    u: { user: string; userId: string; userName: string },
    checked: boolean
  ) => {
    if (checked) {
      setMembers((prev) => ({
        ...prev,
        users: _.uniqBy(
          [...prev.users, { user: u.user, userId: u.userId, userName: u.userName }],
          (x) => x.userId
        ),
      }));
    } else {
      setMembers((prev) => ({
        ...prev,
        users: prev.users.filter((x) => x.userId !== u.userId),
      }));
      // 멤버에서 해제하면 작성자에서도 제거
      setWriters((prev) => ({
        ...prev,
        users: prev.users.filter((x) => x.userId !== u.userId),
      }));
    }
  };

  /** 역할 전체 묶음 빼기. 멤버에서 빼면 작성 권한에서도 뺀다. */
  const removeRole = (role: TBoardRole, side: "members" | "writers") => {
    const without = (prev: TBoardMembers) => ({ ...prev, groups: { ...prev.groups, [role]: false } });
    if (side === "members") setMembers(without);
    setWriters(without);
  };

  /** 작성자 체크박스 토글 */
  const handleToggleWriter = (u: TMemberUser, checked: boolean) => {
    if (checked) {
      setWriters((prev) => ({
        ...prev,
        users: _.uniqBy([...prev.users, u], (x) => x.userId),
      }));
    } else {
      setWriters((prev) => ({
        ...prev,
        users: prev.users.filter((x) => x.userId !== u.userId),
      }));
    }
  };

  /** 멤버 전체 선택/해제 (그룹 단위) */
  const handleToggleAllMembers = (
    users: { user: string; userId: string; userName: string }[],
    checked: boolean
  ) => {
    if (checked) {
      setMembers((prev) => ({
        ...prev,
        users: _.uniqBy(
          [
            ...prev.users,
            ...users.map((u) => ({
              user: u.user,
              userId: u.userId,
              userName: u.userName,
            })),
          ],
          (x) => x.userId
        ),
      }));
    } else {
      const removeIds = new Set(users.map((u) => u.userId));
      setMembers((prev) => ({
        ...prev,
        users: prev.users.filter((x) => !removeIds.has(x.userId)),
      }));
      setWriters((prev) => ({
        ...prev,
        users: prev.users.filter((x) => !removeIds.has(x.userId)),
      }));
    }
  };

  /** 작성자 전체 선택/해제 */
  const handleToggleAllWriters = (
    users: { user: string; userId: string; userName: string }[],
    checked: boolean
  ) => {
    if (checked) {
      setWriters((prev) => ({
        ...prev,
        users: _.uniqBy(
          [
            ...prev.users,
            ...users.map((u) => ({
              user: u.user,
              userId: u.userId,
              userName: u.userName,
            })),
          ],
          (x) => x.userId
        ),
      }));
    } else {
      const removeIds = new Set(users.map((u) => u.userId));
      setWriters((prev) => ({
        ...prev,
        users: prev.users.filter((x) => !removeIds.has(x.userId)),
      }));
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert(t("manage.nameRequired"));
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. 기본 정보 수정
      await BoardAPI.UBoard({
        params: { _id: board._id },
        data: {
          name: name.trim(),
          description: description.trim(),
          coverColor: coverColor || undefined,
          notificationEvents: notifEvents,
          chatEnabled,
          chatIcon,
          contentViewMode,
          ...(!_.isEqual(members.groups, initialMembers.groups) && { memberGroups: members.groups }),
          ...(!_.isEqual(writers.groups, initialWriters.groups) && { writerGroups: writers.groups }),
        },
      });

      // 2. 커버 이미지 처리
      await saveBoardCover(BoardAPI, board._id, { file: coverFileRef.current, url: coverUrlRef.current, removed: coverRemoved }); // 「URL 입력」도 저장(#2587)

      // 3. 개별 멤버 동기화
      const prevMemberUserIds = new Set(
        initialMembers.users.map((u) => u.userId)
      );
      const newMemberUserIds = new Set(members.users.map((u) => u.userId));

      for (const u of members.users) {
        if (!prevMemberUserIds.has(u.userId)) {
          await BoardAPI.CBoardMemberUser({
            params: { _id: board._id },
            data: { user: u.user, userId: u.userId, userName: u.userName },
          });
        }
      }
      for (const u of initialMembers.users) {
        if (!newMemberUserIds.has(u.userId)) {
          await BoardAPI.DBoardMemberUser({
            params: { _id: board._id },
            query: { userId: u.userId },
          });
        }
      }

      // 4. 개별 작성자 동기화
      const prevWriterUserIds = new Set(
        initialWriters.users.map((u) => u.userId)
      );
      const newWriterUserIds = new Set(writers.users.map((u) => u.userId));

      for (const u of writers.users) {
        if (!prevWriterUserIds.has(u.userId)) {
          await BoardAPI.CBoardWriterUser({
            params: { _id: board._id },
            data: { user: u.user, userId: u.userId, userName: u.userName },
          });
        }
      }
      for (const u of initialWriters.users) {
        if (!newWriterUserIds.has(u.userId)) {
          await BoardAPI.DBoardWriterUser({
            params: { _id: board._id },
            query: { userId: u.userId },
          });
        }
      }

      alert(t("manage.saved"));
      setState(false);
      onSuccess?.();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (board.isDefault) {
      alert(t("manage.defaultNoDelete"));
      return;
    }

    if (!window.confirm(t("manage.deleteConfirm"))) {
      return;
    }

    setIsDeleting(true);

    try {
      await BoardAPI.DBoard({ params: { _id: board._id } });
      alert(t("manage.deleted"));
      setState(false);
      (onDeleted ?? onSuccess)?.();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsDeleting(false);
    }
  };

  /** 그룹 헤더 스타일 */
  const groupHeaderStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "6px 12px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--text-color-2)",
    backgroundColor: "var(--background-color-2)",
    borderBottom: "1px solid var(--border-color)",
    cursor: "pointer",
  };

  const attachRegistrationIdentity = (users: TMemberUser[]): TMemberUser[] => {
    if (registrationList.length === 0) return users;
    const byId = new Map(
      registrationList.map((r: { userId: string }) => [r.userId, r])
    );
    return users.map((u) => {
      const reg = byId.get(u.userId) as
        | { role?: string; grade?: string; group?: string }
        | undefined;
      if (!reg) return u;
      return {
        ...u,
        role:
          u.role ||
          (reg.role === "teacher" || reg.role === "student" || reg.role === "parent"
            ? reg.role
            : undefined),
        grade: u.grade || reg.grade,
        group: u.group || reg.group,
      };
    });
  };

  /** 체크박스 리스트 렌더링 */
  const renderCheckboxList = (
    items: {
      user: string;
      userId: string;
      userName: string;
      role?: string;
      grade?: string;
      group?: string;
    }[],
    selectedIds: Set<string>,
    onToggle: (
      u: { user: string; userId: string; userName: string },
      checked: boolean
    ) => void,
    onToggleAll: (
      users: { user: string; userId: string; userName: string }[],
      checked: boolean
    ) => void,
    searchTerm: string,
    grouped?: boolean
  ) => {
    const filtered = items.filter(
      (u) => !searchTerm || memberMatchesQuery(u, searchTerm)
    );

    if (filtered.length === 0) {
      return (
        <div
          style={{
            padding: "16px",
            textAlign: "center",
            fontSize: "13px",
            color: "var(--text-color-2)",
          }}
        >
          {searchTerm ? t("manage.noResults") : t("manage.noUsers")}
        </div>
      );
    }

    const renderRow = (u: {
      user: string;
      userId: string;
      userName: string;
      role?: string;
      grade?: string;
      group?: string;
    }) => (
      <label
        key={u.userId}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "6px 12px",
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          checked={selectedIds.has(u.userId)}
          onChange={(e) => onToggle(u, e.target.checked)}
        />
        <span style={{ fontSize: "13px" }}>
          {formatMemberIdentity(u)}
        </span>
      </label>
    );

    const renderGroupHeader = (
      label: string,
      groupItems: { user: string; userId: string; userName: string }[],
      extraStyle?: React.CSSProperties
    ) => {
      const allSelected = groupItems.every((u) => selectedIds.has(u.userId));
      return (
        <label style={{ ...groupHeaderStyle, ...extraStyle }}>
          <input
            type="checkbox"
            checked={allSelected}
            onChange={(e) => onToggleAll(groupItems, e.target.checked)}
          />
          {label} ({groupItems.length})
        </label>
      );
    };

    if (!grouped) {
      const allSelected = filtered.every((u) => selectedIds.has(u.userId));
      return (
        <>
          <label style={groupHeaderStyle}>
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => onToggleAll(filtered, e.target.checked)}
            />
            {t("manage.selectAll", { n: filtered.length })}
          </label>
          {filtered.map(renderRow)}
        </>
      );
    }

    const teachers = filtered.filter((u) => u.role === "teacher");
    const students = filtered.filter((u) => u.role === "student");
    const parents = filtered.filter((u) => u.role === "parent");
    const others = filtered.filter(
      (u) => u.role !== "teacher" && u.role !== "student" && u.role !== "parent"
    );

    // 시즌 없이 학교 소속만 불러온 경우 role이 없을 수 있음 → 전체 목록으로 표시
    if (
      teachers.length === 0 &&
      students.length === 0 &&
      parents.length === 0 &&
      others.length > 0
    ) {
      return (
        <>
          {renderGroupHeader(t("manage.group.school"), others)}
          {others.map(renderRow)}
        </>
      );
    }

    return (
      <>
        {teachers.length > 0 && (
          <>
            {renderGroupHeader(t("manage.group.teacher"), teachers)}
            {teachers.map(renderRow)}
          </>
        )}
        {students.length > 0 && (
          <>
            {renderGroupHeader(t("manage.group.student"), students, {
              borderTop:
                teachers.length > 0
                  ? "1px solid var(--border-color)"
                  : undefined,
            })}
            {students.map(renderRow)}
          </>
        )}
        {parents.length > 0 && (
          <>
            {renderGroupHeader(t("manage.group.parent"), parents, {
              borderTop:
                teachers.length > 0 || students.length > 0
                  ? "1px solid var(--border-color)"
                  : undefined,
            })}
            {parents.map(renderRow)}
          </>
        )}
        {others.length > 0 && (
          <>
            {renderGroupHeader(t("manage.group.etc"), others, {
              borderTop:
                teachers.length > 0 || students.length > 0 || parents.length > 0
                  ? "1px solid var(--border-color)"
                  : undefined,
            })}
            {others.map(renderRow)}
          </>
        )}
      </>
    );
  };

  return (
    <Popup
      setState={setState}
      title={t("manage.title")}
      closeBtn
      contentScroll
      style={{ maxWidth: "600px", width: "100%" }}
      footer={
        <div
          style={{
            display: "flex",
            gap: "12px",
            justifyContent: "space-between",
          }}
        >
          <div>
            {!board.isDefault && (
              <Button
                type="ghost"
                onClick={handleDelete}
                disabled={isDeleting}
                style={{ color: "var(--red)" }}
              >
                {isDeleting ? t("manage.deleting") : t("manage.delete")}
              </Button>
            )}
          </div>
          <div style={{ display: "flex", gap: "12px" }}>
            <Button type="ghost" onClick={() => setState(false)}>
              {t("manage.cancel")}
            </Button>
            <Button
              type="ghost"
              onClick={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? t("manage.saving") : t("manage.save")}
            </Button>
          </div>
        </div>
      }
    >
      <div>
        {/* 복제 · 템플릿으로 저장 · 내려받기(#2822) */}
        {onDuplicateRequest && (
          <BoardTransferBar
            board={board}
            disabled={isSubmitting || isDeleting}
            onDuplicate={onDuplicateRequest}
          />
        )}

        {/* 수업 연결 */}
        <div style={{ marginBottom: "24px" }}>
          <h4
            style={{
              marginBottom: "8px",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            {t("manage.link.title")}
          </h4>
          {board.syllabus || board.syllabusMeta ? (
            <p
              style={{
                fontSize: 13,
                color: "var(--text-color-2)",
                lineHeight: 1.5,
              }}
            >
              {t("manage.link.linked", { name: board.syllabusMeta?.classTitle || board.name })}
              {board.syllabusMeta?.coursePath && (
                <>
                  {" "}
                  <button
                    type="button"
                    className={bStyle.textBtn}
                    onClick={() => {
                      setState(false);
                      navigate(`${board.syllabusMeta!.coursePath}#${courseBoardTabName(BOARD_TAB.activities)}`);
                    }}
                  >
                    {t("manage.link.open")}
                  </button>
                </>
              )}
            </p>
          ) : showLinkPicker ? (
            <BoardLinkSyllabusPicker
              boardId={board._id}
              onCancel={() => setShowLinkPicker(false)}
              onLinked={(_b, syllabus) => {
                alert(t("manage.link.done", { name: syllabus.classTitle }));
                setState(false);
                onSuccess?.();
                navigate(`/courses/mentoring/${syllabus._id}#${courseBoardTabName(BOARD_TAB.activities)}`);
              }}
            />
          ) : (
            <div>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--text-color-2)",
                  marginBottom: 8,
                  lineHeight: 1.5,
                }}
              >
                {t("manage.link.none")}
              </p>
              <Button type="ghost" onClick={() => setShowLinkPicker(true)}>
                {t("manage.link.button")}
              </Button>
            </div>
          )}
        </div>

        {/* 기본 정보 */}
        <div style={{ marginBottom: "24px" }}>
          <h4
            style={{
              marginBottom: "12px",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            {t("manage.basic")}
          </h4>
          <div style={{ marginBottom: "16px" }}>
            <Input
              label={t("manage.name")}
              placeholder={t("manage.namePlaceholder")}
              defaultValue={name}
              onChange={(e: any) => setName(e.target.value)}
              required
              disabled={board.isDefault}
            />
            {board.isDefault && (
              <p
                style={{
                  fontSize: "12px",
                  color: "var(--text-color-2)",
                  marginTop: "4px",
                }}
              >
                {t("manage.defaultNameLocked")}
              </p>
            )}
          </div>
          <div style={{ marginBottom: "16px" }}>
            <div
              style={{
                display: "block",
                fontSize: "14px",
                fontWeight: 500,
                marginBottom: "6px",
              }}
            >
              {t("manage.scope")}
            </div>
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-color)",
                margin: 0,
              }}
            >
              {board.scope === "season"
                ? board.seasonYear && board.seasonTerm
                  ? t("manage.scopeSeasonOf", { year: board.seasonYear, term: board.seasonTerm })
                  : t("manage.scopeSeason")
                : board.syllabusMeta?.year && board.syllabusMeta?.term // 수업에 연결한 보드는 목록과 같게 그 수업의 학기(#2652)
                  ? t("manage.scopeSeasonOf", { year: board.syllabusMeta.year, term: board.syllabusMeta.term })
                  : t("manage.scopeAll")}
            </p>
            <p
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginTop: "4px",
                marginBottom: 0,
              }}
            >
              {t("manage.scopeNote")}
              {board.scope === "season"
                ? t("manage.scopeSeasonNote")
                : ""}
            </p>
          </div>
          <div style={{ marginBottom: "16px" }}>
            <Textarea
              label={t("manage.desc")}
              placeholder={t("manage.descPlaceholder")}
              defaultValue={description}
              onChange={(e: any) => setDescription(e.target.value)}
            />
          </div>
          <div style={{ marginBottom: "16px" }}>
            <div
              style={{
                display: "block",
                fontSize: "14px",
                fontWeight: 500,
                marginBottom: "6px",
              }}
            >
              {t("manage.docsView")}
            </div>
            <div className={bStyle.segmentGroup}>
              <button
                type="button"
                className={`${bStyle.segmentBtn} ${
                  contentViewMode === "table" ? bStyle.segmentBtnActive : ""
                }`}
                onClick={() => setContentViewMode("table")}
              >
                {t("manage.table")}
              </button>
              <button
                type="button"
                className={`${bStyle.segmentBtn} ${
                  contentViewMode === "blog" ? bStyle.segmentBtnActive : ""
                }`}
                onClick={() => setContentViewMode("blog")}
              >
                {t("manage.blog")}
              </button>
            </div>
            <p
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginTop: "6px",
                marginBottom: 0,
              }}
            >
              {t("manage.docsViewNote")}
            </p>
          </div>
          <div style={{ marginTop: "16px" }}>
            <label
              style={{
                display: "block",
                fontSize: "14px",
                fontWeight: 500,
                marginBottom: "6px",
              }}
            >
              {t("manage.cover")}
            </label>
            <CourseCoverImageEditor
              coverImage={board.coverImage}
              coverColor={coverColor}
              onImageSelected={(file) => {
                coverFileRef.current = file;
                coverUrlRef.current = "";
                setCoverRemoved(false);
              }}
              onImageUrlSet={(url) => {
                coverUrlRef.current = url;
                coverFileRef.current = null;
                setCoverRemoved(false);
              }}
              onImageRemoved={() => {
                coverFileRef.current = null;
                coverUrlRef.current = "";
                setCoverRemoved(true);
              }}
              onColorChanged={(color) => setCoverColor(color)}
            />
          </div>

          {board.creatorName && (
            <div
              style={{
                marginTop: "16px",
                fontSize: "12px",
                color: "var(--text-color-2)",
              }}
            >
              {t("manage.creator", { name: board.creatorName })}
              {board.boardType === "user" && t("manage.userBoard")}
            </div>
          )}
        </div>

        {/* 멤버 */}
        <div style={{ marginBottom: "24px" }}>
          <h4
            style={{
              marginBottom: "4px",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            {t("manage.members")}
          </h4>
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-color-2)",
              marginBottom: "8px",
            }}
          >
            {t("manage.membersNote")}
          </p>
          {!board.isDefault && <BoardRoleGroups groups={members.groups} onRemove={(role) => removeRole(role, "members")} />}

          <input
            type="text"
            placeholder={t("manage.memberSearch")}
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            style={{
              width: "100%",
              padding: "8px 12px",
              border: "1px solid var(--border-color)",
              borderRadius: "6px",
              fontSize: "13px",
              backgroundColor: "var(--background-color-1)",
              color: "var(--accent-1)",
              boxSizing: "border-box",
            }}
          />
          <div
            style={{
              maxHeight: "240px",
              overflowY: "auto",
              border: "1px solid var(--border-color)",
              borderRadius: "6px",
              marginTop: "8px",
            }}
          >
            {renderCheckboxList(
              registrationList,
              new Set(members.users.map((u) => u.userId)),
              handleToggleMember,
              handleToggleAllMembers,
              memberSearch,
              true
            )}
          </div>
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-color-2)",
              marginTop: "4px",
            }}
          >
            {members.users.length > 0
              ? t("manage.selectedCount", { n: members.users.length })
              : t("manage.noMembers")}
          </p>
        </div>

        {/* 작성 권한 */}
        <div>
          <h4
            style={{
              marginBottom: "4px",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            {t("manage.writers")}
          </h4>
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-color-2)",
              marginBottom: "8px",
            }}
          >
            {t("manage.writersNote")}
          </p>
          {!board.isDefault && <BoardRoleGroups groups={writers.groups} onRemove={(role) => removeRole(role, "writers")} />}

          {members.users.length > 0 ? (
            <>
              <input
                type="text"
                placeholder={t("manage.memberSearch")}
                value={writerSearch}
                onChange={(e) => setWriterSearch(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  border: "1px solid var(--border-color)",
                  borderRadius: "6px",
                  fontSize: "13px",
                  backgroundColor: "var(--background-color-1)",
                  color: "var(--accent-1)",
                  boxSizing: "border-box",
                }}
              />
              <div
                style={{
                  maxHeight: "200px",
                  overflowY: "auto",
                  border: "1px solid var(--border-color)",
                  borderRadius: "6px",
                  marginTop: "8px",
                }}
              >
                {renderCheckboxList(
                  attachRegistrationIdentity(members.users),
                  new Set(writers.users.map((u) => u.userId)),
                  handleToggleWriter,
                  handleToggleAllWriters,
                  writerSearch
                )}
              </div>
              <p
                style={{
                  fontSize: "12px",
                  color: "var(--text-color-2)",
                  marginTop: "4px",
                }}
              >
                {writers.users.length > 0
                  ? t("manage.selectedCount", { n: writers.users.length })
                  : t("manage.noWriters")}
              </p>
            </>
          ) : (
            <p
              style={{
                fontSize: "13px",
                color: "var(--text-color-2)",
              }}
            >
              {t("manage.pickMembersFirst")}
            </p>
          )}
        </div>

        {/* 알림 설정 */}
        <div style={{ marginTop: "24px" }}>
          <h4
            style={{
              marginBottom: "4px",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            {t("manage.notifTitle")}
          </h4>
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-color-2)",
              marginBottom: "12px",
            }}
          >
            {t("manage.notifNote")}
          </p>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            {NOTIF_KEYS.map((key) => (
              <div
                key={key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div style={{ fontSize: "13px", fontWeight: 500 }}>
                    {t(`manage.notif.${key}.label`)}
                  </div>
                  <div
                    style={{
                      fontSize: "11px",
                      color: "var(--text-color-2)",
                      marginTop: "2px",
                    }}
                  >
                    {t(`manage.notif.${key}.desc`)}
                  </div>
                </div>
                <ToggleSwitch ariaLabel={t(`manage.notif.${key}.label`)}
                  checked={notifEvents[key]}
                  onChange={(v) =>
                    setNotifEvents((prev) => ({ ...prev, [key]: v }))
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* 채팅 설정 */}
        {schoolChatEnabled && (
          <div style={{ marginTop: "24px" }}>
            <h4 style={{ marginBottom: "4px", fontSize: "14px", fontWeight: 600 }}>{t("manage.chatTitle")}</h4>
            <p style={{ fontSize: "12px", color: "var(--text-color-2)", marginBottom: "12px" }}>
              {t("manage.chatNote")}
            </p>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div>
                <div style={{ fontSize: "13px", fontWeight: 500 }}>
                  {t("manage.chatOn")}
                </div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "var(--text-color-2)",
                    marginTop: "2px",
                  }}
                >
                  {t("manage.chatOnNote")}
                </div>
              </div>
              <ToggleSwitch ariaLabel={t("manage.chatOn")} checked={chatEnabled} onChange={(v) => setChatEnabled(v)} />
            </div>
            {chatEnabled && (
              <BoardChatIconPicker boardId={board._id} boardName={name} coverColor={coverColor}
                coverImage={coverRemoved ? undefined : board.coverImage} value={chatIcon} onChange={setChatIcon} />
            )}
          </div>
        )}
      </div>
    </Popup>
  );
};

export default BoardManagePopup;
