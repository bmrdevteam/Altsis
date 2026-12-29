/**
 * @file User Remove Bulk Popup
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
import React, { useState } from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import { PanelButton } from "components/panel/Panel";
import Popup from "components/popup/Popup";

import useAPIv2 from "hooks/useAPIv2";

import { MESSAGE } from "hooks/_message";
import Button from "components/button/Button";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";

// functions

type Props = {
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  selectedUserList: any[];
  popUserList: (_ids: any[]) => void;
};

function RemoveBulk(props: Props) {
  const { UserAPI } = useAPIv2();

  /** 지우는 중이면 끝난 만큼(0~1). 누르기 전에는 null */
  const [ratio, setRatio] = useState<number | null>(null);
  const hasAdmin = props.selectedUserList.some((user) => user.auth === "admin");
  const [failedUserList, setFailedUserList] = useState<
    { userId: string; message: string }[]
  >([]);

  const removeBulk = async () => {
    setRatio(0);
    const removedUIDList: string[] = [];
    const failedUserList: { userId: string; message: string }[] = [];

    for (let i = 0; i < props.selectedUserList.length; i++) {
      try {
        await UserAPI.DUser({ params: { _id: props.selectedUserList[i]._id } });
        removedUIDList.push(props.selectedUserList[i]._id);
      } catch (err: any) {
        failedUserList.push({
          userId: props.selectedUserList[i].userId,
          message:
            MESSAGE.get(err.response?.data?.message ?? "UNKNOWN") ??
            MESSAGE.get("UNKNOWN") ??
            "",
        });
      } finally {
        setRatio((i + 1) / props.selectedUserList.length);
      }
    }
    props.popUserList(removedUIDList);
    setFailedUserList(failedUserList);
  };

  if (ratio === null) {
    return (
      <Popup
        setState={props.setPopupActive}
        style={{ maxWidth: "480px", width: "100%" }}
        closeBtn
        title={i18n.t("admin:users.remove.title")}
        contentScroll
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <PanelButton onClick={() => props.setPopupActive(false)}>{i18n.t("admin:c.cancel")}</PanelButton>
            <PanelButton kind="danger" disabled={hasAdmin} onClick={removeBulk}>
              {i18n.t("admin:users.remove.run", { n: props.selectedUserList.length })}
            </PanelButton>
          </div>
        }
      >
        <div className={style.popup}>
          <p>{i18n.t(hasAdmin ? "admin:users.remove.noAdmin" : "admin:users.remove.ask")}</p>
          <ul>
            {props.selectedUserList.map((user) => (
              <li key={user._id}>
                {user.userName} ({user.userId})
              </li>
            ))}
          </ul>
        </div>
      </Popup>
    );
  }

  return (
    <Popup
      setState={props.setPopupActive}
      style={{ maxWidth: "480px", width: "100%" }}
      closeBtn
      title={i18n.t("admin:users.remove.title")}
      contentScroll
    >
      <div className={style.popup}>
        <Progress value={ratio} style={{ margin: "12px 0px" }} />
        {failedUserList.length > 0 && (
          <Callout
            type="error"
            style={{ whiteSpace: "pre" }}
            title={i18n.t("admin:users.remove.failed")}
            description={failedUserList
              .map(({ userId, message }) => `${userId}: ${message}`)
              .join("\n")}
          />
        )}
        {ratio === 1 && (
          <div>
            <Button
              type={"ghost"}
              onClick={() => props.setPopupActive(false)}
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
  );
}

export default RemoveBulk;
