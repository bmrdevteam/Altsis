/**
 * @file User Page Tab Item - Basic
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

import i18n from "i18n";
import style from "style/pages/admin/schools.module.scss";

// components
import { useEffect, useState } from "react";
import Table from "components/tableV2/Table";
import useAPIv2 from "hooks/useAPIv2";
import { TRegistration } from "types/registrations";

type Props = {
  userData: any;
  schoolData: any;
};

function Registrations(props: Props) {
  const { RegistrationAPI } = useAPIv2();
  const [registrationList, setRegistrationList] = useState<TRegistration[]>([]);

  useEffect(() => {
    RegistrationAPI.RRegistrations({
      query: {
        user: props.userData._id,
        school: props.schoolData._id,
      },
    }).then(({ registrations }) => {
      setRegistrationList(registrations);
    });

    return () => {};
  }, []);

  return (
    <div>
      <div className={style.popup}>
        <div style={{ marginTop: "24px" }}>
          <Table
            data={
              registrationList.map((registration: any) => {
                return {
                  ...registration,
                  teacherTxt: registration.teacherId
                    ? `${registration.teacherName}\n(${registration.teacherId})`
                    : "",
                  subTeacherTxt: registration.subTeacherId
                    ? `${registration.subTeacherName}\n(${registration.subTeacherId})`
                    : "",
                };
              }) || []
            }
            defaultPageBy={50}
            control
            type="object-array"
            header={[
              {
                text: "No",
                type: "text",
                key: "tableRowIndex",
                width: "48px",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:seasons.year"),
                key: "year",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:seasons.term"),
                key: "term",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:ai.role"),
                key: "role",
                type: "status",
                status: {
                  teacher: { text: i18n.t("admin:ai.teacher"), color: "blue" },
                  student: { text: i18n.t("admin:goals.student"), color: "orange" },
                  parent: { text: i18n.t("admin:c.parent"), color: "green" },
                },
                textAlign: "center",
              },

              {
                text: i18n.t("admin:seasons.reg.grade"),
                key: "grade",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:seasons.reg.group"),
                key: "group",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:seasons.reg.teacher"),
                key: "teacherTxt",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre-wrap",
              },
              {
                text: i18n.t("admin:seasons.reg.subTeacher"),
                key: "subTeacherTxt",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre-wrap",
              },
              {
                text: i18n.t("admin:ai.status"),
                key: "isActivated",
                width: "120px",
                textAlign: "center",
                type: "status",
                status: {
                  false: { text: i18n.t("admin:schools.feature.off"), color: "red" },
                  true: { text: i18n.t("admin:schools.feature.on"), color: "green" },
                },
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}

export default Registrations;
