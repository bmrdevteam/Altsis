/** 수강 화면의 「사용자」 탭: [명단 | 내 출석]. 수강생은 담당 화면이 아니라 이 화면을 본다(ownEnrollmentPath). */
import { useState } from "react";
import i18n from "i18n";
import Table, { TTableHeader } from "components/tableV2/Table";
import courseStyle from "style/pages/courses/course.module.scss";
import ViewSwitch from "../ViewSwitch";
import MyAttendance from "./MyAttendance";

type Props = { syllabusId: string; rows: any[] };

const column = (text: string, key: string): TTableHeader => ({ text, key, type: "text", textAlign: "center" });

const UsersTab = ({ syllabusId, rows }: Props) => {
  const [view, setView] = useState<"roster" | "attendance">("roster");

  return (
    <div style={{ marginTop: "16px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", marginBottom: "12px", gap: "12px" }}>
        <div className={courseStyle.title} style={{ marginBottom: "0", flex: "auto", whiteSpace: "nowrap" }}>
          {i18n.t("courses:tab.users")}
        </div>
        <ViewSwitch
          views={[
            { key: "roster", label: i18n.t("courses:users.roster") },
            { key: "attendance", label: i18n.t("courses:users.myAttendance") },
          ]}
          value={view}
          onChange={setView}
        />
      </div>
      {view === "attendance" ? (
        <MyAttendance syllabusId={syllabusId} />
      ) : (
        <Table
          type="object-array"
          data={rows}
          header={[
            { ...column("No", "tableRowIndex"), width: "48px" },
            column(i18n.t("courses:c.grade"), "studentGrade"),
            column("ID", "studentId"),
            column(i18n.t("courses:c.name"), "studentName"),
          ]}
        />
      )}
    </div>
  );
};

export default UsersTab;
