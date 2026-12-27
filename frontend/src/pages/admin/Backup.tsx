/**
 * @file Academy Pid Page Tab Item - Backup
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
import React, { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
// hooks
import _ from "lodash";

// components
import Table from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import Loading from "components/loading/Loading";
import Select from "components/select/Select";
import Textarea from "components/textarea/Textarea";
import { DriveBackupDetail, DriveBackupStatus } from "components/driveBackup/DriveBackup";
import { useDriveBackupJob } from "components/driveBackup/useDriveBackup";
import { reasonText } from "components/drive/driveView";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAuth } from "contexts/authContext";

import style from "style/pages/admin/schools.module.scss";
import Skeleton from "components/skeleton/Skeleton";

type Props = {};

const Backup = (props: Props) => {
  const { AcademyAPI, FileAPI } = useAPIv2();
  const { currentUser } = useAuth();
  const { pid: tempId = "" } = useParams<"pid">();
  // const { pid : academyId = "" } = {pid : currentUser.academyId} ?? tempId;
  const academyId = currentUser.academyId || tempId;
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const { job: driveJob, refresh: refreshDriveJob } = useDriveBackupJob(academyId);

  /* document list */
  const [documentList, setDocumentList] = useState<any>();
  const [doc, setDoc] = useState<any>();

  /* popup activation */
  const [addPopupActive, setAddPopupActive] = useState(false);
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [restorePopupActive, setRestorePopupActive] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [editPopupActive, setEditPopupActive] = useState(false);

  const fileInput = React.useRef<any>();
  const [selectedFile, setSelectedFile] = useState<any>();
  const [dataToRestore, setDataToRestore] = useState<any[]>([]);
  const handleProfileUploadButtonClick = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (fileInput.current) fileInput.current.click();
  };
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (e.target.files[0].type !== "application/json") {
      alert(i18n.t("admin:backup.needJson"));
      return;
    }
    setSelectedFile(e.target.files[0]);
    var reader = new FileReader();
    reader.onload = function (e) {
      if (typeof e.target?.result === "string") {
        const data = JSON.parse(e.target.result);
        if (!Array.isArray(data)) {
          alert(
            i18n.t("admin:backup.needArray")
          );
          setSelectedFile(undefined);
        } else {
          setDataToRestore(data);
        }
      }
    };
    reader.readAsText(e.target.files[0]);
  };

  useEffect(() => {
    if (isLoading) {
      AcademyAPI.RAcademyBackupList({ params: { academyId } })
        .then(({ backupList }) => {
          setDocumentList(backupList);
        })
        .then(() => setIsLoading(false))
        .catch(() => {
          alert("failed to load data");
        });
    }
    return () => {};
  }, [isLoading]);

  const handleFileDownload = async (key: string, title: string) => {
    try {
      const { preSignedUrl } = await FileAPI.RSignedUrlBackup({
        query: { key, fileName: title },
      });

      const anchor = document.createElement("a");
      anchor.href = preSignedUrl;
      anchor.download = title;
      anchor.click();
    } catch (err) {}
  };

  const modelSelectRef = useRef<any[]>(["schools"]);

  return (
    <>
      <div className={style.section}>
        <div style={{ display: "flex", gap: "24px" }}>
          <div style={{ flex: "1 1 0" }}>
            <div className={style.title}>{i18n.t("admin:backup.title")}</div>
            <div className={style.description}>
              {currentUser !== undefined ? (
                `${currentUser.academyName} / ${currentUser.academyId}`
              ) : (
                <Skeleton height="22px" width="20%" />
              )}</div>
          </div>
        </div>
        <Button
          type={"ghost"}
          onClick={() => {
            modelSelectRef.current = ["schools"];
            setAddPopupActive(true);
          }}
          style={{
            borderRadius: "4px",
            height: "32px",
            boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
          }}
        >
          {i18n.t("admin:backup.backup")}
        </Button>
        <Button
          type={"ghost"}
          onClick={() => {
            modelSelectRef.current = [];
            setSelectedFile(null);
            setDataToRestore([]);
            const inputElem = document.createElement("input");
            inputElem.type = "file";
            inputElem.value = "";
            fileInput.current = inputElem;

            setRestorePopupActive(true);
          }}
          style={{
            borderRadius: "4px",
            height: "32px",
            boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
            marginTop: "12px",
          }}
        >
          {i18n.t("admin:backup.restore")}
        </Button>
        <DriveBackupStatus job={driveJob} />
        <div style={{ marginTop: "24px" }} />
        <Table
          type="object-array"
          control
          defaultPageBy={10}
          data={documentList || []}
          header={[
            {
              text: "No",
              type: "text",
              key: "tableRowIndex",
              width: "48px",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.title"),
              key: "title",
              type: "text",
              textAlign: "center",
              whiteSpace: "pre",
            },
            {
              text: i18n.t("admin:c.detail"),
              key: "detail",
              type: "button",
              onClick: (e: any) => {
                AcademyAPI.RAcademyBackup({
                  params: { academyId },
                  query: { title: e.title },
                }).then(({ backup }) => {
                  setDoc({ ...e, list: backup });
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
              text: i18n.t("admin:c.delete"),
              key: "remove",
              type: "button",
              onClick: (e: any) => {
                if (window.confirm(i18n.t("admin:backup.confirmDelete")) === true) {
                  AcademyAPI.DAcademyBackup({
                    params: { academyId },
                    query: { title: e.title },
                  })
                    .then(() => {
                      alert(SUCCESS_MESSAGE);
                      setIsLoading(true);
                    })
                    .catch((err) => {
                      ALERT_ERROR(err);
                    });
                }
              },
              width: "80px",
              textAlign: "center",
              btnStyle: {
                border: true,
                color: "red",
                padding: "4px",
                round: true,
              },
            },
          ]}
        />
      {addPopupActive && (
        <Popup
          setState={setAddPopupActive}
          style={{
            maxWidth: "480px",
            maxHeight: "600px",
            width: "100%",
          }}
          closeBtn
          title={i18n.t("admin:backup.backupTitle")}
          contentScroll
          footer={
            <Button
              disabled={isCreatingBackup}
              type={"ghost"}
              onClick={async () => {
                try {
                  setIsCreatingBackup(true);
                  const { drive } = await AcademyAPI.CAcademyBackup({
                    params: { academyId },
                    data: { models: modelSelectRef.current },
                  });
                  setIsCreatingBackup(false);
                  setAddPopupActive(false);
                  alert(drive && drive !== "started" ? reasonText(drive) : SUCCESS_MESSAGE);
                  refreshDriveJob();
                  setIsLoading(true);
                } catch (err: any) {
                  ALERT_ERROR(err);
                  setIsCreatingBackup(false);
                  setAddPopupActive(false);
                }
              }}
            >
              {i18n.t("admin:backup.backup")}
            </Button>
          }
        >
          {!isCreatingBackup ? (
            <div style={{ marginTop: "24px" }}>
              <Table
                // control
                type="object-array"
                data={[
                  { title: "schools", description: i18n.t("admin:c.school") },
                  { title: "users", description: i18n.t("admin:backup.desc.users") },
                  { title: "archives", description: i18n.t("admin:backup.desc.archives") },
                  { title: "seasons", description: i18n.t("admin:backup.desc.seasons") },
                  { title: "registrations", description: i18n.t("admin:backup.desc.registrations") },
                  { title: "syllabuses", description: i18n.t("admin:backup.desc.syllabuses") },
                  { title: "enrollments", description: i18n.t("admin:backup.desc.enrollments") },
                  { title: "forms", description: i18n.t("admin:backup.desc.forms") },
                  { title: "notifications", description: i18n.t("admin:backup.desc.notifications") },
                  { title: "drive", description: i18n.t("common:driveBackup.title") },
                ]}
                control
                defaultPageBy={10}
                onChange={(value: any[]) => {
                  modelSelectRef.current = _.filter(value, {
                    tableRowChecked: true,
                  });
                }}
                header={[
                  {
                    text: i18n.t("admin:c.select"),
                    key: "",
                    type: "checkbox",
                  },
                  {
                    text: i18n.t("admin:backup.model"),
                    key: "title",
                    type: "text",
                    textAlign: "center",
                  },
                  {
                    text: i18n.t("admin:backup.note"),
                    key: "description",
                    type: "text",
                    textAlign: "center",
                  },
                ]}
              />
            </div>
          ) : (
            <div style={{ marginTop: "24px" }}>
              <Loading text={i18n.t("admin:backup.creating")} />
              <div style={{ textAlign: "center", marginTop: "12px" }}>
                {i18n.t("admin:backup.slow")}
              </div>
            </div>
          )}
        </Popup>
      )}
      {restorePopupActive && (
        <Popup
          setState={setRestorePopupActive}
          style={{
            borderRadius: "8px",
            maxWidth: "480px",
            maxHeight: "600px",
            width: "100%",
          }}
          closeBtn
          title={i18n.t("admin:backup.restoreTitle")}
          contentScroll
          footer={
            <Button
              disabled={isRestoring}
              type={"ghost"}
              onClick={async () => {
                if (!selectedFile) {
                  alert(i18n.t("admin:backup.needFile"));
                } else {
                  try {
                    setIsRestoring(true);
                    await AcademyAPI.URestoreAcademy({
                      params: { academyId },
                      data: {
                        model: modelSelectRef.current[0],
                        documents: dataToRestore,
                      },
                    });
                    setIsRestoring(false);
                    setRestorePopupActive(false);
                    alert(SUCCESS_MESSAGE);
                  } catch (err) {
                    ALERT_ERROR(err);
                    setIsRestoring(false);
                    setRestorePopupActive(false);
                  }
                }
              }}
            >
              {i18n.t("admin:backup.restore")}
            </Button>
          }
        >
          {!isRestoring ? (
            <div style={{ marginTop: "24px" }}>
              <Select
                appearence="flat"
                label={i18n.t("admin:backup.chooseModel")}
                required
                setValue={(e: string) => (modelSelectRef.current = [e])}
                options={[
                  { text: i18n.t("admin:backup.option.schools"), value: "schools" },
                  { text: i18n.t("admin:backup.option.users"), value: "users" },
                  { text: i18n.t("admin:backup.option.archives"), value: "archives" },
                  { text: i18n.t("admin:backup.option.seasons"), value: "seasons" },
                  { text: i18n.t("admin:backup.option.registrations"), value: "registrations" },
                  { text: i18n.t("admin:backup.option.syllabuses"), value: "syllabuses" },
                  { text: i18n.t("admin:backup.option.enrollments"), value: "enrollments" },
                  { text: i18n.t("admin:backup.option.forms"), value: "forms" },
                  { text: i18n.t("admin:backup.option.notifications"), value: "notifications" },
                ]}
                defaultSelectedIndex={0}
              />
              <div style={{ display: "flex", gap: "24px", marginTop: "24px" }}>
                <React.Fragment>
                  <Button
                    type={"ghost"}
                    style={{
                      borderRadius: "4px",
                      height: "32px",
                      boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                      width: "120px",
                    }}
                    onClick={handleProfileUploadButtonClick}
                  >
                    {selectedFile ? i18n.t("admin:users.bulk.changeFile") : i18n.t("admin:users.bulk.chooseFile")}
                  </Button>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      color: "gray",
                    }}
                  >
                    {selectedFile
                      ? `${selectedFile.name} (${dataToRestore.length} documents)`
                      : i18n.t("admin:users.bulk.noFile")}
                  </div>

                  <input
                    type="file"
                    ref={fileInput}
                    style={{ display: "none" }}
                    onChange={(e: any) => {
                      handleFileChange(e);
                      e.target.value = "";
                    }}
                  />
                </React.Fragment>
              </div>
              <Textarea
                disabled
                defaultValue={
                  selectedFile
                    ? dataToRestore.length <= 10000
                      ? JSON.stringify(dataToRestore, null, "\t")
                      : JSON.stringify(dataToRestore[0], null, "\t") + "....."
                    : ""
                }
                rows={15}
                style={{ marginTop: "12px" }}
              />
            </div>
          ) : (
            <div style={{ marginTop: "24px" }}>
              <Loading text={i18n.t("admin:backup.restoring")} />
              <div style={{ textAlign: "center", marginTop: "12px" }}>
                {i18n.t("admin:backup.slow")}
              </div>
            </div>
          )}
        </Popup>
      )}
      {editPopupActive && (
        <Popup
          closeBtn
          title={`${doc.title}`}
          setState={setEditPopupActive}
          style={{
            maxWidth: "800px",
            width: "100%",
          }}
          contentScroll
        >
          <Table
            type="object-array"
            control
            defaultPageBy={10}
            data={doc.list || []}
            header={[
              {
                text: "No",
                type: "text",
                key: "tableRowIndex",
                width: "48px",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:c.title"),
                key: "title",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:backup.size"),
                key: "size",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("admin:backup.download"),
                key: "download",
                type: "button",
                onClick: (e: any) => {
                  handleFileDownload(e.key, e.title);
                },
                width: "120px",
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
          <DriveBackupDetail
            academyId={academyId}
            title={doc.title}
            onStarted={() => {
              setEditPopupActive(false);
              refreshDriveJob();
            }}
          />
        </Popup>
      )}
      </div>
    </>
  );
};

export default Backup;
