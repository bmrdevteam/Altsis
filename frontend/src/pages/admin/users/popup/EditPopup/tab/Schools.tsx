/**
 * @file User Edit Popup Tab Item - Schools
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
import { useState, useRef, useEffect } from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Select from "components/select/Select";
import Table from "components/tableV2/Table";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";

import useAPIv2 from "hooks/useAPIv2";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { resolveSchoolAuth } from "utils/schoolManager";

type Props = {
  user: any;
  setUser: React.Dispatch<any>;
};

function Schools(props: Props) {
  const { UserAPI, SchoolAPI } = useAPIv2();

  const [refresh, setRefresh] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [schools, setSchools] = useState<
    { _id: string; schoolId: string; schoolName: string }[]
  >([]);
  const selectedSIDRef = useRef<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [newAsManager, setNewAsManager] = useState<boolean>(
    props.user?.auth === "manager"
  );

  const userName = props.user.userName || i18n.t("admin:users.edit.thisUser");
  const isManagerOf = (membership: any) =>
    resolveSchoolAuth(membership.schoolAuth, props.user.auth) === "manager";

  const onClickAddHandler = async () => {
    try {
      if (selectedSIDRef.current === "") return;
      const { schools } = await UserAPI.CUserSchool({
        params: { uid: props.user._id },
        data: {
          sid: selectedSIDRef.current,
          schoolAuth: newAsManager ? "manager" : "member",
        },
      });

      alert(SUCCESS_MESSAGE);
      props.user.schools = schools;
      props.setUser(props.user);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  /** 소속을 빼면 학교 관리자 지정도 함께 없어지므로 그것까지 적어 묻는다 */
  const onClickRemoveHandler = async (sid: string) => {
    const membership = props.user.schools.find((one: any) => String(one.school) === String(sid));
    const question = isManagerOf(membership) ? "admin:users.edit.schoolRemoveManagerConfirm" : "admin:users.edit.schoolRemoveConfirm";
    if (!window.confirm(i18n.t(question, { name: userName, school: membership.schoolName }))) return;
    try {
      const { schools } = await UserAPI.DUserSchool({
        params: { uid: props.user._id },
        query: { sid },
      });
      alert(SUCCESS_MESSAGE);
      props.user.schools = schools;
      props.setUser(props.user);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  /** 학교 관리자 권한을 주거나 뺀다. 권한이라 누르는 순간 저장하지 않고 묻는다(계정 등급과 같게) */
  const onToggleSchoolManager = async (membership: any, on: boolean) => {
    const question = on ? "admin:users.edit.managerOnConfirm" : "admin:users.edit.managerOffConfirm";
    if (!window.confirm(i18n.t(question, { name: userName, school: membership.schoolName }))) return;
    setIsSaving(true);
    try {
      const { schools } = await UserAPI.UUserSchool({
        params: { uid: props.user._id },
        data: { sid: String(membership.school), schoolAuth: on ? "manager" : "member" },
      });
      alert(SUCCESS_MESSAGE);
      props.setUser({ ...props.user, schools });
    } catch (err: any) {
      ALERT_ERROR(err);
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (isLoading) {
      SchoolAPI.RSchools()
        .then(({ schools }) => {
          setSchools(schools);
        })
        .then(() => setIsLoading(false))
        .catch((err: any) => alert(messageFromResponse(err)));
    }
  }, [isLoading]);

  useEffect(() => {
    if (refresh) {
      setRefresh(false);
    }
  }, [refresh]);

  return (
    <div className={style.popup}>
      <div style={{ marginTop: "24px" }} />
      <div style={{ display: "flex", alignItems: "end", gap: "12px" }}>
        <Select
          appearence="flat"
          label=""
          options={[
            { text: i18n.t("admin:users.edit.pickSchool"), value: "" },
            ...schools.map((_school) => {
              return {
                text: `${_school.schoolName}(${_school.schoolId})`,
                value: _school._id,
              };
            }),
          ]}
          onChange={(e: string) => {
            selectedSIDRef.current = e;
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "12px", whiteSpace: "nowrap" }}>
            {i18n.t("admin:c.schoolAdmin")}
          </span>
          <ToggleSwitch ariaLabel={i18n.t("admin:c.schoolAdmin")}
            checked={newAsManager}
            onChange={(b) => setNewAsManager(b)}
          />
        </div>
        <Button type="ghost" onClick={onClickAddHandler}>
          {i18n.t("admin:c.register")}
        </Button>
      </div>
      {!refresh ? (
        <div style={{ marginTop: "12px" }}>
          <Table
            type="object-array"
            data={props.user.schools || []}
            header={[
              {
                text: "No",
                key: "tableRowIndex",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.schoolName"),
                key: "schoolName",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                width: "200px",
                type: "text",
              },
              {
                text: i18n.t("admin:c.schoolId"),
                key: "schoolId",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                width: "160px",
                type: "text",
              },
              {
                text: i18n.t("admin:c.schoolAdmin"),
                key: "schoolAuth",
                type: "text",
                render: (_auth, row) => (
                  <ToggleSwitch
                    ariaLabel={`${row.schoolName} ${i18n.t("admin:c.schoolAdmin")}`}
                    checked={isManagerOf(row)}
                    disabled={isSaving}
                    onChange={(on) => onToggleSchoolManager(row, on)}
                  />
                ),
                textAlign: "center",
                width: "120px",
              },
              {
                text: i18n.t("admin:c.delete"),
                key: "delete",
                type: "button",
                onClick: (e: any) => {
                  onClickRemoveHandler(e.school);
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
        <></>
      )}
    </div>
  );
}

export default Schools;
