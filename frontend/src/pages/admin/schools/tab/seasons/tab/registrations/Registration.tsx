/**
 * @file Seasons Page Tab Item - Registration
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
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
import Table from "components/tableV2/Table";
import { useEffect, useRef } from "react";
import { useState } from "react";

import _ from "lodash";
import Register2 from "./tab/Register2";
import Edit from "./tab/Edit";
import EditBulk from "./tab/EditBulk";
import SelectSeason from "./tab/RegisterCopy";
import Svg from "assets/svg/Svg";
import style from "style/pages/admin/schools.module.scss";
import { TSeasonRegistration, TSeasonWithRegistrations } from "types/seasons";
import { TRegistration } from "types/registrations";
import useAPIv2 from "hooks/useAPIv2";
import { messageFromError } from "hooks/_message";
import Popup from "components/popup/Popup";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";
import Button from "components/button/Button";
import pickerStyle from "./parentPicker.module.scss";
import {
  REGISTRATION_VIEWS,
  RegistrationView,
  childrenByParent,
  filterRegistrations,
  linkText,
} from "./parentLinks";

type Props = {
  seasonData: TSeasonWithRegistrations;
  updateSeasonDataRegistrations: () => Promise<void>;
};

const Index = (props: Props) => {
  const { RegistrationAPI } = useAPIv2();
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [registrationList, setRegistrationList] = useState<
    TSeasonRegistration[]
  >([]);
  const selectedRegistrations = useRef<
    (TRegistration & { tableRowSelect: boolean })[]
  >([]);

  const [registration, setRegistration] = useState<any>();
  const [view, setView] = useState<RegistrationView>("all");
  const children = childrenByParent(registrationList);

  const [registerUserPopupActive, setRegisterUserPopupActive] =
    useState<boolean>(false);
  const [registerCopyPopupActive, setRegisterCopyPopupActive] =
    useState<boolean>(false);
  const [editPopupActive, setEditPopupActive] = useState<boolean>(false);
  const [editBulkPopupActive, setEditBulkPopupActive] =
    useState<boolean>(false);

  const [statusPopupActive, setStatuePopupActive] = useState<boolean>(false);
  const [ratio, setRatio] = useState<number>(0);
  const [failedList, setFailedList] = useState<
    { userName: string; message: string }[]
  >([]);

  const onClickRemoveHandler = async () => {
    if (_.isEmpty(selectedRegistrations.current)) {
      alert(i18n.t("admin:users.noneSelected"));
    } else if (window.confirm(i18n.t("admin:seasons.reg.deleteConfirm", { n: selectedRegistrations.current.length }))) { // #2487
      setStatuePopupActive(true);
      setRatio(0);
      const failedList = [];

      for (let i = 0; i < selectedRegistrations.current.length; i++) {
        try {
          await RegistrationAPI.DRegistration({
            params: { _id: selectedRegistrations.current[i]._id },
          });
        } catch (err: any) {
          failedList.push({
            userName: selectedRegistrations.current[i].userName,
            message: messageFromError(err),
          });
        } finally {
          setRatio((i + 1) / selectedRegistrations.current.length);
        }
      }
      setIsLoading(true);
      setFailedList(failedList);
    }
  };

  useEffect(() => {
    if (isLoading) {
      props.updateSeasonDataRegistrations().then(() => {
        setIsLoading(false);
      });
    }
    return () => {};
  }, [isLoading]);

  useEffect(() => {
    setRegistrationList(props.seasonData.registrations);
    selectedRegistrations.current = [];
    return () => {};
  }, [props.seasonData.registrations]);

  return (
    <div>
      <div
        className={style.table_header}
        style={{
          display: "flex",
          marginTop: "24px",
          marginLeft: "12px",
          marginRight: "12px",
        }}
      >
        <div
          style={{
            flex: "auto",
            display: "flex",
            gap: "12px",
          }}
        >
          <div
            className={style.icon}
            onClick={() => {
              setRegisterUserPopupActive(true);
            }}
            style={{ display: "flex", gap: "4px" }}
          >
            <Svg type="userPlus" width="20px" height="20px" />
            {i18n.t("admin:seasons.reg.register")}
          </div>
          {registrationList?.length === 0 && (
            <div
              className={style.icon}
              onClick={() => {
                setRegisterCopyPopupActive(true);
              }}
              style={{ display: "flex", gap: "4px" }}
            >
              <Svg type="arrowToBottom" width="20px" height="20px" />
              {i18n.t("admin:seasons.reg.loadPrev")}
            </div>
          )}
        </div>
        <div
          style={{
            flex: "auto",
            marginRight: "12px",
            display: "flex",
            justifyContent: "flex-end",
            gap: "12px",
          }}
        >
          <div
            className={style.icon}
            onClick={() => {
              if (_.isEmpty(selectedRegistrations?.current)) {
                alert(i18n.t("admin:users.noneSelected"));
              } else {
                setEditBulkPopupActive(true);
              }
            }}
            style={{ display: "flex", gap: "4px" }}
          >
            <Svg type="edit" width="20px" height="20px" />
            {i18n.t("admin:c.edit")}
          </div>
        </div>

        <div
          className={style.icon}
          onClick={onClickRemoveHandler}
          style={{ display: "flex", gap: "4px" }}
        >
          <Svg type="trash" width="20px" height="20px" />
          {i18n.t("admin:c.delete")}
        </div>
      </div>

      <div className={pickerStyle.views} role="group" aria-label={i18n.t("admin:seasons.reg.viewAria")}>
        {REGISTRATION_VIEWS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={view === item}
            className={`${pickerStyle.view} ${view === item ? pickerStyle.viewOn : ""}`}
            onClick={() => {
              selectedRegistrations.current = [];
              setView(item);
            }}
          >
            {i18n.t(`admin:seasons.reg.view.${item}` as const)}
          </button>
        ))}
      </div>

      <div style={{ marginTop: "24px" }}>
        <Table
          key={view}
          data={
            !isLoading
              ? filterRegistrations(registrationList, view).map((registration: any) => {
                  return {
                    ...registration,
                    linkTxt: linkText(registration, children),
                    teacherTxt: registration.teacherId
                      ? `${registration.teacherName}\n(${registration.teacherId})`
                      : "",
                    subTeacherTxt: registration.subTeacherId
                      ? `${registration.subTeacherName}\n(${registration.subTeacherId})`
                      : "",
                  };
                })
              : []
          }
          type="object-array"
          control
          onChange={(value: any[]) => {
            selectedRegistrations.current = _.filter(value, {
              tableRowChecked: true,
            });
          }}
          header={[
            {
              text: "checkbox",
              key: "",
              type: "checkbox",
              width: "48px",
            },
            {
              text: i18n.t("admin:ai.role"),
              key: "role",
              textAlign: "center",
              type: "status",
              status: {
                teacher: { text: i18n.t("admin:ai.teacher"), color: "blue" },
                student: { text: i18n.t("admin:goals.student"), color: "orange" },
                parent: { text: i18n.t("admin:c.parent"), color: "green" },
              },
              width: "84px",
            },
            {
              text: i18n.t("admin:seasons.reg.grade"),
              key: "grade",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("admin:c.name"),
              key: "userName",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: "ID",
              key: "userId",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },

            {
              text: i18n.t("admin:seasons.reg.group"),
              key: "group",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:seasons.reg.teacherLong"),
              key: "teacherTxt",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre-wrap",
            },
            {
              text: i18n.t("admin:seasons.reg.subTeacherLong"),
              key: "subTeacherTxt",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre-wrap",
            },
            {
              text: i18n.t("admin:seasons.reg.links"),
              key: "linkTxt",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre-wrap",
            },
            {
              text: i18n.t("admin:c.edit"),
              key: "edit",
              type: "button",
              onClick: (e: any) => {
                setRegistration(e);
                setEditPopupActive(true);
              },
              width: "72px",
              textAlign: "center",
              btnStyle: {
                border: true,
                color: "black",
                padding: "4px",
                round: true,
              },
            },
          ]}
        />
      </div>

      {registerUserPopupActive && (
        <Register2
          setPopupActive={setRegisterUserPopupActive}
          seasonData={props.seasonData}
          setIsLoading={setIsLoading}
        />
      )}
      {editPopupActive && (
        <Edit
          setPopupActive={setEditPopupActive}
          registrationData={registration}
          setIsLoading={setIsLoading}
          registrationList={registrationList}
        />
      )}
      {editBulkPopupActive && (
        <EditBulk
          setPopupActive={setEditBulkPopupActive}
          setIsLoading={setIsLoading}
          registrationList={registrationList}
          selectedRegistrationList={selectedRegistrations.current}
        />
      )}
      {registerCopyPopupActive && (
        <SelectSeason
          setPopupActive={setRegisterCopyPopupActive}
          seasonData={props.seasonData}
          setIsLoading={setIsLoading}
        />
      )}
      {statusPopupActive && (
        <Popup
          setState={() => {}}
          style={{ maxWidth: "640px", width: "100%" }}
          title={i18n.t("admin:users.remove.title")}
          contentScroll
        >
          <div className={style.popup}>
            <Progress value={ratio} style={{ margin: "12px 0px" }} />
            {failedList.length > 0 && (
              <Callout
                type="error"
                showIcon
                title={i18n.t(failedList.length === 1 ? "admin:seasons.reg.notDeletedNOne" : "admin:seasons.reg.notDeletedNMany", { n: failedList.length })}
                items={failedList.map((row) => ({
                  key: row.userName,
                  label: row.userName,
                  message: row.message,
                }))}
              />
            )}
            {ratio === 1 && (
              <div>
                <Button
                  type={"ghost"}
                  onClick={() => setStatuePopupActive(false)}
                  style={{
                    borderRadius: "4px",
                    height: "32px",
                    boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                    marginTop: "24px",
                  }}
                >
                  {i18n.t("admin:c.ok")}
                </Button>
              </div>
            )}
          </div>
        </Popup>
      )}
    </div>
  );
};

export default Index;
