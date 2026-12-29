import { useCallback, useEffect, useRef, useState } from "react";
import { TAltSheetRow } from "types/altSheet";
import {
  ALL_ROW_FIELDS,
  NO_ROWS,
  rowFieldsCover,
  rowFieldsQuery,
} from "./sheetRowFields";

type TRowsQuery = ReturnType<typeof rowFieldsQuery> | { form: string; ids: string };

type TUseSheetRowsInput = {
  formId: string;
  /** false면 행을 받지 않는다 (결재 보기는 목록이 쪽 단위로 따로 받는다) */
  enabled: boolean;
  /** wantedRowFields 결과 */
  wanted: string;
  fetchRows: (query: TRowsQuery) => Promise<TAltSheetRow[]>;
  onError: (err: unknown) => void;
};

/** 서버가 `ids=`로 한 번에 받는 행 수(200)보다 작게 나눠 받는다 */
const FULL_ROWS_CHUNK = 100;

const chunked = (ids: string[]) =>
  Array.from({ length: Math.ceil(ids.length / FULL_ROWS_CHUNK) }, (_, i) =>
    ids.slice(i * FULL_ROWS_CHUNK, (i + 1) * FULL_ROWS_CHUNK)
  );

/**
 * 양식 응답 행을 필요한 칸까지만 받아 둔다.
 * 이미 받은 칸으로 충분하면 다시 받지 않고, 필요한 칸이 다 오기 전에는 빈 목록을 돌려준다.
 * 그래서 표 보기에서 덜 받은 행이 문서 보기 편집·저장에 쓰이는 일이 없다.
 *
 * 문서 보기는 목록을 칸 없이 받고, 보는 문서만 `fullRowsFor`로 본문까지 받는다.
 * `isFullRow`가 참인 행만 본문이 다 있는 행이다.
 */
export const useSheetRows = ({
  formId,
  enabled,
  wanted,
  fetchRows,
  onError,
}: TUseSheetRowsInput) => {
  const [sheetRows, setRows] = useState<TAltSheetRow[]>([]);
  const [loaded, setLoaded] = useState<{ form: string; fields: string } | null>(
    null
  );
  const [fetching, setFetching] = useState(false);
  /** 목록과 따로 본문까지 받은 행 id (목록을 다시 받으면 비운다) */
  const [fullIds, setFullIds] = useState<ReadonlySet<string>>(() => new Set());
  const fetchRef = useRef(fetchRows);
  fetchRef.current = fetchRows;
  const errorRef = useRef(onError);
  errorRef.current = onError;
  /** 목록을 다시 받을 때마다 올린다. 그 전에 나간 본문 요청 결과는 버린다. */
  const generation = useRef(0);
  const inflight = useRef(
    new Map<string, Promise<Map<string, TAltSheetRow> | null>>()
  );

  const ready =
    !!formId &&
    loaded !== null &&
    loaded.form === formId &&
    rowFieldsCover(loaded.fields, wanted);

  const startListFetch = () => {
    generation.current += 1;
    inflight.current = new Map();
    return generation.current;
  };

  const applyList = (rows: TAltSheetRow[]) => {
    setRows(rows);
    setFullIds(new Set());
  };

  useEffect(() => {
    if (!formId) return;
    if (!enabled) {
      startListFetch();
      applyList([]);
      setLoaded(null);
      setFetching(false);
      return;
    }
    if (ready) return;
    let cancelled = false;
    startListFetch();
    setFetching(true);
    fetchRef
      .current(rowFieldsQuery(formId, wanted))
      .then((rows) => {
        if (!cancelled) applyList(rows);
      })
      .catch((err) => {
        if (cancelled) return;
        applyList([]);
        errorRef.current(err);
      })
      .finally(() => {
        if (cancelled) return;
        setLoaded({ form: formId, fields: wanted });
        setFetching(false);
      });
    return () => {
      cancelled = true;
    };
    // ready는 받은 뒤에 바뀌므로 넣지 않는다 (넣으면 받기 직후 다시 돌 뿐이다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId, enabled, wanted]);

  /** 지금 필요한 칸으로 다시 받는다 (저장·가져오기 뒤 새로고침) */
  const reload = () => {
    if (!formId || !enabled) return;
    startListFetch();
    fetchRef
      .current(rowFieldsQuery(formId, wanted))
      .then((rows) => {
        applyList(rows);
        setLoaded({ form: formId, fields: wanted });
      })
      .catch((err) => errorRef.current(err));
  };

  const allFieldsLoaded = loaded?.fields === ALL_ROW_FIELDS;
  const isFullRow = useCallback(
    (id: string) => allFieldsLoaded || fullIds.has(id),
    [allFieldsLoaded, fullIds]
  );

  /**
   * ids 행을 본문까지 받아 목록에 넣는다. 받는 중인 행은 그 요청을 기다린다.
   * 이번에 받은 행을 id → 행으로 돌려준다(이미 본문이 있던 행은 빠진다). 실패하면 null.
   */
  const loadFullRows = useCallback(
    async (ids: string[]): Promise<Map<string, TAltSheetRow> | null> => {
      const got = new Map<string, TAltSheetRow>();
      if (!formId || allFieldsLoaded) return got;
      const gen = generation.current;
      const pending = inflight.current;
      const missing = ids.filter((id) => id && !fullIds.has(id) && !pending.has(id));
      const fetchChunk = async (chunk: string[]) => {
        const rows = await fetchRef.current({ form: formId, ids: chunk.join(",") });
        if (gen !== generation.current) return null;
        const byId = new Map(rows.map((r) => [String(r._id), r]));
        // 요청했는데 오지 않은 행은 지워졌거나 볼 수 없게 된 행이다
        setRows((prev) =>
          prev.flatMap((r) => {
            const id = String(r._id);
            if (!chunk.includes(id)) return [r];
            const full = byId.get(id);
            return full ? [full] : [];
          })
        );
        setFullIds((prev) => new Set([...Array.from(prev), ...chunk]));
        return byId;
      };
      for (const chunk of chunked(missing)) {
        const request = fetchChunk(chunk).catch((err) => {
          if (gen === generation.current) errorRef.current(err);
          return null;
        });
        for (const id of chunk) pending.set(id, request);
        request.finally(() => chunk.forEach((id) => pending.delete(id)));
      }
      const waits = new Set(ids.map((id) => pending.get(id)));
      waits.delete(undefined);
      for (const result of await Promise.all(Array.from(waits))) {
        if (!result) return null;
        result.forEach((row, id) => got.set(id, row));
      }
      return got;
    },
    [formId, allFieldsLoaded, fullIds]
  );

  /**
   * 내보내기·일괄 인쇄용: rows를 fieldIds 칸까지(없으면 본문 전체) 담아 돌려준다.
   * 받는 사이 지워진 행은 빠진다. 받지 못하면 null.
   */
  const fullRowsFor = useCallback(
    async (rows: TAltSheetRow[], fieldIds?: string[]) => {
      const need = fieldIds ? fieldIds.slice().sort().join(",") : ALL_ROW_FIELDS;
      if (loaded && rowFieldsCover(loaded.fields, need)) return rows;
      const lacking = new Set(
        rows.map((r) => String(r._id)).filter((id) => !fullIds.has(id))
      );
      const got = await loadFullRows(Array.from(lacking));
      if (!got) return null;
      return rows.flatMap((r) => {
        const id = String(r._id);
        if (!lacking.has(id)) return [r];
        const full = got.get(id);
        return full ? [full] : [];
      });
    },
    [loaded, fullIds, loadFullRows]
  );

  return {
    rows: ready ? sheetRows : NO_ROWS,
    setRows,
    isLoading: fetching || (enabled && !!formId && !ready),
    reload,
    isFullRow,
    loadFullRows,
    fullRowsFor,
  };
};
