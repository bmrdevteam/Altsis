/**
 * @file Academy Pid Page Tab Item - Registration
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
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
// hooks
import { copyClipBoard } from "functions/functions";

// components
import Table from "components/tableV2/Table";
import Tab from "components/tab/Tab";
import Popup from "components/popup/Popup";

// tab elements
import Basic from "./tab/Basic";
import useAPIv2 from "hooks/useAPIv2";

type Props = {};

const Registration = (props: Props) => {
  const { AcademyAPI } = useAPIv2();
  const { pid: academyId = "" } = useParams<"pid">();

  /* document list */
  const [documentList, setDocumentList] = useState<any>();
  const [doc, setDoc] = useState<any>();

  /* popup activation */
  const [editPopupActive, setEditPopupActive] = useState(false);

  async function getDocumentList() {
    const { documents } = await AcademyAPI.RAcademyDocuments({
      params: { academyId, docType: "registrations" },
    });
    return documents;
  }

  async function getDocument(id: string) {
    const { document } = await AcademyAPI.RAcademyDocument({
      params: { academyId, docType: "registrations", docId: id },
    });
    return document;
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
    <div style={{ marginTop: "24px" }}>
      <Table
        type="object-array"
        control
        defaultPageBy={50}
        data={documentList || []}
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
            text: i18n.t("owner:col.schoolId"),
            key: "schoolId",
            type: "text",
          },
          {
            text: i18n.t("owner:col.schoolName"),
            key: "schoolName",
            type: "text",
          },
          {
            text: i18n.t("owner:col.year"),
            key: "year",
            type: "text",
          },
          {
            text: i18n.t("owner:col.term"),
            key: "term",
            type: "text",
          },
          {
            text: "ID",
            key: "userId",
            type: "text",
            textAlign: "center",
            whiteSpace: "pre",
          },
          {
            text: i18n.t("owner:col.name"),
            key: "userName",
            type: "text",
            textAlign: "center",
            whiteSpace: "pre",
          },
          {
            text: i18n.t("owner:col.grade"),
            key: "grade",
            type: "text",
            textAlign: "center",
            whiteSpace: "pre",
          },

          {
            text: i18n.t("owner:col.detail"),
            key: "detail",
            type: "button",
            onClick: (e: any) => {
              getDocument(e._id).then((res) => {
                setDoc(res);
                setEditPopupActive(true);
              });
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
      {editPopupActive && (
        <Popup
          closeBtn
          title="Edit Document"
          setState={setEditPopupActive}
          style={{ maxWidth: "1000px", width: "100%" }}
          contentScroll
        >
          <Tab
            dontUsePaths
            items={[ownerTab("basic", <Basic academyId={academyId} registrationData={doc} />)]}
            align={"flex-start"}
          />
        </Popup>
      )}
    </div>
  );
};

export default Registration;
