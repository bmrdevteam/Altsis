import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import React, { useRef, useEffect, useMemo, useState } from "react";
import { autoGrow } from "utils/autoGrow";
import useLeaveGuard from "hooks/useLeaveGuard";
import { keepUnsavedEdits } from "../keepUnsavedEdits";
import style from "style/pages/archive.module.scss";

import Loading from "components/loading/Loading";
import Popup from "components/popup/Popup";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";
import _ from "lodash";

import ExcelPopup from "./ExcelPopup";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterArchive from "hooks/useRegisterAlterArchive";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import {
  ARCHIVE_NAME_COLUMN_KEY,
  matchesArchiveKeyword,
} from "../useArchiveListFilter";
import {
  ArchiveBulkLockBanner,
  useArchiveBulkLockStatus,
  useArchiveExcelBulkLock,
} from "../useArchiveBulkLock";
import { canEditArchiveItem } from "../archiveColumns";

type Props = {
  pid: string;
  registrationList: any[];
  keyword?: string;
  visibleKeys?: Set<string>;
  fieldLabels?: string[];
};

const ObjectView = (props: Props) => {
  const { ArchiveAPI, FileAPI } = useAPIv2();

  const { currentSchool, currentUser } = useAuth();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [archiveList, setArchiveList] = useState<any[]>([]);
  const archiveListRef = useRef<any>([]);

  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [isUpdatePopupActive, setIsUpdatePopupActive] =
    useState<boolean>(false);
  const [updatingRatio, setUpdatingRatio] = useState<number>(0);
  const [updatingLogs, setUpdatingLogs] = useState<string[]>([]);

  const [isExcelPopupActive, setIsExcelPopupActive] = useState<boolean>(false);
  const [excelOpening, setExcelOpening] = useState(false);
  const [hasChanges, setHasChanges] = useState<boolean>(false);
  const bulkStatus = useArchiveBulkLockStatus(currentSchool?._id, props.pid);
  const excelLock = useArchiveExcelBulkLock(
    currentSchool?._id,
    props.pid,
    () => {
      setIsExcelPopupActive(false);
    }
  );
  const [changedCount, setChangedCount] = useState<number>(0);
  const initialArchiveListRef = useRef<any[]>([]);

  const fileInput: {
    [key: string]: any;
  } = {};

  const [refresh, setRefresh] = useState<boolean>(false);

  const findArchiveList = async () => {
    if (!props.pid || props.pid === "") return [];

    try {
      const rawArchiveList = (
        await Promise.all(
          props.registrationList.map(async (reg) =>
            ArchiveAPI.RArchiveByRegistration({
              query: { registration: reg._id, label: props.pid },
            })
          )
        )
      ).map(({ archive }) => archive);

      const archiveList = [];
      for (let i = 0; i < rawArchiveList.length; i++) {
        archiveList.push({
          ...(rawArchiveList[i].data[props.pid]
            ? rawArchiveList[i].data[props.pid]
            : {}),
          registration: props.registrationList[i]._id,
          user: props.registrationList[i].user,
          userId: props.registrationList[i].userId,
          userName: props.registrationList[i].userName,
          grade: props.registrationList[i].grade,
          _id: rawArchiveList[i]._id,
        });
      }
      return archiveList;
    } catch (err: any) {
      ALERT_ERROR(err);
      return [];
    }
  };

  useEffect(() => {
    if (!isLoading) {
      setIsLoading(true);
    }
  }, [props.registrationList, props.pid]);

  useEffect(() => {
    if (isLoading && props.pid) {
      findArchiveList()
        .then((loaded) => {
          // 같은 기록을 다시 읽으면 저장하지 않은 고침을 남긴다(#2547)
          const samePid = loadedPidRef.current === props.pid;
          const kept = samePid ? keepUnsavedEdits(loaded, archiveListRef.current, initialArchiveListRef.current, (r) => String(r.registration)) : { rows: loaded, initial: JSON.parse(JSON.stringify(loaded)) };
          loadedPidRef.current = props.pid;
          setArchiveList(kept.rows);
          archiveListRef.current = kept.rows;
          initialArchiveListRef.current = kept.initial;
          checkForChanges();
        })
        .then(() => setIsLoading(false));
    }
  }, [isLoading]);
  const loadedPidRef = useRef<string>("");
  useLeaveGuard(() => !_.isEqual(archiveListRef.current, initialArchiveListRef.current));

  // Alter가 확인 카드로 학생 기록을 저장하면 다시 읽는다. 고치던 칸이 있으면 덮지 않는다(저장할 때 다시 읽힌다).
  useEffect(
    () =>
      onAlterRefresh("archives", () => {
        if (_.isEqual(archiveListRef.current, initialArchiveListRef.current)) {
          setIsLoading(true);
        }
      }),
    []
  );

  const checkForChanges = () => {
    let count = 0;
    for (let i = 0; i < archiveListRef.current.length; i++) {
      if (!_.isEqual(archiveListRef.current[i], initialArchiveListRef.current[i])) {
        count++;
      }
    }
    setChangedCount(count);
    setHasChanges(count > 0);
  };

  useEffect(() => {
    if (isUpdating && props.pid) {
      setIsUpdatePopupActive(true);
      updateArchives()
        .then((archiveList) => {
          setArchiveList(archiveList);
          archiveListRef.current = archiveList;
          initialArchiveListRef.current = JSON.parse(JSON.stringify(archiveList));
          setHasChanges(false);
          setRefresh(true);
        })
        .then(() => { setIsUpdating(false); })
        .finally(() => { void excelLock.finishSave(); });
    }
  }, [isUpdating]);

  useEffect(() => {
    if (refresh) setRefresh(false);
  }, [refresh]);

  function formArchive() {
    return (
      currentSchool.formArchive?.filter((val: any) => {
        return val.label === props.pid;
      })[0] ?? { fields: [] }
    );
  }

  const formArchiveItem = formArchive();
  // 교사 「보기만」 권한이면 입력 칸과 파일 단추를 모두 막는다(아래 fieldset).
  const canEditItem = canEditArchiveItem(formArchiveItem, isSchoolManager(currentUser, currentSchool?._id));
  const canEditArchive =
    !isLoading && !!props.pid && archiveList.length > 0 && canEditItem;

  const fieldLabels = props.fieldLabels ?? [];
  const displayedArchives = useMemo(() => {
    const q = (props.keyword ?? "").trim().toLowerCase();
    return archiveList
      .map((archive, aIdx) => ({ archive, aIdx }))
      .filter(({ archive }) => matchesArchiveKeyword(archive, q, fieldLabels));
  }, [archiveList, props.keyword, fieldLabels]);

  useRegisterAlterArchive({
    enabled: canEditArchive && !bulkStatus.blocked,
    archiveLabel: props.pid || "",
    formArchiveFields: formArchiveItem.fields || [],
    getArchiveList: () => archiveListRef.current || [],
    setArchiveList: (next) => {
      archiveListRef.current = next;
      setArchiveList(next);
      checkForChanges();
    },
    onApplied: () => setRefresh(true),
  });

  const updateArchives = async () => {
    setUpdatingRatio(0);

    const updatingLogs: string[] = [];

    // Find indices of changed students only
    const changedIndices: number[] = [];
    for (let i = 0; i < archiveListRef.current.length; i++) {
      if (!_.isEqual(archiveListRef.current[i], initialArchiveListRef.current[i])) {
        changedIndices.push(i);
      }
    }

    setChangedCount(changedIndices.length);
    let processed = 0;
    for (let i = 0; i < archiveListRef.current.length; i++) {
      // Skip unchanged students
      if (!changedIndices.includes(i)) {
        continue;
      }

      try {
        const data: { [key: string]: string | number } = {};

        for (let field of formArchive().fields ?? []) {
          data[field.label] = archiveListRef.current[i][field.label];
        }

        await ArchiveAPI.UArchiveByRegistration({
          params: { _id: archiveListRef.current[i]._id },
          data: {
            label: props.pid ?? "",
            data,
            registration: archiveListRef.current[i].registration,
          },
        });
      } catch (err) {
        const code = (err as { response?: { data?: { message?: string } } })
          ?.response?.data?.message;
        updatingLogs.push(
          `${archiveListRef.current[i].userName} (${archiveListRef.current[i].grade}/${archiveListRef.current[i].userId})`
        );
        if (code === "ARCHIVE_BULK_LOCK_HELD") {
          ALERT_ERROR(err);
          break;
        }
      } finally {
        processed++;
        setUpdatingRatio(changedIndices.length > 0 ? processed / changedIndices.length : 1);
      }
    }

    setUpdatingLogs([...updatingLogs]);
    return [...archiveListRef.current];
  };

  const fieldInput = (aIdx: number, label: string, index: number) => (
      <div className={style.field} key={index}>
        <div className={style.label}>{label}</div>
        <textarea
          defaultValue={archiveListRef.current[aIdx]?.[label] || ""}
          className={style.input}
          rows={1} ref={autoGrow}
          onChange={(e: any) => {
            autoGrow(e.target); archiveListRef.current[aIdx][label] = e.target.value;
            checkForChanges();
          }}
        />
      </div>
  );

  const correntFormFileImage = /(jpeg|jpg|webp|png)$/;
  const correctFormFile =
    /(pdf|hwp|octet-stream|zip|sheet|document|pptx|jpeg|jpg|webp|png)$/;

  const handleFileImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (!e.target.files[0].type.match(correntFormFileImage)) {
      alert("지원되지 않는 파일 형식입니다.");
      return;
    }
    if (e.target.files[0].size > 5 * 1024 * 1024) {
      alert("크기가 5MB 이하인 파일만 등록할 수 있습니다.");
      return;
    }

    const formData = new FormData();
    formData.append("file", e.target.files[0]);
    return await FileAPI.CUploadFileArchive({ data: formData })
      .then((res) => { return res; })
      .catch((err) => { ALERT_ERROR(err); });
  };
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (!e.target.files[0].type.match(correctFormFile)) {
      alert("지원되지 않는 파일 형식입니다.");
      return;
    }
    if (e.target.files[0].size > 5 * 1024 * 1024) {
      alert("크기가 5MB 이하인 파일만 등록할 수 있습니다.");
      return;
    }

    const formData = new FormData();
    formData.append("file", e.target.files[0]);
    return await FileAPI.CUploadFileArchive({ data: formData })
      .then((res) => { return res; })
      .catch((err) => { ALERT_ERROR(err); });
  };

  const fieldFileImage = (aIdx: number, label: string, index: number) => {
    var inputElem = document.createElement("input");
    inputElem.type = "file";
    inputElem.value = "";

    fileInput[`${aIdx}-${label}`] = React.createRef();
    fileInput[`${aIdx}-${label}`].current = inputElem;

    /* if image is uploaded */
    if (archiveListRef.current[aIdx]?.[label]?.preSignedUrl) {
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
                src={archiveListRef.current[aIdx]?.[label]?.preSignedUrl}
                onError={async (e) => {
                  e.currentTarget.onerror = null;
                  const { preSignedUrl, expiryDate } =
                    await FileAPI.RSignedUrlArchive({
                      query: {
                        key: archiveListRef.current[aIdx]?.[label]?.key,
                        archive: archiveListRef.current[aIdx]?._id,
                        label: props.pid ?? "",
                        fieldLabel: label,
                        fileName:
                          archiveListRef.current[aIdx]?.[label]?.originalName,
                      },
                    });

                  archiveListRef.current[aIdx][label].preSignedUrl =
                    preSignedUrl;

                  archiveListRef.current[aIdx][label].expiryDate = expiryDate;

                  updateArchives();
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
                        key: archiveListRef.current[aIdx]?.[label]?.key,
                        archive: archiveListRef.current[aIdx]?._id,
                        label: props.pid ?? "",
                        fieldLabel: label,
                        fileName:
                          archiveListRef.current[aIdx]?.[label]?.originalName,
                      },
                    });

                    const anchor = document.createElement("a");
                    anchor.href = preSignedUrl;
                    anchor.download =
                      archiveListRef.current[aIdx]?.originalName;

                    anchor.click();
                  } catch (err) {
                    alert("Failed to download file; URL is expired");
                  }
                }}
              >
                {archiveListRef.current[aIdx][label]?.originalName ||
                  "untitled"}
              </span>
            </div>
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
                    fileInput[`${aIdx}-${label}`].current.click();
                  }}
                >
                  변경
                </Button>
                <input
                  className={`fileInput-${aIdx}-${label}`}
                  type="file"
                  ref={fileInput[`${aIdx}-${label}`]}
                  style={{ display: "none" }}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    handleFileImageChange(e).then((res) => {
                      archiveListRef.current[aIdx][label] = res;
                      updateArchives();
                    });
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
                  archiveListRef.current[aIdx][label] = undefined;
                  updateArchives();
                }}
              >
                삭제
              </Button>
            </div>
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
            <React.Fragment>
              <Button
                type={"ghost"}
                style={{
                  backgroundColor: "rgba(33,37,41,.64)",
                  color: "white",
                  border: "none",
                }}
                onClick={() => {
                  fileInput[`${aIdx}-${label}`].current.click();
                }}
              >
                업로드
              </Button>
              <input
                className={`fileInput-${aIdx}-${label}`}
                type="file"
                ref={fileInput[`${aIdx}-${label}`]}
                style={{ display: "none" }}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  handleFileImageChange(e).then((res) => {
                    archiveListRef.current[aIdx][label] = res;
                    updateArchives();
                  });
                }}
              />
            </React.Fragment>
          </div>
        </div>
      </div>
    );
  };

  const fieldFile = (aIdx: number, label: string, index: number) => {
    var inputElem = document.createElement("input");
    inputElem.type = "file";
    inputElem.value = "";

    fileInput[`${aIdx}-${label}`] = React.createRef();
    fileInput[`${aIdx}-${label}`].current = inputElem;

    /* if file is uploaded */
    if (archiveListRef.current[aIdx]?.[label]?.preSignedUrl) {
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
              <span
                style={{
                  color: "gray",
                  textDecorationLine: "underline",
                  cursor: "pointer",
                }}
                onClick={async () => {
                  try {
                    const { preSignedUrl, expiryDate } =
                      await await FileAPI.RSignedUrlArchive({
                        query: {
                          key: archiveListRef.current[aIdx]?.[label]?.key,
                          archive: archiveListRef.current[aIdx]?._id,
                          label: props.pid ?? "",
                          fieldLabel: label,
                          fileName:
                            archiveListRef.current[aIdx]?.[label]?.originalName,
                        },
                      });

                    const anchor = document.createElement("a");
                    anchor.href = preSignedUrl;
                    anchor.download =
                      archiveListRef.current[aIdx]?.originalName;

                    anchor.click();
                  } catch (err) {
                    alert("Failed to download file; URL is expired");
                  }
                }}
              >
                {archiveListRef.current[aIdx]?.[label]?.originalName ||
                  "untitled"}
              </span>
            </div>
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
                    fileInput[`${aIdx}-${label}`].current.click();
                  }}
                >
                  변경
                </Button>
                <input
                  className={`fileInput-${aIdx}-${label}`}
                  type="file"
                  ref={fileInput[`${aIdx}-${label}`]}
                  style={{ display: "none" }}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    handleFileChange(e).then((res) => {
                      archiveListRef.current[aIdx][label] = res;
                      updateArchives();
                    });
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
                  archiveListRef.current[aIdx][label] = undefined;
                  updateArchives();
                }}
              >
                삭제
              </Button>
            </div>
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
            <React.Fragment>
              <Button
                type={"ghost"}
                style={{
                  backgroundColor: "rgba(33,37,41,.64)",
                  color: "white",
                  border: "none",
                }}
                onClick={() => {
                  fileInput[`${aIdx}-${label}`].current.click();
                }}
              >
                업로드
              </Button>
              <input
                className={`fileInput-${aIdx}-${label}`}
                type="file"
                ref={fileInput[`${aIdx}-${label}`]}
                style={{ display: "none" }}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  handleFileChange(e).then((res) => {
                    archiveListRef.current[aIdx][label] = res;
                    updateArchives();
                  });
                }}
              />
            </React.Fragment>
          </div>
        </div>
      </div>
    );
  };

  const canExcelBulk =
    archiveList.length !== 0 &&
    isSchoolManager(currentUser, currentSchool?._id) &&
    formArchive().authManager === "viewAndEdit";

  const openExcelBulk = async () => {
    if (excelOpening || isExcelPopupActive || !currentSchool?._id || !props.pid) {
      return;
    }
    setExcelOpening(true);
    try {
      await excelLock.acquire();
      const list = await findArchiveList();
      if (!list || list.length === 0) {
        await excelLock.onPopupClosed();
        return;
      }
      setArchiveList(list);
      archiveListRef.current = list;
      initialArchiveListRef.current = JSON.parse(JSON.stringify(list));
      setHasChanges(false);
      setIsExcelPopupActive(true);
    } catch (err) {
      ALERT_ERROR(err);
      await excelLock.onPopupClosed();
    } finally {
      setExcelOpening(false);
    }
  };

  return !isLoading && !refresh ? (
    <>
      <ArchiveBulkLockBanner
        blocked={bulkStatus.blocked}
        holderName={bulkStatus.holderName}
      />
      {canExcelBulk && (
        <Button
          type="ghost"
          style={{ marginTop: "24px", borderColor: "gray" }}
          disabled={excelOpening}
          onClick={() => {
            void openExcelBulk();
          }}
        >
          엑셀 파일로 수정
        </Button>
      )}
      {archiveList.length !== 0 && hasChanges && (
        <div>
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
            {`변경 사항 저장 (${changedCount}명)`}
          </Button>
        </div>
      )}
      <fieldset disabled={!canEditItem} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <div className={style.content} style={{ paddingBottom: "24px" }}>
        {displayedArchives.map(({ archive, aIdx }) => {
          const showName =
            !props.visibleKeys ||
            props.visibleKeys.has(ARCHIVE_NAME_COLUMN_KEY);
          return (
            <div
              key={archive._id}
              className={style.studentCard}
              style={{ marginTop: "24px" }}
            >
              {showName && (
                <div
                  className={style.studentName}
                  style={{ marginBottom: "12px" }}
                >
                  <h3>{`${aIdx + 1}. ${archive.userName} (${archive.grade}/${
                    archive.userId
                  })`}</h3>
                </div>
              )}
              {formArchive().fields?.map((val: any, index: number) => {
                if (props.visibleKeys && !props.visibleKeys.has(val.label)) {
                  return null;
                }
                if (
                  val.type === "input" ||
                  val.type === "input-number" ||
                  val.type === "select"
                ) {
                  return fieldInput(aIdx, val.label, index);
                }
                if (val.type === "file-image") {
                  return fieldFileImage(aIdx, val.label, index);
                }
                if (val.type === "file") {
                  return fieldFile(aIdx, val.label, index);
                }
              })}
            </div>
          );
        })}
      </div>
      </fieldset>
      {isUpdatePopupActive && (
        <Popup setState={setIsUpdatePopupActive} contentScroll closeBtn>
          <div>
            <p>
              {isUpdating
                ? "저장 중입니다."
                : `저장이 완료되었습니다 (성공: ${
                    changedCount - updatingLogs.length
                  }, 실패: ${updatingLogs.length})`}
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
                title={"저장되지 않은 항목이 있습니다."}
                description={updatingLogs.join("\n")}
              />
            )}
          </div>
        </Popup>
      )}
      {isExcelPopupActive && (
        <ExcelPopup
          type="object"
          setPopupActive={(value) => {
            const next =
              typeof value === "function" ? value(isExcelPopupActive) : value;
            setIsExcelPopupActive(next);
            if (!next) void excelLock.onPopupClosed();
          }}
          onApply={(rows) => {
            excelLock.holdForSave();
            archiveListRef.current = rows;
            setIsExcelPopupActive(false);
            setIsUpdating(true);
          }}
          fields={formArchive().fields}
          pid={props.pid ?? "data"}
          archiveListRef={archiveListRef}
          archiveList={archiveList}
          setIsUpdating={setIsUpdating}
        />
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default ObjectView;
