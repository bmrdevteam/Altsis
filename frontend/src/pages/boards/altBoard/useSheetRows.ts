import { useEffect, useRef, useState } from "react";
import { TAltSheetRow } from "types/altSheet";
import { NO_ROWS, rowFieldsCover, rowFieldsQuery } from "./sheetRowFields";

type TRowsQuery = ReturnType<typeof rowFieldsQuery>;

type TUseSheetRowsInput = {
  formId: string;
  /** false면 행을 받지 않는다 (결재 보기는 목록이 쪽 단위로 따로 받는다) */
  enabled: boolean;
  /** wantedRowFields 결과 */
  wanted: string;
  fetchRows: (query: TRowsQuery) => Promise<TAltSheetRow[]>;
  onError: (err: unknown) => void;
};

/**
 * 양식 응답 행을 필요한 칸까지만 받아 둔다.
 * 이미 받은 칸으로 충분하면 다시 받지 않고, 필요한 칸이 다 오기 전에는 빈 목록을 돌려준다.
 * 그래서 표 보기에서 덜 받은 행이 문서 보기 편집·저장에 쓰이는 일이 없다.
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
  const fetchRef = useRef(fetchRows);
  fetchRef.current = fetchRows;
  const errorRef = useRef(onError);
  errorRef.current = onError;

  const ready =
    !!formId &&
    loaded !== null &&
    loaded.form === formId &&
    rowFieldsCover(loaded.fields, wanted);

  useEffect(() => {
    if (!formId) return;
    if (!enabled) {
      setRows([]);
      setLoaded(null);
      setFetching(false);
      return;
    }
    if (ready) return;
    let cancelled = false;
    setFetching(true);
    fetchRef
      .current(rowFieldsQuery(formId, wanted))
      .then((rows) => {
        if (!cancelled) setRows(rows);
      })
      .catch((err) => {
        if (cancelled) return;
        setRows([]);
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
    fetchRef
      .current(rowFieldsQuery(formId, wanted))
      .then((rows) => {
        setRows(rows);
        setLoaded({ form: formId, fields: wanted });
      })
      .catch((err) => errorRef.current(err));
  };

  return {
    rows: ready ? sheetRows : NO_ROWS,
    setRows,
    isLoading: fetching || (enabled && !!formId && !ready),
    reload,
  };
};
