import i18n from "i18n";
import Button from "components/button/Button";
import Table from "components/tableV2/Table";
import { useAuth } from "contexts/authContext";
import useLeaveGuard from "hooks/useLeaveGuard";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import Loading from "components/loading/Loading";
import Popup from "components/popup/Popup";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useTheme } from "contexts/themeContext";
import {
  ArchiveBulkLockBanner,
  useArchiveBulkLockStatus,
} from "pages/archive/useArchiveBulkLock";
import {
  ARCHIVE_ROW_EDIT_COLUMN,
  archiveFieldColumns,
} from "pages/archive/archiveColumns";
import { diffRows, ensureRowIds, keepTypedRows } from "pages/archive/archiveChanges";
import useArchiveSave from "pages/archive/useArchiveSave";

type Props = {
  editable?: boolean;
  /** 볼 학생의 등록 _id. 없으면 내 등록(본인 기록). 학부모가 자녀 기록을 볼 때 넘긴다 */
  registrationId?: string;
};

const One = (props: Props) => {
  const { ArchiveAPI } = useAPIv2();
  const { pid } = useParams(); // archive label ex) 인적 사항
  const isModernStyle = useTheme().designStyle === "modern";

  const { currentSchool, currentRegistration } = useAuth();
  const registrationId = props.registrationId ?? currentRegistration?._id;
  const bulkStatus = useArchiveBulkLockStatus(currentSchool?._id, pid);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [archiveId, setArchiveId] = useState<string>("");
  const [archiveData, setArchiveData] = useState<any[]>([]);
  const archiveDataRef = useRef<any[]>([]);
  const initialArchiveDataRef = useRef<any[]>([]);

  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [isUpdatePopupActive, setIsUpdatePopupActive] =
    useState<boolean>(false);
  const [updatingRatio, setUpdatingRatio] = useState<number>(0);
  const [updatingLogs, setUpdatingLogs] = useState<string[]>([]);
  const [hasChanges, setHasChanges] = useState<boolean>(false);
  const archiveSave = useArchiveSave(pid ?? "");
  const changes = () =>
    diffRows(initialArchiveDataRef.current, archiveDataRef.current, formArchive().fields);
  useLeaveGuard(() => !!props.editable && !!changes()); // 저장 전에 떠나면 묻는다(#2547)

  useEffect(() => {
    if (isLoading && currentRegistration && pid) {
      ArchiveAPI.RArchiveByRegistration({
        query: { registration: registrationId, label: pid },
      })
        .then(({ archive }) => {
          setArchiveId(archive._id);
          setArchiveData(archive.data[pid] ?? []);
          archiveDataRef.current = archive.data[pid] ?? [];
          initialArchiveDataRef.current = JSON.parse(
            JSON.stringify(archive.data[pid] ?? [])
          );
          setHasChanges(false);
        })
        .then(() => {
          setIsLoading(false);
        })
        .catch((err) => {
          ALERT_ERROR(err);
        });
    }
  }, [isLoading]);

  function formArchive() {
    return (
      currentSchool.formArchive?.filter((val: any) => {
        return val.label === pid;
      })[0] ?? { fields: [] }
    );
  }

  function archiveHeader() {
    let arr: any = [
      {
        text: "No",
        type: "text",
        key: "tableRowIndex",
        width: "48px",
        textAlign: "center",
      },
    ];
    arr.push(...archiveFieldColumns(formArchive().fields, !!props.editable));
    if (props.editable) arr.push(ARCHIVE_ROW_EDIT_COLUMN);
    return arr;
  }

  const checkForChanges = () => setHasChanges(!!changes());

  /** 바뀐 칸과 줄만 저장하고, 다른 사람의 글까지 합쳐진 값으로 바꾼다. 저장하지 못했으면 쓰던 글을 그대로 둔다. */
  const saveChanges = () => archiveSave.inOrder(async () => {
    const changed = changes();
    if (!changed) return true;
    const sent = JSON.parse(JSON.stringify(archiveDataRef.current));
    const saved = await archiveSave.saveOne({
      archiveId,
      registration: registrationId ?? "",
      changes: changed,
    });
    if (saved) {
      const data = saved.data ?? [];
      initialArchiveDataRef.current = JSON.parse(JSON.stringify(data));
      archiveDataRef.current = keepTypedRows(data, sent, archiveDataRef.current, formArchive().fields);
      setArchiveData(archiveDataRef.current);
    }
    checkForChanges();
    return !!saved;
  });

  const updateArchive = async () => {
    setUpdatingRatio(0);
    const ok = await saveChanges();
    if (ok) setUpdatingRatio(1);
    setUpdatingLogs(ok ? [] : [i18n.t("pages:archive.saveFailed")]);
  };

  useEffect(() => {
    if (isUpdating && pid) {
      setIsUpdatePopupActive(true);
      updateArchive().then(() => {
        setIsUpdating(false);
      });
    }
  }, [isUpdating]);

  function archiveTitle() {
    try {
      return decodeURIComponent(pid ?? "");
    } catch {
      return pid ?? "";
    }
  }

  return !isLoading ? (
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
      <div style={{ marginTop: "24px" }}>
        <Table
          defaultPageBy={200}
          control
          type="object-array"
          data={archiveData ?? []}
          header={archiveHeader()}
          searchIcon={isModernStyle}
          emptyState={
            isModernStyle
              ? {
                  title: i18n.t("pages:archiveViewer.emptyTitle"),
                  description: i18n.t("pages:archiveViewer.emptyDesc", { title: archiveTitle() }),
                  noResultTitle: (keyword) =>
                    i18n.t("pages:archiveViewer.noResult", { keyword }),
                }
              : undefined
          }
          {...(props.editable
            ? {
                onChange: (value: any[]) => {
                  const prevLength = archiveDataRef.current.length;
                  archiveDataRef.current = ensureRowIds(value);
                  if (value.length !== prevLength) {
                    void saveChanges();
                  } else {
                    checkForChanges();
                  }
                },
              }
            : {})}
        />
      </div>
      {isUpdatePopupActive && (
        <Popup setState={setIsUpdatePopupActive} contentScroll closeBtn>
          <div>
            <p>
              {isUpdating
                ? i18n.t("pages:archive.saving")
                : i18n.t("pages:archive.saved")}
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
