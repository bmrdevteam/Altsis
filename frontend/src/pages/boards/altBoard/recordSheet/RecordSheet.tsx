import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import type { TAltSheetRow, TSheetCellChange, TSheetCellSaveResult } from "types/altSheet";
import { parseCell, rangeStats, rawCellText, TCellAt, TCellRange, TSheetColumn } from "./sheetCells";
import { SheetSaveQueue, TSaveStatus } from "./sheetSaveQueue";
import { readSheetColors, TSheetColors } from "./sheetTheme";
import type { TCellEdit, TSheetEngine } from "./univerEngine";
import { loadSheetEngine } from "./loadSheetEngine";
import RecordSheetBar from "./RecordSheetBar";
import style from "./recordSheet.module.scss";

export type TSavedCell = { row: string; field: string; value: unknown };

type Props = {
  columns: TSheetColumn[];
  rows: TAltSheetRow[];
  /** 잠긴 열(응답자·결재·파일…)에 보일 글 */
  lockedText: (row: TAltSheetRow, key: string) => string;
  save: (changes: TSheetCellChange[]) => Promise<TSheetCellSaveResult>;
  /** 저장됐거나, 다른 사람이 먼저 고쳐 서버 값으로 되돌린 칸 */
  onCells: (cells: TSavedCell[]) => void;
  /** 고치는 사이에 지워진 응답이 있다 */
  onRowsGone: () => void;
  /** 옆 칸에 펼친 응답 */
  activeRowId: string | null;
  onActiveRow: (rowId: string) => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** 저장되지 않은 칸이 있는지 바깥에서 물을 수 있게 한다(나가기 전 확인) */
  unsavedRef: { current: () => "none" | "pending" | "invalid" };
  /** 엔진을 받지 못했다. 바깥이 예전 표로 바꾼다. */
  onEngineFail: (error: unknown) => void;
};

const cellKey = (row: string, field: string) => `${row}:${field}`;
const FIRST: TCellRange = { top: 0, left: 0, bottom: 0, right: 0 };

/** 테마가 바뀌면 시트를 새 색으로 다시 그리게 하는 값 */
const useThemeStamp = () => {
  const [stamp, setStamp] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setStamp((n) => n + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme", "data-style", "class"] });
    return () => observer.disconnect();
  }, []);
  return stamp;
};

/** 활동 기록을 스프레드시트로 고치는 화면. 바뀐 칸은 모아서 저장하고, 남이 먼저 고친 칸은 덮지 않는다. */
const RecordSheet = (props: Props) => {
  const { columns, rows, activeRowId, panelOpen, onTogglePanel } = props;
  const { t } = useTranslation("forms");
  const live = useRef(props);
  live.current = props;

  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<TSheetEngine | null>(null);
  const known = useRef(new Map<string, unknown>());
  const invalid = useRef(new Map<string, string>());
  const at = useRef<TCellAt>({ row: 0, col: 0 });

  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<TSaveStatus>("saved");
  const [conflictCount, setConflictCount] = useState(0);
  const [invalidCount, setInvalidCount] = useState(0);
  const [range, setRange] = useState<TCellRange>(FIRST);
  const [frozen, setFrozen] = useState(true);
  const frozenRef = useRef(frozen);
  /** 칸 내용·합계를 다시 읽게 하는 값 */
  const [version, setVersion] = useState(0);

  const rowIndex = (id: string) => live.current.rows.findIndex((row) => String(row._id) === id);
  const colIndex = (field: string) => live.current.columns.findIndex((column) => column.key === field);

  /** 넣을 수 없어 저장하지 않은 칸들의 자리 */
  const invalidCells = () =>
    Array.from(invalid.current.entries()).flatMap(([key, text]) => {
      const split = key.indexOf(":");
      const cell = { row: rowIndex(key.slice(0, split)), col: colIndex(key.slice(split + 1)), text, invalid: true };
      return cell.row >= 0 && cell.col >= 0 ? [cell] : [];
    });

  const markInvalid = (key: string, text: string | null) => {
    if (text === null) invalid.current.delete(key);
    else invalid.current.set(key, text);
    setInvalidCount(invalid.current.size);
  };

  const onResult = (result: TSheetCellSaveResult) => {
    const changed: TSavedCell[] = [...result.saved, ...result.conflicts.filter((cell) => !cell.gone)];
    for (const cell of changed) known.current.set(cellKey(cell.row, cell.field), cell.value);
    const redraw = [
      ...result.conflicts.filter((cell) => !cell.gone).map((cell) => ({ ...cell, text: rawCellText(cell.value), invalid: false })),
      ...result.invalid.map((cell) => {
        const text = engine.current?.textsNow()[rowIndex(cell.row)]?.[colIndex(cell.field)] ?? "";
        markInvalid(cellKey(cell.row, cell.field), text);
        return { ...cell, text, invalid: true };
      }),
    ]
      // 보내는 사이에 다시 고친 칸은 새 값이 곧 저장되므로 건드리지 않는다
      .filter((cell) => queue.pendingValue(cell.row, cell.field) === undefined)
      .map((cell) => ({ row: rowIndex(cell.row), col: colIndex(cell.field), text: cell.text, invalid: cell.invalid }))
      .filter((cell) => cell.row >= 0 && cell.col >= 0);
    engine.current?.setCells(redraw);
    if (result.conflicts.length) setConflictCount((n) => n + result.conflicts.length);
    if (changed.length) live.current.onCells(changed);
    if (result.conflicts.some((cell) => cell.gone)) live.current.onRowsGone();
  };
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const queue = useMemo(
    () =>
      new SheetSaveQueue({
        save: (changes) => live.current.save(changes),
        onResult: (result) => onResultRef.current(result),
        onStatus: setStatus,
      }),
    []
  );

  /** 칸에 보일 글: 아직 저장 안 된 값 → 서버가 준 값 순서 */
  const textAt = useCallback(
    (row: TAltSheetRow, column: TSheetColumn) => {
      if (column.kind === "locked") return live.current.lockedText(row, column.key);
      const wrong = invalid.current.get(cellKey(String(row._id), column.key));
      if (wrong !== undefined) return wrong;
      const pending = queue.pendingValue(String(row._id), column.key);
      return rawCellText(pending === undefined ? row.data?.[column.key] : pending);
    },
    [queue]
  );

  const onEdits = (edits: TCellEdit[]) => {
    const { columns: cols, rows: list } = live.current;
    const redraw: { row: number; col: number; text: string; invalid?: boolean }[] = [];
    for (const edit of edits) {
      const column = cols[edit.col];
      const row = list[edit.row];
      if (!column || !row) continue;
      if (column.kind === "locked") {
        redraw.push({ row: edit.row, col: edit.col, text: edit.before });
        continue;
      }
      const id = String(row._id);
      const key = cellKey(id, column.key);
      const parsed = parseCell(column, edit.text);
      if (!parsed.ok) {
        markInvalid(key, edit.text);
        queue.drop(id, column.key);
        redraw.push({ row: edit.row, col: edit.col, text: edit.text, invalid: true });
        continue;
      }
      const wasInvalid = invalid.current.has(key);
      if (wasInvalid) markInvalid(key, null);
      if (wasInvalid || parsed.text !== edit.text) redraw.push({ row: edit.row, col: edit.col, text: parsed.text });
      const base = known.current.has(key) ? known.current.get(key) : row.data?.[column.key] ?? null;
      const settled = queue.pendingValue(id, column.key) === undefined && rawCellText(base) === parsed.text;
      if (!settled) queue.add({ row: id, field: column.key, value: parsed.value, base });
    }
    engine.current?.setCells(redraw);
    setVersion((n) => n + 1);
  };
  const onEditsRef = useRef(onEdits);
  onEditsRef.current = onEdits;

  // 표의 짜임(열·응답 순서·색)이 달라질 때만 시트를 새로 만든다. 값만 바뀐 것은 아래 효과가 칸만 고친다.
  const shape = useMemo(
    () => JSON.stringify([columns, rows.map((row) => String(row._id))]),
    [columns, rows]
  );
  const themeStamp = useThemeStamp();
  const colorsRef = useRef<TSheetColors | null>(null);
  const colorKey = useMemo(() => {
    if (host.current) colorsRef.current = readSheetColors(host.current);
    return JSON.stringify(colorsRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 테마가 바뀔 때만 색을 다시 읽는다
  }, [themeStamp]);

  useEffect(() => {
    const box = host.current;
    if (!box || !live.current.rows.length) return;
    let stopped = false;
    let mounted: TSheetEngine | null = null;
    loadSheetEngine()
      .then(({ mountUniver }) => {
        if (stopped) return;
        const now = live.current;
        const start = {
          row: Math.max(0, now.rows.findIndex((row) => String(row._id) === now.activeRowId)),
          col: Math.min(at.current.col, now.columns.length - 1),
        };
        mounted = mountUniver({
          host: box,
          columns: now.columns,
          texts: now.rows.map((row) => now.columns.map((column) => textAt(row, column))),
          colors: colorsRef.current ?? readSheetColors(box),
          language: i18n.language === "en" ? "en" : "ko",
          frozen: frozenRef.current,
          onReady: () => {
            // 엔진을 만드는 중에 바로 불릴 수 있어, 만든 결과가 담긴 뒤에 이어 간다
            setTimeout(() => {
              if (stopped || !mounted) return;
              mounted.setCells(invalidCells());
              at.current = start;
              mounted.select(start);
              setReady(true);
              setVersion((n) => n + 1);
            }, 0);
          },
          onEdits: (edits) => onEditsRef.current(edits),
          onSelect: (next, cell) => {
            const moved = cell.row !== at.current.row;
            at.current = cell;
            setRange(next);
            const row = live.current.rows[cell.row];
            if (moved && row) live.current.onActiveRow(String(row._id));
          },
        });
        engine.current = mounted;
      })
      .catch((error) => {
        if (!stopped) live.current.onEngineFail(error);
      });
    return () => {
      stopped = true;
      engine.current = null;
      mounted?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 값은 live로 읽고, 짜임과 색이 바뀔 때만 새로 만든다
  }, [shape, colorKey]);

  // 옆 칸이나 다른 곳에서 바뀐 값을 시트에 옮긴다. 응답 하나만 바뀌는 일이 많아 달라진 행만 견준다.
  const drawn = useRef<{ rows: TAltSheetRow[]; columns: TSheetColumn[] }>({ rows: [], columns: [] });
  useEffect(() => {
    const last = drawn.current;
    drawn.current = { rows, columns };
    known.current.clear();
    const now = engine.current?.textsNow();
    if (!now || now.length !== rows.length) return;
    const cells = rows.flatMap((row, r) =>
      last.rows[r] === row && last.columns === columns ? [] : columns.flatMap((column, c) => {
        const text = textAt(row, column);
        const wrong = invalid.current.has(cellKey(String(row._id), column.key));
        return wrong || now[r][c] === text ? [] : [{ row: r, col: c, text }];
      })
    );
    engine.current?.setCells(cells);
    if (cells.length) setVersion((n) => n + 1);
  }, [rows, columns, textAt]);

  // 바깥에서 고른 응답(이전·다음, 행 추가)으로 옮겨 간다
  useEffect(() => {
    const row = rows.findIndex((item) => String(item._id) === activeRowId);
    if (row < 0 || row === at.current.row) return;
    at.current = { row, col: at.current.col };
    engine.current?.select(at.current);
  }, [activeRowId, rows]);

  const { unsavedRef } = props;
  useEffect(() => {
    unsavedRef.current = () => (invalid.current.size ? "invalid" : queue.hasPending ? "pending" : "none");
    return () => {
      unsavedRef.current = () => "none";
      queue.dispose();
    };
  }, [queue, unsavedRef]);

  const texts = useMemo(
    () => engine.current?.textsNow() ?? [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 엔진의 글은 제자리에서 바뀌므로 version으로 다시 읽는다
    [version, range]
  );
  const stats = useMemo(() => rangeStats(texts, range, columns), [texts, range, columns]);
  const column = columns[range.left];

  const goToInvalid = () => {
    const first = invalidCells()[0];
    if (first) engine.current?.select(first);
  };

  return (
    <div className={style.sheet}>
      <RecordSheetBar
        address={column ? `${column.label} ${range.top + 1}` : ""}
        text={texts[range.top]?.[range.left] ?? ""}
        locked={!column || column.kind === "locked"}
        onText={(text) => engine.current?.write([{ row: range.top, col: range.left, text }])}
        stats={stats}
        status={status}
        onRetry={() => void queue.flush()}
        conflictCount={conflictCount}
        onConflictSeen={() => setConflictCount(0)}
        invalidCount={invalidCount}
        onInvalid={goToInvalid}
        frozen={frozen}
        onFrozen={() => {
          frozenRef.current = !frozen;
          engine.current?.setFrozen(!frozen);
          setFrozen(!frozen);
        }}
        onUndo={() => engine.current?.undo()}
        onRedo={() => engine.current?.redo()}
        panelOpen={panelOpen}
        onTogglePanel={onTogglePanel}
      />
      <div className={style.grid}>
        <div ref={host} className={style.host} role="application" aria-label={t("sheet.grid.label")} />
        <div className={style.corner} aria-hidden />
        {!ready && <div className={style.loading}>{t("sheet.loading")}</div>}
      </div>
    </div>
  );
};

export default RecordSheet;
