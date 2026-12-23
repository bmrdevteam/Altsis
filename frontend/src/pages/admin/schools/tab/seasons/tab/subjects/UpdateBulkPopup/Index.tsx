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
  setSubjects: (subjects: any) => void;
};

function Basic(props: Props) {
  const subjectsRef = useRef<{ label: string[]; data: string[][] }>({
    label: [],
    data: [],
  });

  return (
    <Popup
      setState={props.setPopupActive}
      style={{ maxWidth: "680px", width: "100%" }}
      closeBtn
      title={i18n.t("admin:seasons.subject.bulkTitle")}
      contentScroll
    >
      <div className={style.popup}>
        <Tab
          dontUsePaths
          items={[
            { key: "help", label: i18n.t("admin:users.bulk.tabHelp"), element: <Help /> },
            { key: "upload", label: i18n.t("admin:users.bulk.tabUpload"), element: <Upload subjectsRef={subjectsRef} /> },
            { key: "update", label: i18n.t("admin:seasons.tabApply"), element: (
              <Update
                _id={props._id}
                setPopupActive={props.setPopupActive}
                subjectsRef={subjectsRef}
                setSubjects={props.setSubjects}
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
