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

import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import React, { useState, useRef, useEffect } from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Table from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import Select from "components/select/Select";

import Autofill from "components/input/Autofill";
import { TPermission, TPermissionException } from "types/seasons";
import useAPIv2 from "hooks/useAPIv2";

type Props = {
  setPopupActive: any;
  _id: string;
  type: "syllabus" | "enrollment" | "evaluation";
  setIsLoading: any;
};

function Basic(props: Props) {
  const { SeasonAPI } = useAPIv2();

  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [registrationList, setRegistrationList] = useState<any[]>([]);

  const [teacher, setTeacher] = useState<boolean>(false);
  const [student, setStudent] = useState<boolean>(false);
  const [exceptions, setExceptions] = useState<TPermissionException[]>([]);

  const exceptionRef = useRef<TPermissionException>({
    registration: "",
    role: "",
    user: "",
    userId: "",
    userName: "",
    isAllowed: true,
  });

  const updatePermission = (permission: TPermission) => {
    setTeacher(permission.teacher);
    setStudent(permission.student);
    setExceptions(permission.exceptions);
  };

  useEffect(() => {
    if (isLoading) {
      SeasonAPI.RSeason({ params: { _id: props._id } })
        .then(({ season }) => {
          setRegistrationList(season.registrations ?? []);

          if (props.type === "syllabus") {
            updatePermission(season?.permissionSyllabusV2);
          } else if (props.type === "enrollment") {
            updatePermission(season?.permissionEnrollmentV2);
          } else if (props.type === "evaluation") {
            updatePermission(season?.permissionEvaluationV2);
          } else props.setPopupActive(false);
        })
        .then(() => {
          exceptionRef.current = {
            registration: "",
            role: "",
            user: "",
            userId: "",
            userName: "",
            isAllowed: true,
          };
          setIsLoading(false);
        });
    }
  }, [isLoading]);

  return (
    <Popup
      style={{ maxWidth: "600px", width: "100%" }}
      title={i18n.t(`admin:seasons.perm.editTitle.${props.type === "syllabus" || props.type === "enrollment" ? props.type : "evaluation"}` as const)}
      setState={(e: boolean) => {
        props.setIsLoading(true);
        props.setPopupActive(e);
      }}
      closeBtn
      contentScroll
    >
      {!isLoading ? (
        <div className={style.popup}>
          <div className={style.title}>{i18n.t("admin:seasons.perm.byRole")}</div>
          <div className={style.row}>
            <span>{i18n.t("admin:ai.teacher")}</span>
            <ToggleSwitch ariaLabel={i18n.t("admin:ai.teacher")}
              key={"toggleTeacher"}
              defaultChecked={teacher}
              onChange={(b) => {
                SeasonAPI.USeasonPermission({
                  params: { _id: props._id, type: props.type },
                  data: { teacher: b },
                })
                  .then((res: any) => {
                    setTeacher(b);
                    alert(SUCCESS_MESSAGE);
                  })
                  .catch((err) => {
                    setIsLoading(true);
                    alert(messageFromResponse(err));
                  });
              }}
            />
            <span>{i18n.t("admin:goals.student")}</span>
            <ToggleSwitch ariaLabel={i18n.t("admin:goals.student")}
              key={"toggleStudent"}
              defaultChecked={student}
              onChange={(b) => {
                SeasonAPI.USeasonPermission({
                  params: { _id: props._id, type: props.type },
                  data: { student: b },
                })
                  .then((res: any) => {
                    setStudent(b);
                    alert(SUCCESS_MESSAGE);
                  })
                  .catch((err) => {
                    setIsLoading(true);
                    alert(messageFromResponse(err));
                  });
              }}
            />
          </div>

          <div className={style.title} style={{ marginTop: "24px" }}>
            {i18n.t("admin:ai.addException")}
          </div>

          <div className={style.row}>
            <Autofill
              placeholder={i18n.t("admin:ai.namePh")}
              style={{ minHeight: "30px" }}
              options={[
                {
                  text: "",
                  value: "",
                },
                ...registrationList.map((r: any) => {
                  return {
                    text: `${r["userName"]}(${r["userId"]})`,
                    value: JSON.stringify(r),
                  };
                }),
              ]}
              onChange={(e: any) => {
                const {
                  _id: registration,
                  role,
                  user,
                  userId,
                  userName,
                } = JSON.parse(e);
                exceptionRef.current = {
                  registration,
                  role,
                  user,
                  userId,
                  userName,
                  isAllowed: exceptionRef.current.isAllowed,
                };
              }}
            />
            <Select
              style={{ minHeight: "30px" }}
              options={[
                { text: i18n.t("admin:ai.allowed"), value: "allow" },
                { text: i18n.t("admin:ai.denied"), value: "deny" },
              ]}
              appearence={"flat"}
              onChange={(e: string) => {
                exceptionRef.current.isAllowed = e === "allow";
              }}
            />

            <Button
              type={"ghost"}
              onClick={() => {
                if (exceptionRef.current.userId !== "") {
                  SeasonAPI.CSeasonPermissionException({
                    params: { _id: props._id, type: props.type },
                    data: {
                      ...exceptionRef.current,
                    },
                  })
                    .then(() => {
                      setIsLoading(true);
                      alert(SUCCESS_MESSAGE);
                    })
                    .catch((err) => {
                      alert(messageFromResponse(err));
                    });
                }
              }}
              style={{
                borderRadius: "4px",
                height: "32px",
                boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
              }}
            >
              {i18n.t("admin:forms.addBtn")}
            </Button>
          </div>

          <div className={style.title} style={{ marginTop: "24px" }}>
            {i18n.t("admin:ai.exceptions")}
          </div>

          <Table
            type="object-array"
            data={exceptions || []}
            header={[
              {
                text: "No",
                type: "text",
                key: "tableRowIndex",
                width: "48px",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:ai.role"),
                key: "role",
                textAlign: "center",
                type: "status",
                status: {
                  teacher: { text: i18n.t("admin:ai.teacher"), color: "blue" },
                  student: { text: i18n.t("admin:goals.student"), color: "orange" },
                },
              },
              {
                text: "ID",
                key: "userId",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.name"),
                key: "userName",
                type: "text",
                textAlign: "center",
              },

              {
                text: i18n.t("admin:ai.status"),
                key: "isAllowed",
                width: "120px",
                textAlign: "center",
                type: "status",
                status: {
                  false: { text: i18n.t("admin:ai.denied"), color: "red" },
                  true: { text: i18n.t("admin:ai.allowed"), color: "green" },
                },
              },
              {
                text: i18n.t("admin:c.delete"),
                key: "delete",
                type: "button",
                onClick: (e: any) => {
                  if (!window.confirm(i18n.t("admin:ai.exceptionRemoveConfirm", { name: e.userName || e.userId }))) return;
                  exceptions.splice(e.tableRowIndex - 1, 1);
                  SeasonAPI.DSeasonPermissionException({
                    params: { _id: props._id, type: props.type },
                    query: { registration: e.registration },
                  })
                    .then((res: any) => {
                      setIsLoading(true);
                      alert(SUCCESS_MESSAGE);
                    })
                    .catch((err) => {
                      alert(messageFromResponse(err));
                    });
                },
                width: "80px",
                textAlign: "center",
                btnStyle: {
                  border: true,
                  color: "red",
                  padding: "4px",
                  round: true,
                },
              },
            ]}
          />
        </div>
      ) : (
        <div>Loading...</div>
      )}
    </Popup>
  );
}

export default Basic;
