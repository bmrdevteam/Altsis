/**
 * 수업 「사용자」 탭. [명단 | 출석부 | 모아보기] 전환을 둔다.
 * 교사(담당·학교 관리자)는 출석부와 모아보기(합계·내려받기)를, 수강생은 「내 출석」을 본다. 그 밖의 사람은 명단만 본다.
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
import MyAttendance from "./MyAttendance";
import style from "./attendance.module.scss";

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

const actionStyle = { display: "flex", gap: "4px", alignItems: "center", whiteSpace: "nowrap" } as const;

const UsersTab = (props: Props) => {
  const { currentUser, currentRegistration } = useAuth();
  const [view, setView] = useState<TView>("roster");

  const isStudent =
    !props.isMentor &&
    !!currentUser?._id &&
    props.rows.some((row) => String(row?.student) === String(currentUser._id));
  const hasAttendance = props.isMentor || isStudent;
  const showAttendance = hasAttendance && view !== "roster";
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
        {hasAttendance && (
          <div className={style.switch} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={!showAttendance}
              className={!showAttendance ? style.active : ""}
              onClick={() => setView("roster")}
            >
              {i18n.t("courses:users.roster")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showAttendance && !showSummary}
              className={showAttendance && !showSummary ? style.active : ""}
              onClick={() => setView("attendance")}
            >
              {props.isMentor ? i18n.t("courses:users.attendance") : i18n.t("courses:users.myAttendance")}
            </button>
            {props.isMentor && (
              <button
                type="button"
                role="tab"
                aria-selected={showSummary}
                className={showSummary ? style.active : ""}
                onClick={() => setView("summary")}
              >
                {i18n.t("courses:users.summary")}
              </button>
            )}
          </div>
        )}
        {props.isMentor && !showAttendance && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginLeft: "auto", gap: "12px", alignItems: "center" }}>
            {props.hasAltBoard && (
              <div
                className={courseStyle.icon}
                onClick={() => {
                  if (!props.isAltBoardSyncing) props.onSyncBoard();
                }}
                style={{ ...actionStyle, opacity: props.isAltBoardSyncing ? 0.6 : 1 }}
                title={i18n.t("courses:users.syncTitle")}
              >
                <Svg type="refresh" width="20px" height="20px" />
                {props.isAltBoardSyncing ? i18n.t("courses:users.syncing") : i18n.t("courses:users.sync")}
              </div>
            )}
            {!props.isChecked ? (
              <div className={courseStyle.icon} onClick={onInvite} style={actionStyle}>
                <Svg type="user_check" width="24px" height="24px" />
                {i18n.t("courses:users.invite")}
              </div>
            ) : (
              <div className={courseStyle.icon} onClick={props.onRemove} style={actionStyle}>
                <Svg type="userX" width="24px" height="24px" />
                {i18n.t("courses:users.uninvite")}
              </div>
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
      {showAttendance &&
        !showSummary &&
        (props.isMentor ? (
          <AttendanceBoard
            syllabusId={props.syllabusId}
            students={props.isLoading ? [] : props.rows}
          />
        ) : (
          <MyAttendance syllabusId={props.syllabusId} />
        ))}
      {/* 출석부를 보는 동안에도 명단 표는 남겨 둔다. 고른 학생(초대 취소)이 그대로 있게 한다. */}
      <div style={{ display: showAttendance ? "none" : undefined }}>
        <MentoringTable
          type="object-array"
          data={!props.isLoading ? props.rows : []}
          onChange={props.onTableChange}
          header={props.header}
        />
      </div>
    </div>
  );
};

export default UsersTab;
