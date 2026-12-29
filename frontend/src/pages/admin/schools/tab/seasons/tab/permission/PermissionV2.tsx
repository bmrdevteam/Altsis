/**
 * @file School Page Tab Item - Permission
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import { useEffect, useState } from "react";

// components
import Table from "components/tableV2/Table";

import Edit from "./tab/Edit";
import { TPermission } from "types/seasons";
import useAPIv2 from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

type Props = {
  _id: string;
};

const defaultPermission: TPermission = {
  teacher: false,
  student: false,
  exceptions: [],
};

const Index = (props: Props) => {
  const { SeasonAPI } = useAPIv2();
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [editPopupActive, setEditPopupActive] = useState<boolean>(false);

  const [permissionSyllabus, setPermissionSyllabus] =
    useState<TPermission>(defaultPermission);
  const [permissionEnrollmentParsed, setPermissionEnrollmentParsed] =
    useState<TPermission>(defaultPermission);
  const [permissionEvaluationParsed, setPermissionEvaluationParsed] =
    useState<TPermission>(defaultPermission);
  const [type, setType] = useState<"syllabus" | "enrollment" | "evaluation">(
    "syllabus"
  );

  // Alter 확인 카드로 학기 설정을 바꾸면(refresh "season") 열린 팝업의 표를 다시 읽는다(#1026).
  useEffect(() => onAlterRefresh("season", () => setIsLoading(true)), []);

  useEffect(() => {
    if (isLoading) {
      SeasonAPI.RSeason({ params: { _id: props._id } })
        .then(({ season }) => {
          setPermissionSyllabus(season?.permissionSyllabusV2);
          setPermissionEnrollmentParsed(season?.permissionEnrollmentV2);
          setPermissionEvaluationParsed(season?.permissionEvaluationV2);
        })
        .then(() => {
          setIsLoading(false);
        });
    }
  }, [isLoading]);

  // 권한 칸(N/Y)을 누르면 바꾸기 전에 한 번 묻는다(#2565): 표시처럼 보여 눌러도 되는지 알기 어려웠다.
  const togglePermission = (e: any, who: "teacher" | "student", on: boolean) => {
    const type = e.type as "syllabus" | "enrollment" | "evaluation";
    if (!window.confirm(i18n.t(`admin:seasons.perm.confirm.${who}.${type}.${on ? "on" : "off"}` as const))) return;
    SeasonAPI.USeasonPermission({ params: { _id: props._id, type: e.type }, data: { [who]: on } })
      .then(() => setIsLoading(true))
      .catch((err) => alert(messageFromResponse(err)));
  };

  return (
    <div style={{ marginTop: "24px" }}>
      <Table
        type="object-array"
        data={[
          { type: "syllabus", ...permissionSyllabus },
          { type: "enrollment", ...permissionEnrollmentParsed },
          { type: "evaluation", ...permissionEvaluationParsed },
        ]}
        header={[
          {
            text: i18n.t("admin:seasons.perm.col"),
            key: "type",
            width: "120px",
            textAlign: "center",
            type: "status",
            status: {
              syllabus: { text: i18n.t("admin:seasons.perm.type.syllabus") },
              enrollment: { text: i18n.t("admin:seasons.perm.type.enrollment") },
              evaluation: { text: i18n.t("admin:seasons.perm.type.evaluation") },
            },
          },

          ...(["teacher", "student"] as const).map((who) => ({
            text: who === "teacher" ? i18n.t("admin:ai.teacher") : i18n.t("admin:goals.student"),
            key: who,
            width: "52px",
            textAlign: "center" as const,
            type: "status" as const,
            status: {
              false: { text: "N", color: "red", onClick: (e: any) => togglePermission(e, who, true) },
              true: { text: "Y", color: "green", onClick: (e: any) => togglePermission(e, who, false) },
            },
          })),
          {
            text: i18n.t("admin:seasons.perm.set"),
            key: "detail",
            type: "button",
            onClick: (e: any) => {
              setType(e.type);
              setEditPopupActive(true);
            },
            width: "52px",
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
      {editPopupActive && (
        <Edit
          setPopupActive={setEditPopupActive}
          _id={props._id}
          type={type}
          setIsLoading={setIsLoading}
        />
      )}
    </div>
  );
};

export default Index;
