import i18n from "i18n";
import { BOARD_TAB, courseBoardTabName } from "utils/boardTabs";
import { useEffect, useMemo, useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";

import Table from "components/tableV2/Table";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Textarea from "components/textarea/Textarea";
import Svg from "assets/svg/Svg";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import adminStyle from "style/pages/admin/schools.module.scss";

import {
  TBoard,
  TBoardContentViewMode,
  TBoardType,
} from "types/board";
import { TSchool } from "types/schools";
import {
  isSchoolOnlyBoard,
  isSeasonLinkedBoard,
} from "utils/boardLabels";
import SchoolFeatureToggle from "./FeatureSettings";
import bStyle from "pages/boards/boards.module.scss";

type TManageBoardTypeFilter = "" | TBoardType;
type TManageViewModeFilter = "" | TBoardContentViewMode;
type TManageScopeFilter = "" | "school" | "season";
type TManageLinkFilter = "" | "syllabus" | "general";

const CHIP_TONE_CLASS: Record<string, string> = {
  All: bStyle.filterChipToneAll,
  Optional: bStyle.filterChipToneOptional,
  Submitted: bStyle.filterChipToneSubmitted,
  Scheduled: bStyle.filterChipToneScheduled,
  Direct: bStyle.filterChipToneDirect,
  Pending: bStyle.filterChipTonePending,
};

type Props = {
  schoolData: TSchool;
  setSchoolData?: (data: TSchool) => void;
};

const BoardManagement = ({ schoolData, setSchoolData }: Props) => {
  const navigate = useAppNavigate();
  const { BoardAPI, SchoolAPI } = useAPIv2();

  const [boards, setBoards] = useState<TBoard[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [boardSearch, setBoardSearch] = useState("");
  const [boardTypeFilter, setBoardTypeFilter] =
    useState<TManageBoardTypeFilter>("");
  const [viewModeFilter, setViewModeFilter] =
    useState<TManageViewModeFilter>("");
  const [scopeFilter, setScopeFilter] = useState<TManageScopeFilter>("");
  const [linkFilter, setLinkFilter] = useState<TManageLinkFilter>("");
  const [showCreatePopup, setShowCreatePopup] = useState(false);
  const [showManagePopup, setShowManagePopup] = useState(false);
  const [selectedBoard, setSelectedBoard] = useState<TBoard | null>(null);

  const boardEnabled = schoolData.boardEnabled !== false;

  const filterCounts = useMemo(() => {
    let school = 0;
    let season = 0;
    let official = 0;
    let user = 0;
    let table = 0;
    let blog = 0;
    let syllabus = 0;
    let general = 0;
    for (const b of boards) {
      if (isSchoolOnlyBoard(b)) school += 1;
      if (isSeasonLinkedBoard(b)) season += 1;
      if (b.boardType === "official") official += 1;
      if (b.boardType === "user") user += 1;
      if (b.contentViewMode === "blog") blog += 1;
      else table += 1;
      if (b.syllabus || b.syllabusMeta) syllabus += 1;
      else general += 1;
    }
    return { school, season, official, user, table, blog, syllabus, general };
  }, [boards]);

  const filteredBoards = useMemo(() => {
    let result = boards;
    const kw = boardSearch.trim().toLowerCase();
    if (kw) {
      result = result.filter(
        (b) =>
          (b.name || "").toLowerCase().includes(kw) ||
          (b.description || "").toLowerCase().includes(kw) ||
          (b.creatorName || "").toLowerCase().includes(kw)
      );
    }
    if (boardTypeFilter) {
      result = result.filter((b) => b.boardType === boardTypeFilter);
    }
    if (viewModeFilter) {
      result = result.filter((b) => b.contentViewMode === viewModeFilter);
    }
    if (scopeFilter === "school") {
      result = result.filter((b) => isSchoolOnlyBoard(b));
    } else if (scopeFilter === "season") {
      result = result.filter((b) => isSeasonLinkedBoard(b));
    }
    if (linkFilter === "syllabus") {
      result = result.filter((b) => !!(b.syllabus || b.syllabusMeta));
    } else if (linkFilter === "general") {
      result = result.filter((b) => !(b.syllabus || b.syllabusMeta));
    }
    return result;
  }, [
    boards,
    boardSearch,
    boardTypeFilter,
    viewModeFilter,
    scopeFilter,
    linkFilter,
  ]);

  const hasActiveFilters =
    !!boardSearch.trim() ||
    !!boardTypeFilter ||
    !!viewModeFilter ||
    !!scopeFilter ||
    !!linkFilter;

  const isAllFilterActive =
    !boardTypeFilter && !viewModeFilter && !scopeFilter && !linkFilter;

  const clearFilters = () => {
    setBoardSearch("");
    setBoardTypeFilter("");
    setViewModeFilter("");
    setScopeFilter("");
    setLinkFilter("");
  };

  useEffect(() => {
    if (isLoading && schoolData?._id && boardEnabled) {
      BoardAPI.RBoards({ query: { school: schoolData._id, mode: "manage" } })
        .then(({ boards }) => {
          setBoards(boards);
          setIsLoading(false);
        })
        .catch((err) => {
          ALERT_ERROR(err);
          setIsLoading(false);
        });
    }
  }, [isLoading, schoolData, boardEnabled]);

  const resolveBoard = (tableBoard: TBoard) =>
    boards.find((b) => b._id === tableBoard._id) || tableBoard;

  const handleOpenBoard = (tableBoard: TBoard) => {
    const board = resolveBoard(tableBoard);
    const coursePath = board.syllabusMeta?.coursePath;
    if (coursePath) {
      navigate(`${coursePath}#${courseBoardTabName(BOARD_TAB.activities)}`);
      return;
    }
    navigate(`/boards/${board._id}`);
  };

  const handleManageClick = (tableBoard: TBoard) => {
    const board = resolveBoard(tableBoard);
    setSelectedBoard(board);
    setShowManagePopup(true);
  };

  const handleBoardCreationPermissionToggle = async (
    key: "teacher" | "student",
    value: boolean
  ) => {
    const current = schoolData.boardCreationPermission || {
      teacher: false,
      student: false,
    };
    const updated = { ...current, [key]: value };

    try {
      await SchoolAPI.USchoolBoardCreationPermission({
        params: { _id: schoolData._id },
        data: { boardCreationPermission: updated },
      });
      setSchoolData?.({
        ...schoolData,
        boardCreationPermission: updated,
      });
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleFormDeadlineToggle = async (value: boolean) => {
    try {
      const saved = await SchoolAPI.USchoolNotificationEvents({
        params: { _id: schoolData._id },
        data: { boardNotificationEvents: { formDeadlineCalendar: value } },
      });
      setSchoolData?.({ ...schoolData, ...saved });
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <SchoolFeatureToggle
      featureKey="boardEnabled"
      label={i18n.t("admin:bm.enable")}
      description={i18n.t("admin:bm.enableDesc")}
      schoolData={schoolData}
      setSchoolData={setSchoolData}
    >
      {/* 보드 생성 권한 설정 */}
      <div
        className={adminStyle.settingCard}
        style={{
          marginBottom: "24px",
          padding: "16px",
          border: "1px solid var(--border-color)",
          borderRadius: "8px",
          backgroundColor: "var(--background-color-2)",
        }}
      >
        <div
          style={{
            fontSize: "14px",
            fontWeight: 600,
            marginBottom: "12px",
            color: "var(--text-color)",
          }}
        >
          {i18n.t("admin:bm.createPerm")}
        </div>
        <p
          style={{
            fontSize: "12px",
            color: "var(--text-color-2)",
            marginBottom: "12px",
          }}
        >
          {i18n.t("admin:bm.createPermDesc")}
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {(
            [
              { key: "teacher" as const, label: i18n.t("admin:goals.teacher"), description: i18n.t("admin:bm.teacherCan") },
              { key: "student" as const, label: i18n.t("admin:goals.student"), description: i18n.t("admin:bm.studentCan") },
            ]
          ).map((item) => (
            <div
              key={item.key}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div>
                <div style={{ fontSize: "13px", fontWeight: 500 }}>
                  {item.label}
                </div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "var(--text-color-2)",
                    marginTop: "2px",
                  }}
                >
                  {item.description}
                </div>
              </div>
              <ToggleSwitch
                checked={
                  schoolData.boardCreationPermission?.[item.key] ?? false
                }
                onChange={(v) =>
                  handleBoardCreationPermissionToggle(item.key, v)
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* 양식 마감 일정 등록. 보드 알림은 「알림」 탭에서 정한다. */}
      <div
        className={adminStyle.settingCard}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "24px",
          padding: "16px",
          border: "1px solid var(--border-color)",
          borderRadius: "8px",
          backgroundColor: "var(--background-color-2)",
          fontSize: "14px",
          fontWeight: 600,
          color: "var(--text-color)",
        }}
      >
        {i18n.t("admin:bm.deadline")}
        <ToggleSwitch
          ariaLabel={i18n.t("admin:bm.deadline")}
          checked={
            schoolData.boardNotificationEvents?.formDeadlineCalendar === true
          }
          onChange={handleFormDeadlineToggle}
        />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          marginBottom: "12px",
        }}
      >
        <div style={{ fontSize: 13, color: "var(--text-color-2)" }}>
          {i18n.t("admin:bm.total", { n: boards.length })}
          {hasActiveFilters ? i18n.t(filteredBoards.length === 1 ? "admin:bm.filteredPartOne" : "admin:bm.filteredPartMany", { n: filteredBoards.length }) : ""}
        </div>
        <Button type="ghost" onClick={() => setShowCreatePopup(true)}>
          <>
            <Svg type="plus" width="16px" height="16px" />
            {i18n.t("admin:bm.add")}
          </>
        </Button>
      </div>

      <div
        className={bStyle.filterChipRow}
        role="group"
        aria-label={i18n.t("admin:bm.filter")}
        style={{ marginBottom: 12 }}
      >
        <button
          type="button"
          className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.All} ${
            isAllFilterActive ? bStyle.filterChipActive : ""
          }`}
          aria-pressed={isAllFilterActive}
          onClick={() => {
            setBoardTypeFilter("");
            setViewModeFilter("");
            setScopeFilter("");
            setLinkFilter("");
          }}
        >
          {i18n.t("admin:bm.all")}
        </button>
        {filterCounts.official > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Submitted} ${
              boardTypeFilter === "official" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={boardTypeFilter === "official"}
            onClick={() =>
              setBoardTypeFilter(
                boardTypeFilter === "official" ? "" : "official"
              )
            }
          >
            {i18n.t("admin:bm.chip.official", { n: filterCounts.official })}
          </button>
        )}
        {filterCounts.user > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Direct} ${
              boardTypeFilter === "user" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={boardTypeFilter === "user"}
            onClick={() =>
              setBoardTypeFilter(boardTypeFilter === "user" ? "" : "user")
            }
          >
            {i18n.t("admin:bm.chip.user", { n: filterCounts.user })}
          </button>
        )}
        {filterCounts.table > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Optional} ${
              viewModeFilter === "table" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={viewModeFilter === "table"}
            onClick={() =>
              setViewModeFilter(viewModeFilter === "table" ? "" : "table")
            }
          >
            {i18n.t("admin:bm.chip.table", { n: filterCounts.table })}
          </button>
        )}
        {filterCounts.blog > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Optional} ${
              viewModeFilter === "blog" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={viewModeFilter === "blog"}
            onClick={() =>
              setViewModeFilter(viewModeFilter === "blog" ? "" : "blog")
            }
          >
            {i18n.t("admin:bm.chip.blog", { n: filterCounts.blog })}
          </button>
        )}
        {filterCounts.school > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Optional} ${
              scopeFilter === "school" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={scopeFilter === "school"}
            onClick={() =>
              setScopeFilter(scopeFilter === "school" ? "" : "school")
            }
          >
            {i18n.t("admin:bm.chip.school", { n: filterCounts.school })}
          </button>
        )}
        {filterCounts.season > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Scheduled} ${
              scopeFilter === "season" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={scopeFilter === "season"}
            onClick={() =>
              setScopeFilter(scopeFilter === "season" ? "" : "season")
            }
          >
            {i18n.t("admin:bm.chip.season", { n: filterCounts.season })}
          </button>
        )}
        {filterCounts.syllabus > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Pending} ${
              linkFilter === "syllabus" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={linkFilter === "syllabus"}
            onClick={() =>
              setLinkFilter(linkFilter === "syllabus" ? "" : "syllabus")
            }
          >
            {i18n.t("admin:bm.chip.syllabus", { n: filterCounts.syllabus })}
          </button>
        )}
        {filterCounts.general > 0 && filterCounts.syllabus > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Optional} ${
              linkFilter === "general" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={linkFilter === "general"}
            onClick={() =>
              setLinkFilter(linkFilter === "general" ? "" : "general")
            }
          >
            {i18n.t("admin:bm.chip.general", { n: filterCounts.general })}
          </button>
        )}
        {hasActiveFilters && (
          <button
            type="button"
            className={bStyle.filterChipReset}
            onClick={clearFilters}
          >
            {i18n.t("admin:users.edit.reset")}
          </button>
        )}
      </div>

      <Table
        type="object-array"
        control
        searchValue={boardSearch}
        onSearchChange={setBoardSearch}
        searchPlaceholder={i18n.t("admin:bm.search")}
        data={filteredBoards.map((board) => ({
          ...board,
          postCountDisplay: board.postCount || 0,
          boardTypeDisplay: board.boardType === "user" ? i18n.t("admin:bm.typeUser") : i18n.t("admin:bm.typeOfficial"),
          contentViewModeDisplay:
            board.contentViewMode === "blog" ? i18n.t("admin:bm.blog") : i18n.t("admin:bm.table"),
          creatorDisplay: board.creatorName || "-",
          membersDisplay: board.isDefault
            ? i18n.t("admin:bm.all")
            : board.members?.users?.length
              ? i18n.t("admin:c.people", { n: board.members.users.length })
              : "-",
          writersDisplay: board.writers?.users?.length
            ? i18n.t("admin:c.people", { n: board.writers.users.length })
            : "-",
        }))}
        defaultPageBy={50}
        header={[
          {
            text: i18n.t("admin:c.name"),
            key: "name",
            type: "text",
          },
          {
            text: i18n.t("admin:bm.type"),
            key: "boardTypeDisplay",
            type: "text",
            width: "80px",
            textAlign: "center",
          },
          {
            text: i18n.t("admin:bm.viewMode"),
            key: "contentViewModeDisplay",
            type: "text",
            width: "80px",
            textAlign: "center",
          },
          {
            text: i18n.t("admin:bm.creator"),
            key: "creatorDisplay",
            type: "text",
            width: "100px",
          },
          {
            text: i18n.t("admin:bm.posts"),
            key: "postCountDisplay",
            type: "text",
            width: "60px",
            textAlign: "center",
          },
          {
            text: i18n.t("admin:c.member"),
            key: "membersDisplay",
            type: "text",
            width: "120px",
          },
          {
            text: i18n.t("admin:bm.writers"),
            key: "writersDisplay",
            type: "text",
            width: "100px",
          },
          {
            text: i18n.t("admin:bm.open"),
            key: "_id",
            type: "button",
            onClick: (row: TBoard) => handleOpenBoard(row),
            width: "70px",
            textAlign: "center",
            btnStyle: {
              border: true,
              color: "var(--accent-1)",
              padding: "4px",
              round: true,
            },
          },
          {
            text: i18n.t("admin:bm.manage"),
            key: "_id",
            type: "button",
            onClick: (row: TBoard) => handleManageClick(row),
            width: "70px",
            textAlign: "center",
            btnStyle: {
              border: true,
              color: "var(--accent-1)",
              padding: "4px",
              round: true,
            },
          },
        ]}
      />

      {showCreatePopup && (
        <CreateBoardPopup
          schoolId={schoolData._id}
          setState={setShowCreatePopup}
          onSuccess={() => setIsLoading(true)}
        />
      )}

      {showManagePopup && selectedBoard && (
        <ManageBoardPopup
          board={selectedBoard}
          setState={setShowManagePopup}
          onSuccess={() => setIsLoading(true)}
        />
      )}
    </SchoolFeatureToggle>
  );
};

type CreateBoardPopupProps = {
  schoolId: string;
  setState: (state: boolean) => void;
  onSuccess?: () => void;
};

const CreateBoardPopup = ({
  schoolId,
  setState,
  onSuccess,
}: CreateBoardPopupProps) => {
  const { BoardAPI } = useAPIv2();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [contentViewMode, setContentViewMode] =
    useState<TBoardContentViewMode>("table");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert(i18n.t("admin:bm.nameRequired"));
      return;
    }

    setIsSubmitting(true);

    try {
      await BoardAPI.CBoard({
        data: {
          school: schoolId,
          name: name.trim(),
          description: description.trim(),
          contentViewMode,
        },
      });
      alert(i18n.t("admin:bm.created"));
      setState(false);
      onSuccess?.();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Popup
      setState={setState}
      title={i18n.t("admin:bm.createTitle")}
      closeBtn
      style={{ maxWidth: "500px", width: "100%" }}
      footer={
        <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
          <Button type="ghost" onClick={() => setState(false)}>
            {i18n.t("admin:c.cancel")}
          </Button>
          <Button type="ghost" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? i18n.t("admin:bm.creating") : i18n.t("admin:c.create")}
          </Button>
        </div>
      }
    >
      <div>
        <div style={{ marginBottom: "16px" }}>
          <Input
            label={i18n.t("admin:bm.name")}
            placeholder={i18n.t("admin:bm.namePh")}
            onChange={(e: any) => setName(e.target.value)}
            required
          />
        </div>
        <div style={{ marginBottom: "16px" }}>
          <Textarea
            label={i18n.t("admin:bm.desc")}
            placeholder={i18n.t("admin:bm.descPh")}
            onChange={(e: any) => setDescription(e.target.value)}
          />
        </div>
        <div>
          <div
            style={{
              display: "block",
              fontSize: "14px",
              fontWeight: 500,
              marginBottom: "6px",
            }}
          >
            {i18n.t("admin:bm.docsView")}
          </div>
          <div className={bStyle.segmentGroup}>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                contentViewMode === "table" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setContentViewMode("table")}
            >
              {i18n.t("admin:bm.table")}
            </button>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                contentViewMode === "blog" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setContentViewMode("blog")}
            >
              {i18n.t("admin:bm.blog")}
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
            {i18n.t("admin:bm.defaultTable")}
          </p>
        </div>
      </div>
    </Popup>
  );
};

type ManageBoardPopupProps = {
  board: TBoard;
  setState: (state: boolean) => void;
  onSuccess?: () => void;
};

const ManageBoardPopup = ({
  board,
  setState,
  onSuccess,
}: ManageBoardPopupProps) => {
  const { BoardAPI } = useAPIv2();

  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description || "");
  const [contentViewMode, setContentViewMode] = useState<TBoardContentViewMode>(
    board.contentViewMode === "blog" ? "blog" : "table"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert(i18n.t("admin:bm.nameRequired"));
      return;
    }

    setIsSubmitting(true);

    try {
      await BoardAPI.UBoard({
        params: { _id: board._id },
        data: {
          name: name.trim(),
          description: description.trim(),
          contentViewMode,
        },
      });

      alert(i18n.t("admin:email.saved"));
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
      alert(i18n.t("admin:bm.noDeleteDefault"));
      return;
    }

    if (!window.confirm(i18n.t("admin:bm.deleteConfirm"))) {
      return;
    }

    setIsDeleting(true);

    try {
      await BoardAPI.DBoard({ params: { _id: board._id } });
      alert(i18n.t("admin:bm.deleted"));
      setState(false);
      onSuccess?.();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Popup
      setState={setState}
      title={i18n.t("admin:bm.manageTitle")}
      closeBtn
      style={{ maxWidth: "500px", width: "100%" }}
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
                {isDeleting ? i18n.t("admin:bm.deleting") : i18n.t("admin:c.delete")}
              </Button>
            )}
          </div>
          <div style={{ display: "flex", gap: "12px" }}>
            <Button type="ghost" onClick={() => setState(false)}>
              {i18n.t("admin:c.cancel")}
            </Button>
            <Button type="ghost" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? i18n.t("admin:bm.saving") : i18n.t("admin:site.save")}
            </Button>
          </div>
        </div>
      }
    >
      <div>
        <div style={{ marginBottom: "16px" }}>
          <Input
            label={i18n.t("admin:bm.name")}
            placeholder={i18n.t("admin:bm.namePh")}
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
              {i18n.t("admin:bm.noRenameDefault")}
            </p>
          )}
        </div>
        <div style={{ marginBottom: "16px" }}>
          <Textarea
            label={i18n.t("admin:bm.desc")}
            placeholder={i18n.t("admin:bm.descPh")}
            defaultValue={description}
            onChange={(e: any) => setDescription(e.target.value)}
          />
        </div>
        <div>
          <div
            style={{
              display: "block",
              fontSize: "14px",
              fontWeight: 500,
              marginBottom: "6px",
            }}
          >
            {i18n.t("admin:bm.docsView")}
          </div>
          <div className={bStyle.segmentGroup}>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                contentViewMode === "table" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setContentViewMode("table")}
            >
              {i18n.t("admin:bm.table")}
            </button>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                contentViewMode === "blog" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setContentViewMode("blog")}
            >
              {i18n.t("admin:bm.blog")}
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
            {i18n.t("admin:bm.docsViewDesc")}
          </p>
        </div>
      </div>
    </Popup>
  );
};

export default BoardManagement;
