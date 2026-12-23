import i18n from "i18n";
import Button from "components/button/Button";
import Table from "components/tableV2/Table";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import { useRef, useEffect, useMemo, useState } from "react";
import useLeaveGuard from "hooks/useLeaveGuard";
import { keepUnsavedEdits } from "../keepUnsavedEdits";
import {
  ROW_ID,
  diffRows,
  ensureRowIds,
  keepTypedRows,
  matchExcelRows,
  newRowId,
} from "../archiveChanges";
import useArchiveSave, { ArchiveSaveTarget } from "../useArchiveSave";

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
  ARCHIVE_ROW_EDIT_COLUMN,
  archiveFieldColumns,
  canEditArchiveItem,
} from "../archiveColumns";
import {
  ArchiveBulkLockBanner,
  useArchiveBulkLockStatus,
  useArchiveExcelBulkLock,
} from "../useArchiveBulkLock";

type Props = {
  pid: string;
  registrationList: any[];
  keyword?: string;
  onSearchChange?: (value: string) => void;
  visibleKeys?: Set<string>;
  fieldLabels?: string[];
};

const colors = ["#ff595e", "#2c6e49", "#1982c4", "#6a4c93"];

const One = (props: Props) => {
  const { ArchiveAPI } = useAPIv2();
  const { currentSchool, currentUser } = useAuth();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [archiveList, setArchiveList] = useState<any[]>([]);
  const [archiveListFlattened, setArchiveListFlattened] = useState<any[]>([]);
  const archiveListFlattenedRef = useRef<any>([]);
  const [userNameStatus, setUserNameStatus] = useState<{
    [key: string]: { text: string; color: string };
  }>({});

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
  const [savedCount, setSavedCount] = useState<number>(0);
  const initialArchiveListFlattenedRef = useRef<any[]>([]);
  const archiveSave = useArchiveSave(props.pid);

  useEffect(() => {
    if (props.pid) setIsLoading(true);
  }, [props.registrationList, props.pid]);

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
          data: rawArchiveList[i].data[props.pid] ?? [],
          registration: props.registrationList[i]._id,
          user: props.registrationList[i].user,
          userId: props.registrationList[i].userId,
          userName: props.registrationList[i].userName,
          grade: props.registrationList[i].grade,
          _id: rawArchiveList[i]._id,
        });
      }
      return archiveList;
    } catch (err) {
      ALERT_ERROR(err);
      return [];
    }
  };

  /** 표의 한 줄. 학생 정보와 줄의 칸을 한 객체에 펼친다. */
  const flatRow = (archive: any, row: any) => ({
    ...row,
    _id: archive._id,
    user: archive.user,
    userId: archive.userId,
    userName: archive.userName,
    grade: archive.grade,
    registration: archive.registration,
    _archiveRowKey: `${archive._id}:${row[ROW_ID]}`,
  });
  const flatRows = (archive: any) =>
    archive.data.map((row: any) => flatRow(archive, row));
  const newFlatRow = (archive: any, row: any) =>
    flatRow(archive, { ...row, [ROW_ID]: newRowId() });

  const updateArchiveListFlattened = (archiveList: any[], keepEdits = false) => {
    const archiveListFlattened = [];
    const userNameStatus: {
      [key: string]: { text: string; color: string };
    } = {};

    for (let i = 0; i < archiveList.length; i++) {
      const archive = archiveList[i];
      if (!userNameStatus[archive._id]) {
        userNameStatus[archive._id] = {
          text: archive.userName,
          color: colors[i % 4],
        };
      }

      archiveListFlattened.push(...flatRows(archive));
    }
    // 같은 기록을 다시 읽으면 저장하지 않은 고침을 남긴다(#2547)
    const kept = keepEdits ? keepUnsavedEdits(archiveListFlattened, archiveListFlattenedRef.current, initialArchiveListFlattenedRef.current, (r: any) => String(r.registration)) : { rows: archiveListFlattened, initial: JSON.parse(JSON.stringify(archiveListFlattened)) };
    setUserNameStatus(userNameStatus);
    setArchiveListFlattened(kept.rows);
    archiveListFlattenedRef.current = kept.rows;
    initialArchiveListFlattenedRef.current = kept.initial;
    if (keepEdits) checkForChanges(archiveList); else setHasChanges(false);
  };

  /** 바뀐 것이 있는 학생마다 보낼 변경 하나 */
  const changedTargets = (list = archiveList): ArchiveSaveTarget[] => {
    const current = _.groupBy(archiveListFlattenedRef.current, "_id");
    const initial = _.groupBy(initialArchiveListFlattenedRef.current, "_id");
    return list.flatMap((archive) => {
      const changes = diffRows(
        initial[archive._id] ?? [],
        current[archive._id] ?? [],
        formArchive().fields
      );
      return changes
        ? [
            {
              archiveId: archive._id,
              registration: archive.registration,
              name: `${archive.userName} (${archive.grade}/${archive.userId})`,
              changes,
            },
          ]
        : [];
    });
  };

  const checkForChanges = (list = archiveList) => {
    const count = changedTargets(list).length;
    setChangedCount(count);
    setHasChanges(count > 0);
  };

  useEffect(() => {
    if (isLoading && props.pid) {
      findArchiveList()
        .then((archiveList) => {
          setArchiveList(archiveList);
          updateArchiveListFlattened(archiveList, loadedPidRef.current === props.pid);
          loadedPidRef.current = props.pid;
        })
        .then(() => setIsLoading(false));
    }
  }, [isLoading]);
  const loadedPidRef = useRef<string>("");
  useLeaveGuard(() => changedTargets().length > 0);
  const changedTargetsRef = useRef(changedTargets);
  changedTargetsRef.current = changedTargets;

  // Alter가 확인 카드로 학생 기록에 줄을 덧붙이면 다시 읽는다. 고치던 줄이 있으면 덮지 않는다.
  useEffect(
    () =>
      onAlterRefresh("archives", () => {
        if (changedTargetsRef.current().length === 0) setIsLoading(true);
      }),
    []
  );

  // const data = useRef;
  function formArchive() {
    return (
      currentSchool.formArchive?.filter((val: any) => {
        return val.label === props.pid;
      })[0] ?? { fields: [] }
    );
  }

  const formArchiveItem = formArchive();
  // 교사 「보기만」 권한이면 표를 읽기 전용으로 보인다.
  const canEditItem = canEditArchiveItem(
    formArchiveItem,
    isSchoolManager(currentUser, currentSchool?._id)
  );
  const canEditArchive =
    !isLoading && !!props.pid && archiveList.length > 0 && canEditItem;

  /** Alter용: 학생당 1행 (첫 데이터 행 기준, 없으면 빈 값) */
  const getAlterArchiveRows = () => {
    const fieldLabels = (formArchiveItem.fields || []).map(
      (f: any) => f.label
    );
    const firstByUser = new Map<string, any>();
    for (const row of archiveListFlattenedRef.current || []) {
      const key = String(row.user ?? "").trim();
      if (!key || firstByUser.has(key)) continue;
      firstByUser.set(key, row);
    }
    return (archiveList || []).map((a) => {
      const key = String(a.user ?? "").trim();
      const existing = firstByUser.get(key);
      if (existing) return existing;
      const empty: Record<string, any> = {
        user: a.user,
        userId: a.userId,
        userName: a.userName,
        grade: a.grade,
        registration: a.registration,
        _id: a._id,
      };
      for (const label of fieldLabels) empty[label] = "";
      return empty;
    });
  };

  const applyAlterArchiveRows = (next: any[]) => {
    const fieldLabels = (formArchiveItem.fields || [])
      .filter((f: any) => f?.label && f.type === "input")
      .map((f: any) => f.label);
    const flattened = [...(archiveListFlattenedRef.current || [])];
    const firstIdxByUser = new Map<string, number>();
    for (let i = 0; i < flattened.length; i++) {
      const key = String(flattened[i].user ?? "").trim();
      if (key && !firstIdxByUser.has(key)) firstIdxByUser.set(key, i);
    }

    for (const student of next || []) {
      const key = String(student.user ?? "").trim();
      if (!key) continue;
      const idx = firstIdxByUser.get(key);
      if (idx != null) {
        const merged = { ...flattened[idx] };
        for (const label of fieldLabels) {
          if (label in student) merged[label] = student[label];
        }
        flattened[idx] = merged;
      } else {
        const meta =
          (archiveList || []).find(
            (a) => String(a.user ?? "").trim() === key
          ) || {};
        const row: Record<string, any> = {
          [ROW_ID]: newRowId(),
          _id: meta._id || student._id,
          user: meta.user || student.user,
          userId: meta.userId || student.userId,
          userName: meta.userName || student.userName,
          grade: meta.grade || student.grade,
          registration: meta.registration || student.registration,
        };
        for (const label of fieldLabels) {
          row[label] = student[label] ?? "";
        }
        flattened.push(row);
      }
    }

    archiveListFlattenedRef.current = flattened;
    setArchiveListFlattened(flattened);
    checkForChanges();
  };

  useRegisterAlterArchive({
    enabled: canEditArchive && !bulkStatus.blocked,
    archiveLabel: props.pid || "",
    formArchiveFields: formArchiveItem.fields || [],
    getArchiveList: getAlterArchiveRows,
    setArchiveList: applyAlterArchiveRows,
  });

  const updateArchives = () => archiveSave.inOrder(async () => {
    const sent = _.groupBy(_.cloneDeep(archiveListFlattenedRef.current), "_id");
    const { saved, failed } = await archiveSave.saveAll(changedTargets(), setUpdatingRatio);
    setSavedCount(saved.size);
    setUpdatingLogs(failed);

    // 저장한 학생은 다른 사람의 글까지 합쳐진 값으로 바꾸고, 저장하지 못한 학생은 쓰던 글을 그대로 둔다.
    const next = archiveList.map((archive) =>
      saved.has(archive._id)
        ? { ...archive, data: saved.get(archive._id) ?? [] }
        : archive
    );
    const initial = _.groupBy(initialArchiveListFlattenedRef.current, "_id");
    const now = _.groupBy(archiveListFlattenedRef.current, "_id");
    initialArchiveListFlattenedRef.current = _.cloneDeep(
      next.flatMap((archive) =>
        saved.has(archive._id) ? flatRows(archive) : initial[archive._id] ?? []
      )
    );
    archiveListFlattenedRef.current = next.flatMap((archive) =>
      saved.has(archive._id)
        ? keepTypedRows(flatRows(archive), sent[archive._id] ?? [], now[archive._id] ?? [], formArchive().fields)
        : now[archive._id] ?? []
    );
    setArchiveList(next);
    setArchiveListFlattened(archiveListFlattenedRef.current);
    checkForChanges(next);
  });

  useEffect(() => {
    if (isUpdating && props.pid) {
      setIsUpdatePopupActive(true);
      updateArchives()
        .then(() => { setIsUpdating(false); })
        .finally(() => { void excelLock.finishSave(); });
    }
  }, [isUpdating]);

  function archiveHeader() {
    const visibleKeys = props.visibleKeys;
    const showName =
      !visibleKeys || visibleKeys.has(ARCHIVE_NAME_COLUMN_KEY);

    let arr: any = [];
    if (showName) {
      arr.push({
        text: i18n.t("pages:archive.col.name"),
        whiteSpace: "pre",
        key: "_id",
        type: "status",
        width: "124px",
        textAlign: "center",
        status: userNameStatus,
        fontWeight: "600",
      });
    }
    arr.push(
      ...archiveFieldColumns(formArchive().fields, canEditItem, visibleKeys)
    );
    if (canEditItem) arr.push(ARCHIVE_ROW_EDIT_COLUMN);
    return arr;
  }

  const fieldLabels = props.fieldLabels ?? [];
  const keyword = props.keyword ?? "";

  const displayedRows = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const source =
      archiveListFlattenedRef.current?.length > 0
        ? archiveListFlattenedRef.current
        : archiveListFlattened ?? [];
    if (!q) return source;
    return source.filter((row: any) =>
      matchesArchiveKeyword(row, q, fieldLabels)
    );
  }, [archiveListFlattened, keyword, fieldLabels]);

  const applyTableChange = (value: any[]) => {
    ensureRowIds(value);
    const q = keyword.trim().toLowerCase();
    const full = archiveListFlattenedRef.current;

    const commit = (next: any[], { save }: { save: boolean }) => {
      archiveListFlattenedRef.current = next;
      if (save) {
        setArchiveListFlattened(next);
        setIsUpdating(true);
      } else {
        checkForChanges();
      }
    };

    if (!q) {
      if (value.length === full.length) {
        commit(value, { save: false });
        return;
      }
      if (value.length > full.length) {
        if (archiveList.length === 0) {
          alert(i18n.t("pages:archive.pickStudentFirst"));
          setIsLoading(true);
          return;
        }
        if (value[value.length - 1]._id === "") {
          const base = value[value.length - 1];
          value.splice(value.length - 1, 1);
          for (let archive of archiveList) {
            value.push(newFlatRow(archive, base));
          }
        }
      }
      commit(value, { save: true });
      return;
    }

    const valueByKey = new Map(
      value
        .filter((v) => v._archiveRowKey)
        .map((v) => [v._archiveRowKey as string, v])
    );
    const newRows = value.filter((v) => !v._archiveRowKey || v._id === "");

    if (newRows.length > 0) {
      if (archiveList.length === 0) {
        alert(i18n.t("pages:archive.pickStudentFirst"));
        setIsLoading(true);
        return;
      }
      const next = [...full];
      for (const base of newRows) {
        if (base._id === "") {
          for (let archive of archiveList) {
            next.push(newFlatRow(archive, base));
          }
        } else {
          next.push(base);
        }
      }
      for (let i = 0; i < next.length; i++) {
        const key = next[i]._archiveRowKey;
        if (key && valueByKey.has(key)) {
          const v = valueByKey.get(key);
          next[i] = { ...next[i], ...v, _archiveRowKey: key };
        }
      }
      commit(next, { save: true });
      return;
    }

    const next: any[] = [];
    for (const row of full) {
      if (!matchesArchiveKeyword(row, q, fieldLabels)) {
        next.push(row);
        continue;
      }
      if (valueByKey.has(row._archiveRowKey)) {
        const v = valueByKey.get(row._archiveRowKey);
        next.push({ ...row, ...v, _archiveRowKey: row._archiveRowKey });
      }
    }
    commit(next, { save: next.length !== full.length });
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
      updateArchiveListFlattened(list);
      setIsExcelPopupActive(true);
    } catch (err) {
      ALERT_ERROR(err);
      await excelLock.onPopupClosed();
    } finally {
      setExcelOpening(false);
    }
  };

  return !isLoading ? (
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
          {i18n.t("pages:archive.editByExcel")}
        </Button>
      )}
      {canEditItem && archiveList.length !== 0 && hasChanges && (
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
          {i18n.t("pages:archive.saveChangesN", { n: changedCount })}
        </Button>
      )}
      {canEditItem && (
        <div style={{ marginTop: "12px" }}>{i18n.t("pages:archive.bulkApplyNote")}</div>
      )}
      <div style={{ marginTop: "12px" }}>
        <Table
          defaultPageBy={200}
          control
          searchValue={keyword}
          onSearchChange={props.onSearchChange}
          searchPlaceholder={i18n.t("pages:archive.searchNameField")}
          onChange={canEditItem ? applyTableChange : undefined}
          type="object-array"
          data={displayedRows}
          header={archiveHeader()}
          menus={[]}
        />
      </div>
      {isUpdatePopupActive && (
        <Popup setState={setIsUpdatePopupActive} contentScroll closeBtn>
          <div>
            <p>
              {isUpdating
                ? i18n.t("pages:archive.saving")
                : i18n.t("pages:archive.savedCount", { ok: savedCount, fail: updatingLogs.length })}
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
      {isExcelPopupActive && (
        <ExcelPopup
          type="array"
          setPopupActive={(value) => {
            const next =
              typeof value === "function" ? value(isExcelPopupActive) : value;
            setIsExcelPopupActive(next);
            if (!next) void excelLock.onPopupClosed();
          }}
          onApply={(rows) => {
            excelLock.holdForSave();
            archiveListFlattenedRef.current = matchExcelRows(
              rows,
              initialArchiveListFlattenedRef.current,
              formArchive().fields
            );
            setIsExcelPopupActive(false);
            setIsUpdating(true);
          }}
          fields={formArchive().fields}
          pid={props.pid ?? "data"}
          archiveListRef={archiveListFlattenedRef}
          archiveList={archiveList}
          userNameStatus={userNameStatus}
          setIsUpdating={setIsUpdating}
        />
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default One;
