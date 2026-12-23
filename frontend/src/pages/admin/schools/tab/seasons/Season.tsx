/**
 * @file Schools Pid Page Tab Item - Season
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

import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Tab from "components/tab/Tab";
import Table from "components/tableV2/Table";
import React, { useEffect, useState } from "react";
import style from "style/pages/admin/schools.module.scss";

// tab
import Basic from "./tab/Basic";
import Classroom from "./tab/classrooms/Classroom";
import Form from "./tab/forms/Form";
import Permission from "./tab/permission/PermissionV2";
import Subject from "./tab/subjects/Subject";
import Registrations from "./tab/registrations/Registration";
import Remove from "./tab/Remove";
import AISettings from "./tab/AISettings";

// popup
import AddSeasonPopup from "./AddPopup";
import { TSeason, TSeasonWithRegistrations } from "types/seasons";
import useAPIv2 from "hooks/useAPIv2";

// functions
import { objectDownloadAsJson } from "functions/functions";

type Props = {
  school: string;
  seasonList: TSeason[];
  setSeasonList: React.Dispatch<React.SetStateAction<TSeason[]>>;
};

const Season = (props: Props) => {
  const { SeasonAPI } = useAPIv2();

  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [addPopupActive, setAddPopupActive] = useState<boolean>(false);

  const [seasonToEdit, setSeasonToEdit] = useState<TSeasonWithRegistrations>();
  const [editPopupActive, setEditPopupActive] = useState<boolean>(false);

  const updateSeasonToEditRegistrations = async () => {
    if (seasonToEdit) {
      const { season } = await SeasonAPI.RSeason({
        params: { _id: seasonToEdit._id },
      });
      seasonToEdit.registrations = season.registrations;
      setSeasonToEdit(seasonToEdit);
    }
  };

  useEffect(() => {
    if (isLoading) {
      SeasonAPI.RSeasons({ query: { school: props.school } })
        .then(({ seasons }) => {
          props.setSeasonList(seasons);
          setIsLoading(false);
        })
        .catch((err) => alert(messageFromResponse(err)));
    }
  }, [isLoading]);

  return (
    <div className={style.seasons_tab}>
      <div style={{ height: "24px" }}></div>
      <Button
        type={"ghost"}
        style={{
          borderRadius: "4px",
          height: "32px",
          boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
        }}
        onClick={() => {
          setAddPopupActive(true);
        }}
      >
        {i18n.t("admin:seasons.addNew")}
      </Button>
      <div style={{ marginTop: "24px" }}>
        <Table
          type="object-array"
          data={props.seasonList}
          control
          defaultPageBy={50}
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
              text: i18n.t("admin:seasons.startShort"),
              key: "period.start",
              textAlign: "center",
              type: "text",
              width: "120px",
            },
            {
              text: i18n.t("admin:seasons.endShort"),
              key: "period.end",
              type: "text",
              textAlign: "center",
              width: "120px",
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
            {
              text: i18n.t("admin:c.detail"),
              key: "detail",
              type: "button",
              onClick: (e: any) => {
                SeasonAPI.RSeason({ params: { _id: e._id } }).then(
                  ({ season }) => {
                    setSeasonToEdit(season);
                    setEditPopupActive(true);
                  }
                );
              },
              width: "80px",
              textAlign: "center",
              btnStyle: {
                border: true,
                color: "var(--accent-1)",
                padding: "4px",
                round: true,
              },
            },
            {
              type: "button",
              key: "json",
              text: i18n.t("admin:forms.download"),
              onClick: (e: any) => {
                SeasonAPI.RSeason({ params: { _id: e._id } }).then(
                  ({ season }) => {
                    objectDownloadAsJson(season);
                  }
                );
              },
              width: "100px",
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

      {addPopupActive && (
        <AddSeasonPopup
          setPopupActive={setAddPopupActive}
          school={props.school}
          seasonList={props.seasonList}
          setSeasonList={props.setSeasonList}
          setSeasonToEdit={setSeasonToEdit}
          setEditPopupActive={setEditPopupActive}
        />
      )}
      {editPopupActive && seasonToEdit && (
        <Popup
          closeBtn
          title={`${seasonToEdit.year} ${seasonToEdit.term}`}
          setState={setEditPopupActive}
          style={{
            maxWidth: "880px",
            width: "100%",
            borderRadius: "12px",
          }}
          contentScroll
        >
          <Tab
            dontUsePaths
            items={[
              { key: "basic", label: i18n.t("admin:users.edit.tabBasic"), element: (
                <Basic
                  _id={seasonToEdit._id}
                  setPopupActive={setEditPopupActive}
                  setIsLoading={setIsLoading}
                />
              ) },
              { key: "users", label: i18n.t("admin:seasons.tab.users"), element: (
                <Registrations
                  seasonData={seasonToEdit}
                  updateSeasonDataRegistrations={
                    updateSeasonToEditRegistrations
                  }
                />
              ) },
              { key: "subjects", label: i18n.t("admin:seasons.tab.subjects"), element: <Subject _id={seasonToEdit._id} /> },
              { key: "classrooms", label: i18n.t("admin:seasons.tab.classrooms"), element: <Classroom _id={seasonToEdit._id} /> },
              { key: "forms", label: i18n.t("admin:seasons.tab.forms"), element: <Form _id={seasonToEdit._id} /> },
              { key: "permissions", label: i18n.t("admin:seasons.tab.permissions"), element: <Permission _id={seasonToEdit._id} /> },
              { key: "ai", label: i18n.t("admin:seasons.tab.ai"), element: <AISettings _id={seasonToEdit._id} /> },
              { key: "remove", label: i18n.t("admin:c.delete"), element: (
                <Remove
                  _id={seasonToEdit._id}
                  setIsLoading={setIsLoading}
                  setPopupActive={setEditPopupActive}
                />
              ) },
            ]}
            align={"flex-start"}
          />
        </Popup>
      )}
    </div>
  );
};

export default Season;
