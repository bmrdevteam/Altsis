/**
 * @file Academy Pid Page Tab Item - Season
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 *
 * @todo create sesons tab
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
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { copyClipBoard } from "functions/functions";

// components
import Table from "components/tableV2/Table";
import Tab from "components/tab/Tab";
import Popup from "components/popup/Popup";

// tab elements
import Basic from "./tab/Basic";
import User from "./tab/User";
import Classroom from "./tab/Classroom";
import Subjects from "./tab/Subject";
// import Permission from "./tab/Permission"; deprecated
import Form from "./tab/Form";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

// functions
import { objectDownloadAsJson } from "functions/functions";
import { seasonFileOf } from "utils/seasonFile";

type Props = {};

const Season = (props: Props) => {
  const { AcademyAPI } = useAPIv2();
  const [isLoading, setIsLoading] = useState(true);
  const { pid: academyId = "" } = useParams<"pid">();
  const { school } = useParams<"school">();

  /* document list */
  const [documentList, setDocumentList] = useState<any>();
  const [doc, setDoc] = useState<any>();

  /* popup activation */
  const [editPopupActive, setEditPopupActive] = useState(false);

  async function getDocumentList() {
    const { documents } = await AcademyAPI.RAcademyDocuments({
      params: { academyId, docType: "seasons" },
      query: school ? { school } : undefined,
    });
    return documents;
  }

  async function getDocument(id: string) {
    const { document } = await AcademyAPI.RAcademyDocument({
      params: { academyId, docType: "seasons", docId: id },
    });
    return document;
  }

  useEffect(() => {
    if (isLoading) {
      getDocumentList()
        .then((res) => {
          setDocumentList(res);
        })
        .then(() => setIsLoading(false))
        .catch(ALERT_ERROR);
    }
    return () => {};
  }, [isLoading]);

  return (
    <div style={{ marginTop: "24px" }}>
      <Table
        type="object-array"
        control
        defaultPageBy={50}
        data={!isLoading ? documentList : undefined}
        header={[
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
            text: i18n.t("owner:col.year"),
            key: "year",
            card: "sub",
            type: "text",
          },
          {
            text: i18n.t("owner:col.term"),
            key: "term",
            card: "title",
            type: "text",
          },
          {
            text: i18n.t("owner:col.start"),
            key: "period.start",
            textAlign: "center",
            type: "text",
            width: "120px",
          },
          {
            text: i18n.t("owner:col.end"),
            key: "period.end",
            type: "text",
            textAlign: "center",
            width: "120px",
          },
          {
            text: i18n.t("owner:col.status"),
            key: "isActivated",
            card: "badge",
            width: "120px",
            type: "status",
            status: {
              false: { text: i18n.t("owner:state.deactivated"), color: "red", usual: true },
              true: { text: i18n.t("owner:state.activated"), color: "green" },
            },
            textAlign: "center",
          },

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
          {
            type: "button",
            key: "json",
            card: "action",
            text: i18n.t("owner:col.download"),
            onClick: (e: any) => {
              getDocument(e._id).then((res) => {
                objectDownloadAsJson(seasonFileOf(res));
              });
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
      {doc && editPopupActive && (
        <Popup
          closeBtn
          title={`${doc.schoolName}(${doc.schoolId}) / ${doc.year} ${doc.term}`}
          setState={setEditPopupActive}
          style={{
            maxWidth: "800px",
            width: "100%",
          }}
          contentScroll
          steady
        >
          <Tab
            dontUsePaths
            items={[
              ownerTab("basic", <Basic seasonData={doc} />),
              ownerTab("users", <User season={doc._id} />),
              ownerTab("subjects", <Subjects seasonData={doc} />),
              ownerTab("classrooms", <Classroom seasonData={doc} />),
              ownerTab("forms", <Form seasonData={doc} />),
            ]}
            align={"flex-start"}
          />
        </Popup>
      )}
    </div>
  );
};

export default Season;
