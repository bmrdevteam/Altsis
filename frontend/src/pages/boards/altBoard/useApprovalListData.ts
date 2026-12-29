import i18n from "i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { DateRange } from "components/dateRangeFilter/DateRangeFilterDropdown";
import {
  TAltSheetRow,
  TApprovalListCounts,
  TApprovalListStats,
} from "types/altSheet";
import { TApprovalInboxFilter, TApprovalListSort } from "./sheetApprovalList";

/** 결재 목록 한 번에 받는 줄 수 */
export const APPROVAL_LIST_PAGE_SIZE = 50;
/** 새로고침 때 이미 펼친 줄을 다시 받는 최대치 (서버 상한과 같음) */
const APPROVAL_LIST_MAX_LIMIT = 200;
const KEYWORD_DEBOUNCE_MS = 300;

const EMPTY_COUNTS: TApprovalListCounts = {
  mine: 0,
  pending: 0,
  approved: 0,
  rejected: 0,
  mineSubmitted: 0,
  all: 0,
};

type Params = {
  formId: string;
  inbox: TApprovalInboxFilter;
  sort: TApprovalListSort;
  keyword: string;
  textFilters: Record<string, string>;
  dateFilters: Record<string, DateRange>;
  /** 바뀌면 목록을 처음부터 다시 받는다 */
  reloadKey?: number;
};

const compactTextFilters = (filters: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(filters).filter(([, v]) => !!v && !!v.trim())
  );

const compactDateFilters = (filters: Record<string, DateRange>) =>
  Object.fromEntries(
    Object.entries(filters).filter(([, r]) => !!(r?.from || r?.to))
  );

/** 키워드는 입력이 멈춘 뒤에 반영한다 */
function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * 결재 보기 목록을 서버에서 쪽 단위로 받는다.
 * 칩 개수·검색·항목 필터·정렬은 서버가 계산하고, rows에는 목록 칸만 담긴다.
 */
export function useApprovalListData({
  formId,
  inbox,
  sort,
  keyword,
  textFilters,
  dateFilters,
  reloadKey = 0,
}: Params) {
  const { AltSheetRowAPI } = useAPIv2();
  const [rows, setRows] = useState<TAltSheetRow[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<TApprovalListCounts>(EMPTY_COUNTS);
  const [stats, setStats] = useState<TApprovalListStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestSeq = useRef(0);
  const loadedCount = useRef(0);

  const debouncedKeyword = useDebounced(keyword.trim(), KEYWORD_DEBOUNCE_MS);
  const textFiltersJson = JSON.stringify(compactTextFilters(textFilters));
  const dateFiltersJson = JSON.stringify(compactDateFilters(dateFilters));

  const fetchPage = useCallback(
    (skip: number, limit: number) =>
      AltSheetRowAPI.RAltSheetRowApprovalList({
        query: {
          form: formId,
          inbox,
          sort,
          skip,
          limit,
          q: debouncedKeyword,
          textFilters: textFiltersJson,
          dateFilters: dateFiltersJson,
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs unstable
    [formId, inbox, sort, debouncedKeyword, textFiltersJson, dateFiltersJson]
  );

  /** 처음부터 limit줄을 다시 받아 목록을 바꾼다 */
  const replaceWith = useCallback(
    async (limit: number, showLoading: boolean) => {
      const seq = ++requestSeq.current;
      if (showLoading) setLoading(true);
      try {
        const page = await fetchPage(0, limit);
        if (seq !== requestSeq.current) return;
        setRows(page.rows);
        loadedCount.current = page.rows.length;
        setTotal(page.total);
        setCounts(page.counts);
        setStats(page.stats);
      } catch (err) {
        if (seq === requestSeq.current) ALERT_ERROR(err);
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [fetchPage]
  );

  useEffect(() => {
    if (!formId) return;
    replaceWith(APPROVAL_LIST_PAGE_SIZE, true);
  }, [formId, replaceWith, reloadKey]);

  /** 결재 처리 뒤: 펼쳐 둔 줄 수만큼 다시 받는다 */
  const refresh = useCallback(() => {
    const limit = Math.min(
      APPROVAL_LIST_MAX_LIMIT,
      Math.max(APPROVAL_LIST_PAGE_SIZE, loadedCount.current)
    );
    return replaceWith(limit, false);
  }, [replaceWith]);

  const loadMore = useCallback(async () => {
    if (loadingMore || loadedCount.current >= total) return;
    const seq = requestSeq.current;
    setLoadingMore(true);
    try {
      const page = await fetchPage(
        loadedCount.current,
        APPROVAL_LIST_PAGE_SIZE
      );
      if (seq !== requestSeq.current) return;
      setRows((prev) => {
        const seen = new Set(prev.map((r) => String(r._id)));
        const next = [
          ...prev,
          ...page.rows.filter((r) => !seen.has(String(r._id))),
        ];
        loadedCount.current = next.length;
        return next;
      });
      setTotal(page.total);
      setCounts(page.counts);
      setStats(page.stats);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, loadingMore, total]);

  return { rows, total, counts, stats, loading, loadingMore, loadMore, refresh };
}

/** 결재 팝업에 띄울 문서 한 건을 본문까지 받는다 */
export function useApprovalFullRow(
  formId: string,
  rowId: string | null,
  reloadKey = 0
) {
  const { AltSheetRowAPI } = useAPIv2();
  const [row, setRow] = useState<TAltSheetRow | null>(null);
  const [loading, setLoading] = useState(false);
  /** 받지 못했음 (권한 없음·삭제됨·오류). 팝업을 닫는 신호 */
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    setMissing(false);
    if (!rowId) {
      setRow(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setRow((prev) => (prev && String(prev._id) === rowId ? prev : null));
    AltSheetRowAPI.RAltSheetRows({ query: { form: formId, ids: rowId } })
      .then(({ rows }) => {
        if (cancelled) return;
        const found = rows.find((r) => String(r._id) === rowId) || null;
        setRow(found);
        if (!found) {
          window.alert(i18n.t("forms:misc.docNotFound"));
          setMissing(true);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        ALERT_ERROR(err);
        setMissing(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs unstable
  }, [formId, rowId, reloadKey]);

  return { row, loading, missing };
}
