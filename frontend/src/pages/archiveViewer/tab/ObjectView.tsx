import i18n from "i18n";
import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import { autoGrow } from "utils/autoGrow";
import style from "style/pages/archive.module.scss";
import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";

import Loading from "components/loading/Loading";
import Popup from "components/popup/Popup";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";

import _ from "lodash";
import useLeaveGuard from "hooks/useLeaveGuard";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import {
  ArchiveBulkLockBanner,
  useArchiveBulkLockStatus,
} from "pages/archive/useArchiveBulkLock";
import { diffObject } from "pages/archive/archiveChanges";
import useArchiveSave from "pages/archive/useArchiveSave";

type Props = {
  editable?: boolean;
  /** 볼 학생의 등록 _id. 없으면 내 등록(본인 기록). 학부모가 자녀 기록을 볼 때 넘긴다 */
  registrationId?: string;
};

const One = (props: Props) => {
  const { ArchiveAPI, FileAPI } = useAPIv2();
  const { pid } = useParams(); // archive label ex) 인적 사항

  const { currentSchool, currentRegistration } = useAuth();
  const registrationId = props.registrationId ?? currentRegistration?._id;
  const bulkStatus = useArchiveBulkLockStatus(currentSchool?._id, pid);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [archiveId, setArchiveId] = useState<string>("");
  const [archiveData, setArchiveData] = useState<any>({});
  const archiveDataRef = useRef<any>({});
  const initialArchiveDataRef = useRef<any>({});

  const [refresh, setRefresh] = useState<boolean>(false);

  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [isUpdatePopupActive, setIsUpdatePopupActive] =
    useState<boolean>(false);
  const [updatingRatio, setUpdatingRatio] = useState<number>(0);
  const [updatingLogs, setUpdatingLogs] = useState<string[]>([]);
  const [hasChanges, setHasChanges] = useState<boolean>(false);
  const archiveSave = useArchiveSave(pid ?? "");
  const changes = () =>
    diffObject(initialArchiveDataRef.current, archiveDataRef.current, formArchive().fields);
  useLeaveGuard(() => !!props.editable && !!changes()); // 저장 전에 떠나면 묻는다(#2547)

  const fileInput: { [key: string]: any } = {};

  useEffect(() => {
    if (isLoading && currentRegistration && pid) {
      ArchiveAPI.RArchiveByRegistration({
        query: { registration: registrationId, label: pid },
      })
        .then(({ archive }) => {
          setArchiveId(archive._id);
          setArchiveData(archive.data[pid]);
          archiveDataRef.current = archive.data[pid] ?? {};
          initialArchiveDataRef.current = JSON.parse(
            JSON.stringify(archive.data[pid] ?? {})
          );
          setHasChanges(false);
        })
        .then(() => { setIsLoading(false); })
        .catch((err) => { ALERT_ERROR(err); });
    }
  }, [isLoading]);

  useEffect(() => {
    if (refresh) setRefresh(false);
  }, [refresh]);

  function formArchive() {
    return (
      currentSchool.formArchive?.filter((val: any) => {
        return val.label === pid;
      })[0] ?? { fields: [] }
    );
  }

  const checkForChanges = () => setHasChanges(!!changes());

  /** 바뀐 칸만 저장하고, 다른 사람의 글까지 합쳐진 값으로 바꾼다. 저장하지 못했으면 쓰던 글을 그대로 둔다. */
  const updateArchive = async () => {
    setUpdatingRatio(0);
    const changed = changes();
    const saved = changed
      ? await archiveSave.saveOne({
          archiveId,
          registration: registrationId ?? "",
          changes: changed,
        })
      : { data: archiveDataRef.current };
    if (saved) {
      const data = saved.data ?? {};
      setArchiveData(data);
      archiveDataRef.current = data;
      initialArchiveDataRef.current = JSON.parse(JSON.stringify(data));
      setUpdatingRatio(1);
      setRefresh(true);
    }
    checkForChanges();
    setUpdatingLogs(saved ? [] : [i18n.t("pages:archive.saveFailed")]);
  };

  /** 올린 파일을 칸에 넣고 바로 저장한다. 올리지 못했으면(형식·크기) 있던 파일을 그대로 둔다. */
  const saveUploadedFile = (label: string, file: any) => {
    if (!file) return;
    archiveDataRef.current[label] = file;
    setIsUpdating(true);
  };

  useEffect(() => {
    if (isUpdating && pid) {
      setIsUpdatePopupActive(true);
      updateArchive().then(() => { setIsUpdating(false); });
    }
  }, [isUpdating]);

  const correntFormFileImage = /(jpeg|jpg|webp|png)$/;
  const correctFormFile =
    /(pdf|hwp|octet-stream|zip|sheet|document|pptx|jpeg|jpg|webp|png)$/;

  const handleFileImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (!e.target.files[0].type.match(correntFormFileImage)) {
      alert(i18n.t("pages:archive.badFileType"));
      return;
    }
    if (e.target.files[0].size > 5 * 1024 * 1024) {
      alert(i18n.t("pages:archive.fileTooBig"));
      return;
    }

    const formData = new FormData();
    formData.append("file", e.target.files[0]);
    return await FileAPI.CUploadFileArchive({ data: formData })
      .then((res) => {
        return res;
      })
      .catch((err) => {
        ALERT_ERROR(err);
      });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (!e.target.files[0].type.match(correctFormFile)) {
      alert(i18n.t("pages:archive.badFileType"));
      return;
    }
    if (e.target.files[0].size > 5 * 1024 * 1024) {
      alert(i18n.t("pages:archive.fileTooBig"));
      return;
    }

    const formData = new FormData();
    formData.append("file", e.target.files[0]);
    return await FileAPI.CUploadFileArchive({ data: formData })
      .then((res) => {
        return res;
      })
      .catch((err) => {
        ALERT_ERROR(err);
      });
  };

  const fieldInput = (label: string, index: number) => (
      <div className={style.field} key={index}>
        <div className={style.label}>{label}</div>
        <textarea
          defaultValue={archiveData?.[label] || ""}
          className={style.input}
          rows={1} ref={autoGrow}
          disabled={!props.editable}
          onChange={
            props.editable
              ? (e: any) => {
                  autoGrow(e.target); archiveDataRef.current[label] = e.target.value;
                  checkForChanges();
                }
              : undefined
          }
        />
      </div>
  );

  const fieldFile = (label: string, index: number) => {
    if (props.editable) {
      var inputElem = document.createElement("input");
      inputElem.type = "file";
      inputElem.value = "";
      fileInput[label] = React.createRef();
      fileInput[label].current = inputElem;
    }

    /* if file is uploaded */
    if (archiveData?.[label]?.preSignedUrl) {
      return (
        <div className={style.field} key={index}>
          <div className={style.label}>{label}</div>
          <div
            style={{
              marginLeft: "24px",
              marginRight: "24px",
              display: "flex",
              flex: "auto",
            }}
          >
            <div
              style={{
                flex: "auto",
                display: "flex",
                alignItems: "center",
                flexDirection: "column",
                margin: "12px",
              }}
            >
              <span
                style={{
                  color: "gray",
                  textDecorationLine: "underline",
                  cursor: "pointer",
                }}
                onClick={async () => {
                  try {
                    const { preSignedUrl } = await FileAPI.RSignedUrlArchive({
                      query: {
                        key: archiveData?.[label]?.key,
                        archive: archiveId,
                        label: pid ?? "",
                        fieldLabel: label,
                        fileName: archiveData?.[label]?.originalName,
                      },
                    });

                    const anchor = document.createElement("a");
                    anchor.href = preSignedUrl;
                    anchor.download = archiveData?.originalName;

                    anchor.click();
                  } catch (err) {
                    alert("Failed to download file; URL is expired");
                  }
                }}
              >
                {archiveData?.[label]?.originalName || "untitled"}
              </span>
            </div>
            {props.editable && (
              <div
                style={{
                  flex: "auto",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "12px",
                  marginTop: "12px",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <React.Fragment>
                  <Button
                    type={"ghost"}
                    style={{
                      backgroundColor: "rgba(33,37,41,.64)",
                      color: "white",
                      border: "none",
                    }}
                    onClick={() => {
                      fileInput[label].current.click();
                    }}
                  >
                    {i18n.t("pages:archive.change")}
                  </Button>
                  <input
                    type="file"
                    ref={fileInput[label]}
                    style={{ display: "none" }}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      handleFileChange(e).then((res) => saveUploadedFile(label, res));
                    }}
                  />
                </React.Fragment>
                <Button
                  type={"ghost"}
                  style={{
                    backgroundColor: "rgba(33,37,41,.64)",
                    color: "white",
                    border: "none",
                  }}
                  onClick={() => {
                    archiveDataRef.current[label] = undefined;
                    setIsUpdating(true);
                  }}
                >
                  {i18n.t("pages:archive.delete")}
                </Button>
              </div>
            )}
          </div>
        </div>
      );
    }
    /* if file is not uploaded */
    return (
      <div className={style.field} key={index}>
        <div className={style.label}>{label}</div>
        <div
          style={{
            marginLeft: "24px",
            marginRight: "24px",
            display: "flex",
            flex: "auto",
          }}
        >
          <div
            style={{
              flex: "auto",
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
              marginTop: "12px",
              marginBottom: "12px",
            }}
          >
            {props.editable && (
              <React.Fragment>
                <Button
                  type={"ghost"}
                  style={{
                    backgroundColor: "rgba(33,37,41,.64)",
                    color: "white",
                    border: "none",
                  }}
                  onClick={() => {
                    fileInput[label].current.click();
                  }}
                >
                  {i18n.t("pages:archive.upload")}
                </Button>
                <input
                  type="file"
                  ref={fileInput[label]}
                  style={{ display: "none" }}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    handleFileChange(e).then((res) => saveUploadedFile(label, res));
                  }}
                />
              </React.Fragment>
            )}
          </div>
        </div>
      </div>
    );
  };

  const fieldFileImage = (label: string, index: number) => {
    if (props.editable) {
      var inputElem = document.createElement("input");
      inputElem.type = "file";
      inputElem.value = "";
      fileInput[label] = React.createRef();
      fileInput[label].current = inputElem;
    }

    /* if image is uploaded */
    if (archiveData?.[label]?.preSignedUrl) {
      return (
        <div className={style.field} key={index}>
          <div className={style.label}>{label}</div>
          <div
            style={{
              marginLeft: "24px",
              marginRight: "24px",
              display: "flex",
              flex: "auto",
            }}
          >
            <div
              style={{
                flex: "auto",
                display: "flex",
                alignItems: "center",
                flexDirection: "column",
                maxWidth: "240px",
                margin: "12px",
              }}
            >
              <img
                src={archiveData?.[label]?.preSignedUrl}
                onError={async (e) => {
                  e.currentTarget.onerror = null;
                  const { preSignedUrl, expiryDate } =
                    await FileAPI.RSignedUrlArchive({
                      query: {
                        key: archiveData?.[label]?.key,
                        archive: archiveId,
                        label: pid ?? "",
                        fieldLabel: label,
                        fileName: archiveData?.[label]?.originalName,
                      },
                    });

                  archiveData[label].preSignedUrl = preSignedUrl;
                  archiveData[label].expiryDate = expiryDate;

                  setRefresh(true);
                }}
                alt="profile"
              />

              <span
                style={{
                  color: "gray",
                  textDecorationLine: "underline",
                  cursor: "pointer",
                }}
                onClick={async () => {
                  try {
                    const { preSignedUrl } = await FileAPI.RSignedUrlArchive({
                      query: {
                        key: archiveData?.[label]?.key,
                        archive: archiveId,
                        label: pid ?? "",
                        fieldLabel: label,
                        fileName: archiveData?.[label]?.originalName,
                      },
                    });

                    const anchor = document.createElement("a");
                    anchor.href = preSignedUrl;
                    anchor.download = archiveData[label]?.originalName;

                    anchor.click();
                  } catch (err) {
                    alert("Failed to download file; URL is expired");
                  }
                }}
              >
                {archiveData[label]?.originalName || "untitled"}
              </span>
            </div>
            {props.editable && (
              <div
                style={{
                  flex: "auto",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "12px",
                  marginTop: "12px",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <React.Fragment>
                  <Button
                    type={"ghost"}
                    style={{
                      backgroundColor: "rgba(33,37,41,.64)",
                      color: "white",
                      border: "none",
                    }}
                    onClick={() => {
                      fileInput[label].current.click();
                    }}
                  >
                    {i18n.t("pages:archive.change")}
                  </Button>
                  <input
                    type="file"
                    ref={fileInput[label]}
                    style={{ display: "none" }}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      handleFileImageChange(e).then((res) => saveUploadedFile(label, res));
                    }}
                  />
                </React.Fragment>
                <Button
                  type={"ghost"}
                  style={{
                    backgroundColor: "rgba(33,37,41,.64)",
                    color: "white",
                    border: "none",
                  }}
                  onClick={() => {
                    archiveDataRef.current[label] = undefined;
                    setIsUpdating(true);
                  }}
                >
                  {i18n.t("pages:archive.delete")}
                </Button>
              </div>
            )}
          </div>
        </div>
      );
    }
    /* if image is not uploaded */
    return (
      <div className={style.field} key={index}>
        <div className={style.label}>{label}</div>
        <div
          style={{
            marginLeft: "24px",
            marginRight: "24px",
            display: "flex",
            flex: "auto",
          }}
        >
          <div
            style={{
              flex: "auto",
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
              marginTop: "12px",
              marginBottom: "12px",
            }}
          >
            {props.editable && (
              <React.Fragment>
                <Button
                  type={"ghost"}
                  style={{
                    backgroundColor: "rgba(33,37,41,.64)",
                    color: "white",
                    border: "none",
                  }}
                  onClick={() => {
                    fileInput[label].current.click();
                  }}
                >
                  {i18n.t("pages:archive.upload")}
                </Button>
                <input
                  type="file"
                  ref={fileInput[label]}
                  style={{ display: "none" }}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    handleFileImageChange(e).then((res) => saveUploadedFile(label, res));
                  }}
                />
              </React.Fragment>
            )}
          </div>
        </div>
      </div>
    );
  };

  return !isLoading && !refresh ? (
    <>
      <ArchiveBulkLockBanner
        blocked={bulkStatus.blocked}
        holderName={bulkStatus.holderName}
      />
      {props.editable && hasChanges && (
        <Button
          type="solid"
          style={{
            marginTop: "24px",
            backgroundColor: "#2563eb",
            color: "white",
            fontWeight: 600,
            padding: "0 20px",
            boxShadow: "0 2px 8px rgba(37, 99, 235, 0.3)",
          }}
          onClick={() => {
            setIsUpdating(true);
          }}
        >
          {i18n.t("pages:archive.saveChanges")}
        </Button>
      )}
      <div className={style.content} style={{ paddingBottom: "24px" }}>
        <div>
          {formArchive().fields?.map((val: any, index: number) => {
            if (
              val.type === "input" ||
              val.type === "input-number" ||
              val.type === "select"
            ) {
              return fieldInput(val.label, index);
            }
            if (val.type === "file-image") {
              return fieldFileImage(val.label, index);
            }
            if (val.type === "file") {
              return fieldFile(val.label, index);
            }
          })}
        </div>
      </div>
      {isUpdatePopupActive && (
        <Popup setState={setIsUpdatePopupActive} contentScroll closeBtn>
          <div>
            <p>
              {isUpdating ? i18n.t("pages:archive.saving") : i18n.t("pages:archive.saved")}
            </p>
            <Progress
              value={updatingRatio ?? 0}
              style={{ margin: "12px 0px" }}
              showIconSuccess={!isUpdating && updatingLogs.length === 0}
              showIconError={!isUpdating && updatingLogs.length > 0}
            />
            {updatingLogs.length > 0 && (
              <Callout
                type="error"
                style={{ whiteSpace: "pre" }}
                title={i18n.t("pages:archive.unsaved")}
                description={updatingLogs.join("\n")}
              />
            )}
          </div>
        </Popup>
      )}
      {archiveSave.popup}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default One;
