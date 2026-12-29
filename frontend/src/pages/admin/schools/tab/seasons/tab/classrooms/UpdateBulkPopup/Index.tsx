/**
 * @file Seasons - Classrooms - UpdateBulkPopup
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
import React, { useRef } from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import Popup from "components/popup/Popup";
import Tab from "components/tab/Tab";

import Help from "./tab/Help";
import Upload from "./tab/Upload";
import Update from "./tab/Update";

type Props = {
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  _id: string;
  setClassroomList: React.Dispatch<React.SetStateAction<string[]>>;
};

function Basic(props: Props) {
  const classroomListRef = useRef<string[]>([]);

  return (
    <Popup
      setState={props.setPopupActive}
      style={{ maxWidth: "680px", width: "100%" }}
      closeBtn
      title={i18n.t("admin:seasons.classroom.bulkTitle")}
      contentScroll
    >
      <div className={style.popup}>
        <Tab
          dontUsePaths
          items={[
            { key: "help", label: i18n.t("admin:users.bulk.tabHelp"), element: <Help /> },
            { key: "upload", label: i18n.t("admin:users.bulk.tabUpload"), element: <Upload classroomListRef={classroomListRef} /> },
            { key: "update", label: i18n.t("admin:seasons.tabApply"), element: (
              <Update
                _id={props._id}
                setPopupActive={props.setPopupActive}
                classroomListRef={classroomListRef}
                setClassroomList={props.setClassroomList}
              />
            ) },
          ]}
          align={"flex-start"}
        />
      </div>
    </Popup>
  );
}

export default Basic;
