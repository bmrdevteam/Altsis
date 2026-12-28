/**
 * @file Academy Pid Page Tab Item - User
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
import { ownerTab } from "pages/owner/academies/ownerTabs";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
// hooks
import { copyClipBoard } from "functions/functions";

// components
import Table from "components/tableV2/Table";
import Tab from "components/tab/Tab";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";

// popup/tab elements
import Basic from "./tab/Basic";
import Add from "./popup/Add";

import useAPIv2 from "hooks/useAPIv2";
import { avatarFallback } from "utils/avatarFallback";
import UserActiveControls from "components/userActivation/UserActiveControls";
import {
  activeStatusColumn,
  applyActiveState,
  filterUsersByActive,
  TActiveFilter,
  withActiveStatus,
} from "components/userActivation/userActivation";

type Props = {};

const User = (props: Props) => {
  const { UserAPI } = useAPIv2();

  const { pid: academyId = "" } = useParams<"pid">();
  const { school } = useParams<"school">();

  /* document list */
  const [documentList, setDocumentList] = useState<any>();
  const [doc, setDoc] = useState<any>();

  /* popup activation */
  const [editPopupActive, setEditPopupActive] = useState(false);
  const [addPopupActive, setAddPopupActive] = useState(false);

  const [activeFilter, setActiveFilter] = useState<TActiveFilter>("all");
  const selectedRef = useRef<any[]>([]);

  const addUserList = (users: any[]) => {
    setDocumentList([...(documentList || []), ...users]);
  };

  async function getDocumentList() {
    const { users } = await UserAPI.RUsers({
      query: {
        academyId,
      },
    });
    return users;
  }

  async function getDocument(id: string) {
    const { user } = await UserAPI.RUser({
      params: {
        _id: id,
      },
      query: {
        academyId,
      },
    });

    return user;
  }

  useEffect(() => {
    getDocumentList()
      .then((res) => {
        setDocumentList(res);
      })
      .catch(() => {
        alert("failed to load data");
      });
    return () => {};
  }, []);

  return (
    <>
      <div style={{ display: "flex", justifyContent: "flex-start", marginTop: "24px" }}>
        <Button
          type="ghost"
          onClick={() => {
            setAddPopupActive(true);
          }}
        >
          <Svg type={"userPlus"} width="28px" height="28px" />
        </Button>
      </div>
      <div style={{ marginTop: "12px" }}>
        <UserActiveControls
          academyId={academyId}
          users={documentList || []}
          filter={activeFilter}
          onFilterChange={(next) => {
            selectedRef.current = [];
            setActiveFilter(next);
          }}
          getSelected={() => selectedRef.current}
          onUpdated={(updatedIds, isActive) =>
            setDocumentList((prev: any[]) =>
              applyActiveState(prev || [], updatedIds, isActive)
            )
          }
        />
        <Table
          type="object-array"
          control
          defaultPageBy={50}
          data={filterUsersByActive(documentList || [], activeFilter).map(
            withActiveStatus
          )}
          onChange={(value: any[]) => {
            selectedRef.current = value.filter((row) => row.tableRowChecked);
          }}
          header={[
            {
              text: "",
              key: "checkbox",
              type: "checkbox",
              width: "48px",
            },
            {
              text: "🗗",
              key: "_id_copy",
              type: "button",
              textAlign: "center",
              width: "48px",
              onClick: (e: any) => {
                copyClipBoard(e._id).then((text) => {
                  alert(`copied => ${text}`);
                });
              },
            },
            {
              text: "_id",
              key: "_id",
              type: "text",
              textAlign: "center",
              width: "96px",
            },

            {
              text: "ID",
              key: "userId",
              card: "sub",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("owner:col.name"),
              key: "userName",
              card: "title",
              lead: (row) => (
                <img src={avatarFallback(row.userName, row._id)} alt="" width={40} height={40} />
              ),
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("owner:col.auth"),
              key: "auth",
              card: "sub",
              textAlign: "center",
              type: "status",
              status: {
                admin: { text: i18n.t("owner:auth.admin"), color: "red" },
                manager: { text: i18n.t("owner:auth.manager"), color: "purple" },
                member: { text: i18n.t("owner:auth.member"), color: "gray" },
              },
              width: "100px",
            },
            { ...activeStatusColumn(), card: "badge" },
            {
              text: i18n.t("owner:col.detail"),
              key: "detail",
              card: "open",
              type: "button",
              onClick: (e: any) => {
                getDocument(e._id).then((res) => {
                  setDoc(res);
                  setEditPopupActive(true);
                });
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
          ]}
        />
      </div>
      {editPopupActive && (
        <Popup
          closeBtn
          title={`${doc.userName}(${doc.userId})`}
          setState={setEditPopupActive}
          style={{
            borderRadius: "8px",
            maxWidth: "800px",
            width: "100%",
          }}
          contentScroll
        >
          <Tab
            dontUsePaths
            items={[ownerTab("basic", <Basic userData={doc} />)]}
            align={"flex-start"}
          />
        </Popup>
      )}
      {addPopupActive && (
        <Add
          academyId={academyId}
          setPopupActive={setAddPopupActive}
          addUserList={addUserList}
        />
      )}
    </>
  );
};

export default User;
