import i18n from "i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import _ from "lodash";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useLeaveGuard from "hooks/useLeaveGuard";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { TSchoolFormArchiveField } from "types/schools";
import {
  ArchiveChanges,
  ROW_ID,
  diffObject,
  diffRows,
  keepTyped,
  keepTypedRows,
  newRowId,
  sameCell,
  takeIncoming,
  takeIncomingRows,
} from "./archiveChanges";
import { countChanges, overLimits } from "./archiveLimits";
import ArchiveSavePopup, { ArchiveSaveState } from "./ArchiveSavePopup";
import useArchiveSave, { ArchiveSaveTarget } from "./useArchiveSave";

/** 표의 한 줄(누적) 또는 한 학생의 묶음(단일). 학생 정보와 기록 칸을 한 객체에 펼친다. */
export type ArchiveRow = Record<string, any>;
export type ArchiveStudent = {
  /** 이 학생의 기록(archive) _id */
  _id: string;
  registration: string;
  user?: string;
  userId?: string;
  userName?: string;
  grade?: string;
};
export type ArchiveKind = "array" | "object";
/** 화면에서 줄을 가리키는 열쇠. 줄 번호는 학생이 다르면 같을 수 있다. */
export const ROW_KEY = "_archiveRowKey";

type Fields = TSchoolFormArchiveField[];
type Sheet = { rows: ArchiveRow[]; base: ArchiveRow[] };

const keyed = (row: ArchiveRow): ArchiveRow => ({ ...row, [ROW_KEY]: row[ROW_ID] ? `${row._id}:${row[ROW_ID]}` : row._id });
const flat = (student: ArchiveStudent, cells: ArchiveRow) => keyed({ ...cells, ...student });

/** 누적 기록과 단일 기록이 다른 것은 이 넷뿐이다. */
const SHAPES = {
  array: {
    rowsOf: (student: ArchiveStudent, data: any) => ((data ?? []) as ArchiveRow[]).map((row) => flat(student, row)),
    diff: diffRows,
    typed: keepTypedRows,
    incoming: takeIncomingRows,
  },
  object: {
    rowsOf: (student: ArchiveStudent, data: any) => [flat(student, data ?? {})],
    diff: (base: ArchiveRow[], now: ArchiveRow[], fields: Fields) => diffObject(base[0], now[0], fields),
    typed: (saved: ArchiveRow[], sent: ArchiveRow[], now: ArchiveRow[], fields: Fields) =>
      now[0] ? [keepTyped(saved[0], sent[0] ?? {}, now[0], fields)] : saved,
    incoming: (loaded: ArchiveRow[], base: ArchiveRow[], now: ArchiveRow[], fields: Fields): Sheet => {
      if (!base[0] || !now[0]) return { rows: loaded, base: loaded };
      const merged = takeIncoming(loaded[0], base[0], now[0], fields);
      return { rows: [merged.row], base: [merged.base] };
    },
  },
};

/** 이보다 많은 학생을 저장할 때만 진행을 보인다. */
const SHOW_PROGRESS_OVER = 5;
const FLASH_MS = 2400;
const IDLE: ArchiveSaveState = { running: false, ratio: 0, saved: 0, failed: [] };

type Options = {
  pid: string;
  kind: ArchiveKind;
  fields: Fields;
  /** 볼 학생의 등록. 바뀌지 않았으면 같은 배열을 넘긴다 */
  registrationList: { _id: string; [key: string]: any }[];
};

/**
 * 기록 화면 네 곳(관리·본인 × 누적·단일)이 함께 쓰는 자료: 읽기, 고치기, 저장, 되돌리기, 다른 사람의 저장 받기.
 * rows는 지금 화면의 값, base는 마지막으로 읽은 값이고, 둘이 다른 칸이 저장할 것이다.
 */
export default function useArchiveRecords({ pid, kind, fields, registrationList }: Options) {
  const { ArchiveAPI } = useAPIv2();
  const archiveSave = useArchiveSave(pid);
  const shape = SHAPES[kind];

  const [students, setStudents] = useState<ArchiveStudent[]>([]);
  const [sheet, setSheet] = useState<Sheet>({ rows: [], base: [] });
  const [saveState, setSaveState] = useState(IDLE);
  const [popupOpen, setPopupOpen] = useState(false);
  const [flash, setFlash] = useState<Map<string, string[]>>(new Map());

  const asked = useMemo(() => ({ pid, registrationList }), [pid, registrationList]);
  const [loaded, setLoaded] = useState<typeof asked>();
  const isLoading = loaded !== asked;

  // 저장과 읽기는 끝날 때의 값을 봐야 한다. 그린 때의 값(sheet)은 그사이 낡는다.
  const live = useRef({ sheet, students, asked, fields, sheetPid: "", loaded });
  live.current = { ...live.current, asked, fields, loaded };

  const put = (next: Sheet) => {
    live.current.sheet = next;
    setSheet(next);
  };

  const byArchive = (rows: ArchiveRow[]) => _.groupBy(rows, "_id");
  /** 학생마다 줄을 다시 만들어 학생 차례로 잇는다. */
  const rebuild = (make: (student: ArchiveStudent, now: ArchiveRow[], base: ArchiveRow[]) => Sheet): Sheet => {
    const [now, base] = [byArchive(live.current.sheet.rows), byArchive(live.current.sheet.base)];
    const parts = live.current.students.map((one) => make(one, now[one._id] ?? [], base[one._id] ?? []));
    return { rows: parts.flatMap((one) => one.rows), base: parts.flatMap((one) => one.base) };
  };

  const read = async (registration: string) =>
    (await ArchiveAPI.RArchiveByRegistration({ query: { registration, label: pid } })).archive;

  /** 고른 학생의 기록을 모두 읽는다. 같은 항목이면 저장하지 않은 내 고침을 남긴다(#2547). 읽은 학생 수를 돌려준다. */
  const load = () =>
    archiveSave.inOrder(async () => {
      const results = await Promise.allSettled(asked.registrationList.map((one) => read(one._id)));
      if (live.current.asked !== asked) return 0;
      const failure = results.find((one): one is PromiseRejectedResult => one.status === "rejected");
      if (failure) ALERT_ERROR(failure.reason);
      if (failure && live.current.loaded === asked) return 0; // 이미 보이던 기록은 그대로 둔다
      const mine = live.current.sheetPid === pid;
      const dataOf = new Map<string, any>();
      const next = asked.registrationList.flatMap((registration, i): ArchiveStudent[] => {
        const result = results[i];
        if (result.status === "rejected") {
          // 읽지 못한 학생도 전부터 보이던 학생이면 쓰던 글과 함께 남긴다.
          return mine ? live.current.students.filter((one) => one.registration === registration._id) : [];
        }
        const { _id, data } = result.value;
        dataOf.set(_id, data?.[pid]);
        return [{ ..._.pick(registration, ["user", "userId", "userName", "grade"]), registration: registration._id, _id }];
      });
      live.current.students = next;
      live.current.sheetPid = pid;
      setStudents(next);
      put(
        rebuild((student, now, base) => {
          if (!dataOf.has(student._id)) return { rows: now, base };
          const rows = shape.rowsOf(student, dataOf.get(student._id));
          return mine ? shape.incoming(rows, base, now, fields) : { rows, base: rows };
        })
      );
      setLoaded(asked);
      return next.length;
    });
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => void loadRef.current(), [asked]);

  // Alter가 확인 카드로 학생 기록을 저장하면 다시 읽는다.
  useEffect(() => onAlterRefresh("archives", () => void loadRef.current()), []);

  /** 바뀐 것이 있는 학생마다 보낼 변경 하나 */
  const targetsOf = ({ rows, base }: Sheet, list: ArchiveStudent[], formFields: Fields): ArchiveSaveTarget[] => {
    const [now, was] = [byArchive(rows), byArchive(base)];
    return list.flatMap((student) => {
      const changes = shape.diff(was[student._id] ?? [], now[student._id] ?? [], formFields);
      const name = student.userName ? `${student.userName} (${student.grade}/${student.userId})` : i18n.t("pages:archive.saveFailed");
      return changes ? [{ archiveId: student._id, registration: student.registration, name, changes }] : [];
    });
  };
  const liveTargets = () => targetsOf(live.current.sheet, live.current.students, live.current.fields);
  useLeaveGuard(() => liveTargets().length > 0);

  const pending = useMemo(() => {
    const targets = isLoading ? [] : targetsOf(sheet, students, fields);
    return {
      count: targets.reduce((sum, one) => sum + countChanges(one.changes), 0),
      over: targets.flatMap((one) => overLimits(one.changes, fields).map((over) => ({ ...over, name: one.name }))),
    };
  }, [isLoading, sheet, students, fields]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (via?: "excel") =>
    archiveSave.inOrder(async () => {
      const sent = byArchive(_.cloneDeep(live.current.sheet.rows));
      const targets = liveTargets().map((one) => ({ ...one, via }));
      if (!targets.length) return;
      setSaveState({ ...IDLE, running: true });
      setPopupOpen(targets.length > SHOW_PROGRESS_OVER);
      const { saved, failed } = await archiveSave.saveAll(targets, (ratio) =>
        setSaveState((prev) => ({ ...prev, ratio }))
      );
      // 저장한 학생은 다른 사람의 글까지 합쳐진 값으로 바꾸고, 저장하지 못한 학생은 쓰던 글을 그대로 둔다.
      put(
        rebuild((student, now, base) => {
          if (!saved.has(student._id)) return { rows: now, base };
          const rows = shape.rowsOf(student, saved.get(student._id));
          return { rows: shape.typed(rows, sent[student._id] ?? [], now, live.current.fields), base: rows };
        })
      );
      setSaveState({ running: false, ratio: 1, saved: saved.size, failed });
      if (failed.length) setPopupOpen(true);
    });

  /** 다른 데서 저장된 한 학생의 값을 받는다. 바뀐 칸을 잠깐 밝힌다. */
  const receive = (archiveId: string, data: any) => {
    const lit = new Map<string, string[]>();
    put(
      rebuild((student, now, base) => {
        if (student._id !== archiveId) return { rows: now, base };
        const next = shape.incoming(shape.rowsOf(student, data), base, now, live.current.fields);
        const old = _.keyBy(now, ROW_KEY);
        for (const row of next.rows) {
          const changed = live.current.fields.map((one) => one.label).filter((label) => !sameCell(old[row[ROW_KEY]]?.[label], row[label]));
          if (changed.length) lit.set(row[ROW_KEY], changed);
        }
        return next;
      })
    );
    setFlash(lit);
  };
  useEffect(() => {
    if (!flash.size) return;
    const timer = window.setTimeout(() => setFlash(new Map()), FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [flash]);

  /** 다른 사람이 저장한 학생 하나를 다시 읽는다. 읽지 못하면 지금 화면을 그대로 둔다. */
  const refreshOne = (archiveId: string) =>
    archiveSave
      .inOrder(async () => {
        const student = live.current.students.find((one) => one._id === archiveId);
        if (student) receive(archiveId, (await read(student.registration)).data?.[pid]);
      })
      .catch(() => undefined);

  /** 이력의 옛 값으로 저장한다. 쓰던 다른 칸은 건드리지 않는다. */
  const undo = (archiveId: string, changes: ArchiveChanges) =>
    archiveSave.inOrder(async () => {
      const student = live.current.students.find((one) => one._id === archiveId);
      if (!student) return false;
      const done = await archiveSave.saveOne({ archiveId, registration: student.registration, changes, via: "undo" });
      if (done) receive(archiveId, done.data);
      return !!done;
    });

  /** 넘친 글이 있으면 알리고 true. 줄을 더하거나 지우면 바로 저장되므로 그 앞에서 본다. */
  const stoppedByLimit = (sheetNow = live.current.sheet) => {
    const over = targetsOf(sheetNow, live.current.students, live.current.fields).flatMap((one) => overLimits(one.changes, live.current.fields))[0];
    if (over) alert(i18n.t("pages:archive.tooLong", over));
    return !!over;
  };

  const edit = (key: string, label: string, value: any) =>
    put({
      ...live.current.sheet,
      rows: live.current.sheet.rows.map((row) => (row[ROW_KEY] === key ? { ...row, [label]: value } : row)),
    });

  /** 고치고 바로 저장한다(단일 기록의 파일). */
  const editNow = (key: string, label: string, value: any) => {
    if (stoppedByLimit()) return;
    edit(key, label, value);
    void save();
  };

  /** 줄을 더하고 저장한다. archiveId가 비면 고른 학생 모두에게 더한다. */
  const add = (values: ArchiveRow, archiveId: string) => {
    if (stoppedByLimit()) return false;
    const to = live.current.students.filter((one) => !archiveId || one._id === archiveId);
    const rows = to.map((student) => flat(student, { ...values, [ROW_ID]: newRowId() }));
    put({ ...live.current.sheet, rows: [...live.current.sheet.rows, ...rows] });
    void save();
    return true;
  };

  const remove = (key: string) => {
    const next = { ...live.current.sheet, rows: live.current.sheet.rows.filter((row) => row[ROW_KEY] !== key) };
    if (stoppedByLimit(next)) return;
    put(next);
    void save();
  };

  /** 화면의 값과 견줄 값을 함께 바꾼다(엑셀 파일을 합친 결과). 저장은 따로 부른다. */
  const replaceSheet = (next: Sheet) => put({ rows: next.rows.map(keyed), base: next.base.map(keyed) });

  /** 줄을 통째로 바꾼다(Alter 초안). 저장은 따로 부른다. */
  const replaceRows = (rows: ArchiveRow[]) => put({ ...live.current.sheet, rows: rows.map(keyed) });

  const popups = (
    <>
      {popupOpen && <ArchiveSavePopup state={saveState} onClose={() => setPopupOpen(false)} />}
      {archiveSave.popup}
    </>
  );

  return {
    isLoading,
    students,
    rows: sheet.rows,
    base: sheet.base,
    pending,
    saving: saveState.running,
    flash,
    popups,
    load,
    save,
    edit,
    editNow,
    add,
    remove,
    replaceRows,
    replaceSheet,
    refreshOne,
    undo,
    /** 그리는 때와 상관없이 지금 값 */
    current: () => live.current.sheet,
    isDirty: () => liveTargets().length > 0,
  };
}

export type ArchiveRecords = ReturnType<typeof useArchiveRecords>;
