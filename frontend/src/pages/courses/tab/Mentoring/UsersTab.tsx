/**
 * 담당 화면의 「사용자」 탭. [명단 | 출석부 | 모아보기] 전환을 둔다.
 * 교사(담당·학교 관리자)는 출석부와 모아보기(합계·내려받기)를, 그 밖의 사람은 명단만 본다. 수강생의 「내 출석」은 Enrolled/UsersTab에 있다.
 * 명단 표와 초대·초대 취소·수강생 동기화는 예전과 같다.
 */
import i18n from "i18n";
import { useState } from "react";
import { useAuth } from "contexts/authContext";
import MentoringTable, { TTableHeader } from "pages/courses/table/MentoringTable";
import Svg from "assets/svg/Svg";
import courseStyle from "style/pages/courses/course.module.scss";
import AttendanceBoard from "./AttendanceBoard";
import AttendanceSummary from "./AttendanceSummary";
import EmptyStudents from "./EmptyStudents";
import ViewSwitch from "../ViewSwitch";

type Props = {
  syllabusId: string;
  classTitle: string;
  isMentor: boolean;
  rows: any[];
  isLoading: boolean;
  header: TTableHeader[];
  onTableChange: (rows: any) => void;
  hasAltBoard: boolean;
  isAltBoardSyncing: boolean;
  onSyncBoard: () => void;
  isChecked: boolean;
  isConfirmed: boolean;
  onInvite: () => void;
  onRemove: (e: any) => void;
};

type TView = "roster" | "attendance" | "summary";

const actionStyle = {
  display: "flex",
  gap: "4px",
  alignItems: "center",
  padding: 0,
  border: "none",
  background: "none",
  font: "inherit",
  whiteSpace: "nowrap",
} as const;

const UsersTab = (props: Props) => {
  const { currentRegistration } = useAuth();
  const [view, setView] = useState<TView>("roster");

  const showAttendance = props.isMentor && view !== "roster";
  const showSummary = props.isMentor && view === "summary";

  const onInvite = () => {
    if (!props.isConfirmed) {
      alert(i18n.t("courses:users.notConfirmed"));
    } else if (!currentRegistration?.permissionEnrollmentV2) {
      alert(i18n.t("courses:users.noPermission"));
    } else {
      props.onInvite();
    }
  };

  return (
    <div style={{ marginTop: "16px" }} className={"enrollments"}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", marginBottom: "12px", gap: "12px" }}>
        <div className={courseStyle.title} style={{ marginBottom: "0", flex: "auto", whiteSpace: "nowrap" }}>
          {i18n.t("courses:tab.users")}
        </div>
        {props.isMentor && (
          <ViewSwitch
            views={[
              { key: "roster", label: i18n.t("courses:users.roster") },
              { key: "attendance", label: i18n.t("courses:users.attendance") },
              { key: "summary", label: i18n.t("courses:users.summary") },
            ]}
            value={view}
            onChange={setView}
          />
        )}
        {props.isMentor && !showAttendance && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginLeft: "auto", gap: "12px", alignItems: "center" }}>
            {props.hasAltBoard && (
              <button
                type="button"
                className={courseStyle.icon}
                aria-disabled={props.isAltBoardSyncing}
                onClick={() => {
                  if (!props.isAltBoardSyncing) props.onSyncBoard();
                }}
                style={{ ...actionStyle, opacity: props.isAltBoardSyncing ? 0.6 : 1 }}
                title={i18n.t("courses:users.syncTitle")}
              >
                <Svg type="refresh" width="20px" height="20px" />
                {props.isAltBoardSyncing ? i18n.t("courses:users.syncing") : i18n.t("courses:users.sync")}
              </button>
            )}
            {!props.isChecked ? (
              <button type="button" className={courseStyle.icon} onClick={onInvite} style={actionStyle}>
                <Svg type="user_check" width="24px" height="24px" />
                {i18n.t("courses:users.invite")}
              </button>
            ) : (
              <button type="button" className={courseStyle.icon} onClick={props.onRemove} style={actionStyle}>
                <Svg type="userX" width="24px" height="24px" />
                {i18n.t("courses:users.uninvite")}
              </button>
            )}
          </div>
        )}
      </div>

      {showSummary && (
        <AttendanceSummary
          syllabusId={props.syllabusId}
          classTitle={props.classTitle}
          students={props.isLoading ? [] : props.rows}
        />
      )}
      {showAttendance && !showSummary && (
        <AttendanceBoard
          syllabusId={props.syllabusId}
          students={props.isLoading ? [] : props.rows}
        />
      )}
      {/* 출석부를 보는 동안에도 명단 표는 남겨 둔다. 고른 학생(초대 취소)이 그대로 있게 한다. */}
      <div style={{ display: showAttendance ? "none" : undefined }}>
        <MentoringTable
          type="object-array"
          data={!props.isLoading ? props.rows : []}
          onChange={props.onTableChange}
          header={props.header}
        />
        {!props.isLoading && props.rows.length === 0 && <EmptyStudents />}
      </div>
    </div>
  );
};

export default UsersTab;
