/**
 * @file Academy Users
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
import { avatarFallback } from "utils/avatarFallback";
import AcademyMenu from "pages/admin/AcademyMenu";
import { PanelButton } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import { useEffect, useState, useRef } from "react";

// style
import style from "style/pages/admin/schools.module.scss";

// hooks
import useAPIv2 from "hooks/useAPIv2";

// components
import Button from "components/button/Button";
import Table from "components/tableV2/Table";

// popup/tab elements
import EditPopup from "./popup/EditPopup/Index";
import Add from "./popup/Add";
import AddBulkPopup from "./popup/AddBulkPopup/Index";
import SchoolBulkPopup from "./popup/SchoolBulkPopup/Index";
import RemoveBulkPopup from "./popup/RemoveBulkPopup/Index";

import _ from "lodash";
import Popup from "components/popup/Popup";
import UserActiveControls from "components/userActivation/UserActiveControls";
import {
  activeStatusColumn,
  applyActiveState,
  filterUsersByActive,
  TActiveFilter,
  withActiveStatus,
} from "components/userActivation/userActivation";

type Props = {};

const Users = (props: Props) => {
  const { UserAPI } = useAPIv2();

  const [isLoading, setIsLoading] = useState(true);

  /* user list */
  const [userList, setUserList] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any>({});

  const [editPopupActive, setEditPopupActive] = useState<boolean>(false);

  const [addSelectPopupActive, setAddSelectPopupActive] =
    useState<boolean>(false);
  const [addPopupActive, setAddPopupActive] = useState<boolean>(false);
  const [addBulkPopupActive, setAddBulkPopupActive] = useState<boolean>(false);
  const [schoolBulkPopup, setSchoolBulkPopupActive] = useState<boolean>(false);
  const [removeBulkPopupActive, setRemoveBulkPopupActive] =
    useState<boolean>(false);

  const userSelectRef = useRef<any[]>([]);
  const [activeFilter, setActiveFilter] = useState<TActiveFilter>("all");

  const addUserList = (users: any[]) => {
    setUserList([...userList, ...users]);
  };

  const popUserList = (_ids: any[]) => {
    setUserList(
      _.filter(userList, (user) => {
        return !_ids.find((_id) => _id === user._id);
      })
    );
  };

  /** 표에서 고른 사람이 있어야 여는 창 */
  const withSelected = (openPopup: (open: boolean) => void) => {
    if (userSelectRef.current.length === 0) alert(i18n.t("admin:users.noneSelected"));
    else openPopup(true);
  };

  useEffect(() => {
    if (isLoading) {
      UserAPI.RUsers({})
        .then(({ users }) => {
          setUserList(users);
          userSelectRef.current = [];
          setIsLoading(false);
        })
        .catch(() => {
          alert("failed to load data");
        });
    }
    return () => {};
  }, [isLoading]);

  return (
    <>
      <AcademyMenu current="users">
        <PageActions>
          <PanelButton kind="primary" onClick={() => setAddSelectPopupActive(true)}>
            {i18n.t("admin:forms.addBtn")}
          </PanelButton>
          <PanelButton onClick={() => withSelected(setSchoolBulkPopupActive)}>{i18n.t("admin:users.schoolBtn")}</PanelButton>
          <PanelButton kind="danger" onClick={() => withSelected(setRemoveBulkPopupActive)}>{i18n.t("admin:c.delete")}</PanelButton>
        </PageActions>
        {!isLoading && (
          <UserActiveControls
            users={userList}
            filter={activeFilter}
            onFilterChange={(next) => {
              userSelectRef.current = [];
              setActiveFilter(next);
            }}
            getSelected={() => userSelectRef.current}
            onUpdated={(updatedIds, isActive) =>
              setUserList((prev) =>
                applyActiveState(prev, updatedIds, isActive)
              )
            }
          />
        )}

        {!isLoading && (
          <Table
            type="object-array"
            control
            data={
              filterUsersByActive(userList, activeFilter).map((user: any) => {
                return {
                  ...withActiveStatus(user),
                  schoolsText:
                    user.schools.length > 0
                      ? _.join(
                          user.schools?.map((school: any) => school.schoolName),
                          "\n"
                        )
                      : "",
                };
              }) || []
            }
            defaultPageBy={50}
            onChange={(value: any[]) => {
              userSelectRef.current = _.filter(value, {
                tableRowChecked: true,
              });
            }}
            header={[
              {
                text: "",
                key: "checkbox",
                type: "checkbox",
                width: "48px",
              },
              {
                text: i18n.t("admin:c.grade"),
                key: "auth",
                card: "sub",
                textAlign: "center",
                type: "status",
                fontSize: "12px",
                fontWeight: "600",
                status: {
                  admin: { text: i18n.t("admin:c.admin"), color: "red" },
                  manager: { text: i18n.t("admin:c.manager"), color: "purple" },
                  member: { text: i18n.t("admin:c.member"), color: "gray" },
                },
                width: "100px",
              },
              { ...activeStatusColumn(), card: "badge" },
              {
                text: i18n.t("admin:c.name"),
                key: "userName",
                card: "title",
                lead: (row: any) => <img src={avatarFallback(row.userName, row._id)} alt="" width={40} height={40} />,
                type: "text",
                textAlign: "center",
              },
              {
                text: "ID",
                key: "userId",
                card: "sub",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.email"),
                key: "email",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.tel"),
                key: "tel",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.school"),
                key: "schoolsText",
                textAlign: "center",
                type: "text",
                whiteSpace: "pre",
              },
              {
                text: i18n.t("admin:c.detail"),
                card: "open",
                type: "button",
                onClick: (e: any) => {
                  // 필터로 행 순서가 바뀌므로 _id로 찾는다.
                  setSelectedUser(
                    userList.find((user: any) => user._id === e._id) || {}
                  );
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
        )}
      </AcademyMenu>
      {editPopupActive && selectedUser?._id && (
        <EditPopup
          user={selectedUser}
          setUser={setSelectedUser}
          setPopupAcitve={setEditPopupActive}
        />
      )}
      {addSelectPopupActive && (
        <Popup
          setState={setAddSelectPopupActive}
          style={{ maxWidth: "480px", width: "100%" }}
          closeBtn
          title={i18n.t("admin:users.createTitle")}
          contentScroll
        >
          <div className={style.popup}>
            <Button
              type={"ghost"}
              onClick={() => {
                setAddSelectPopupActive(false);
                setAddPopupActive(true);
              }}
              style={{
                borderRadius: "4px",
                height: "32px",
                boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                marginTop: "24px",
              }}
            >
              {i18n.t("admin:users.createOne")}
            </Button>
            <Button
              type={"ghost"}
              onClick={() => {
                setAddSelectPopupActive(false);
                setAddBulkPopupActive(true);
              }}
              style={{
                borderRadius: "4px",
                height: "32px",
                boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                marginTop: "24px",
              }}
            >
              {i18n.t("admin:users.createBulk")}
            </Button>
          </div>
        </Popup>
      )}
      {addPopupActive && (
        <Add
          setPopupAcitve={setAddPopupActive}
          addUserList={addUserList}
          setUser={setSelectedUser}
          setEditPopupActive={setEditPopupActive}
        />
      )}
      {addBulkPopupActive && (
        <AddBulkPopup
          userList={userList}
          setPopupActive={setAddBulkPopupActive}
          setIsLoading={setIsLoading}
        />
      )}
      {schoolBulkPopup && (
        <SchoolBulkPopup
          setPopupActive={setSchoolBulkPopupActive}
          selectedUserList={userSelectRef.current}
          setIsLoading={setIsLoading}
        />
      )}
      {removeBulkPopupActive && (
        <RemoveBulkPopup
          setPopupActive={setRemoveBulkPopupActive}
          selectedUserList={userSelectRef.current}
          popUserList={popUserList}
        />
      )}
    </>
  );
};

export default Users;
