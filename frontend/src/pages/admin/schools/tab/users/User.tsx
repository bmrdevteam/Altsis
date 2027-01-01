/**
 * @file Schools Pid Page Tab Item - User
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
import { avatarFallback } from "utils/avatarFallback";
import { useEffect, useState, useRef } from "react";

// style
import style from "style/pages/admin/users.module.scss";

// hooks
import useApi from "hooks/useApi";

// components
import Popup from "components/popup/Popup";
import Table from "components/tableV2/Table";
import Tab from "components/tab/Tab";

// popup/tab elements
import Basic from "./tab/Basic";
import Registrations from "./tab/Regiatrations";

import _ from "lodash";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { activeStatusColumn, withActiveStatus } from "components/userActivation/userActivation";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

type Props = { schoolData: any };

const Users = (props: Props) => {
  const { UserAPI } = useAPIv2();

  const [isUserListLoading, setIsUserListLoading] = useState(true);

  /* user list */
  const [userList, setUserList] = useState<any>();
  const [user, setUser] = useState<any>();

  /* school list */

  const [viewPopupActive, setViewPopupActive] = useState<boolean>(false);
  const userSelectRef = useRef<any[]>([]);

  // Alter가 학교 관리자를 지정·해제하면(manage_school_user) 열린 목록을 다시 읽는다.
  useEffect(() => onAlterRefresh("schoolUsers", () => setIsUserListLoading(true)), []);

  useEffect(() => {
    if (isUserListLoading) {
      UserAPI.RUsers({ query: { sid: props.schoolData._id } })
        .then(({ users }) => {
          setUserList(users);
          setIsUserListLoading(false);
          userSelectRef.current = [];
        })
        .catch(ALERT_ERROR);
    }
    return () => {};
  }, [isUserListLoading]);

  return (
    <>
      <div className={style.section}>
        <div>
          <Table
            type="object-array"
            control
            data={(userList || []).map(withActiveStatus)}
            defaultPageBy={50}
            // onSelectChange={(value) => {
            //   userSelectRef.current = value;
            // }}
            header={[
              {
                text: "No",
                type: "text",
                key: "tableRowIndex",
                width: "48px",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.name"),
                key: "userName",
                card: "title",
                lead: (row: any) => <img src={avatarFallback(row.userName, row._id)} alt="" width={40} height={40} />,
                type: "text",
                whiteSpace: "pre",
                textAlign: "center",
              },
              { text: "ID", key: "userId",
                card: "sub", type: "text", textAlign: "center" },
              {
                text: i18n.t("admin:c.grade"),
                // 이 학교에서의 등급(서버 utils/schoolManager.js schoolLevelOf). 계정 등급 auth만 보면
                // 소속 줄에서 학교 관리자로 지정된 사람이 「멤버」로 보인다.
                key: "schoolLevel",
                card: "sub",
                textAlign: "center",
                type: "status",
                status: {
                  owner: { text: i18n.t("admin:schools.owner"), color: "red" },
                  admin: { text: i18n.t("admin:c.admin"), color: "red" },
                  manager: { text: i18n.t("admin:c.manager"), color: "purple" },
                  member: { text: i18n.t("admin:c.member"), color: "gray" },
                },
                width: "100px",
              },
              { ...activeStatusColumn(), card: "badge" },
              {
                text: i18n.t("admin:c.detail"),
                key: "detail",
                card: "open",
                type: "button",
                onClick: (e: any) => {
                  setUser(e);
                  setViewPopupActive(true);
                },
                width: "72px",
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
        </div>
      </div>
      {viewPopupActive && (
        <Popup
          setState={setViewPopupActive}
          style={{ maxWidth: "1000px", width: "100%" }}
          closeBtn
          title={`${user.userName}(${user.userId})`}
          contentScroll
        >
          <Tab
            dontUsePaths
            items={[
              { key: "basic", label: i18n.t("admin:users.edit.tabBasic"), element: <Basic userData={user} schoolData={props.schoolData} /> },
              { key: "registrations", label: i18n.t("admin:schools.regInfo"), element: (
                <Registrations userData={user} schoolData={props.schoolData} />
              ) },
            ]}
          />
        </Popup>
      )}
      {/*
      {addPopupActive && (
        <Add
          schoolData={school}
          schoolList={schoolList}
          setPopupAcitve={setAddPopupActive}
          setIsUserListLoading={setIsUserListLoading}
        />
      )}
      {addBulkPopupActive && (
        <AddBulk
          schoolData={school}
          schoolList={schoolList}
          setPopupActive={setAddBulkPopupActive}
          setIsUserListLoading={setIsUserListLoading}
        />
      )}
      {schoolBulkPopup && (
        <SchoolBulk
          schoolList={schoolList}
          setPopupActive={setSchoolBulkPopupActive}
          setIsUserListLoading={setIsUserListLoading}
          selectedUserList={userSelectRef.current}
        />
      )} */}
    </>
  );
};

export default Users;
