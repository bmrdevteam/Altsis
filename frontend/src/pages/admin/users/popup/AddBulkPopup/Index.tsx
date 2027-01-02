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
import React, { useRef, useEffect } from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import Popup from "components/popup/Popup";

import useApi from "hooks/useApi";
import Tab from "components/tab/Tab";

import Help from "./tab/Help";
import Upload from "./tab/Upload";
import SelectSchool from "./tab/SelectSchool";
import Add from "./tab/Add";
import useAPIv2 from "hooks/useAPIv2";

// functions

type Props = {
  userList: any[];
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
};

function AddBulk(props: Props) {
  const { SchoolAPI } = useAPIv2();

  const userListRef = useRef<any[]>([]);
  const invalidUserCntRef = useRef<number>(0);

  const schoolListRef = useRef<
    {
      _id: string;
      schoolId: string;
      schoolName: string;
      tableRowChecked: boolean;
    }[]
  >([]);

  useEffect(() => {
    SchoolAPI.RSchools()
      .then(({ schools }) => {
        schoolListRef.current = schools.map((school) => {
          const { _id, schoolId, schoolName } = school;
          return { _id, schoolId, schoolName, tableRowChecked: schools.length === 1 };
        });
      })
      .catch((err: any) => alert(messageFromResponse(err)));
  }, []);

  return (
    <Popup
      setState={props.setPopupActive}
      style={{ maxWidth: "1000px", width: "100%" }}
      closeBtn
      title={i18n.t("admin:users.bulk.title")}
      contentScroll
    >
      <div className={style.popup}>
        <Tab
          dontUsePaths
          items={[
            { key: "help", label: i18n.t("admin:users.bulk.tabHelp"), element: <Help /> },
            { key: "upload", label: i18n.t("admin:users.bulk.tabUpload"), element: (
              <Upload
                exUserList={props.userList}
                userListRef={userListRef}
                invalidUserCntRef={invalidUserCntRef}
              />
            ) },
            { key: "school", label: i18n.t("admin:users.bulk.tabSchool"), element: <SelectSchool schoolListRef={schoolListRef} /> },
            { key: "add", label: i18n.t("admin:users.bulk.tabAdd"), element: (
              <Add
                userListRef={userListRef}
                invalidUserCntRef={invalidUserCntRef}
                schoolListRef={schoolListRef}
                setPopupActive={props.setPopupActive}
                setIsLoading={props.setIsLoading}
              />
            ) },
          ]}
          align={"flex-start"}
        />
      </div>
    </Popup>
  );
}

export default AddBulk;
