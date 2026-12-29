import i18n from "i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import Callout from "components/callout/Callout";
import useAPIv2 from "hooks/useAPIv2";
import { archiveBulkLockHeldMessage } from "hooks/_message";

const RENEW_MS = 2 * 60 * 1000;
const STATUS_POLL_MS = 15 * 1000;

type LockStatus = {
  locked: boolean;
  holderName: string;
  isMine: boolean;
};

/** 기록 화면에서 양식 잠금 여부를 주기적으로 확인한다. */
export function useArchiveBulkLockStatus(schoolId?: string, label?: string) {
  const { ArchiveAPI } = useAPIv2();
  const apiRef = useRef(ArchiveAPI);
  apiRef.current = ArchiveAPI;
  const [status, setStatus] = useState<LockStatus>({
    locked: false,
    holderName: "",
    isMine: false,
  });

  const refresh = useCallback(async () => {
    if (!schoolId || !label) return;
    try {
      const next = await apiRef.current.RArchiveBulkLock({
        query: { school: schoolId, label },
      });
      setStatus({
        locked: Boolean(next?.locked),
        holderName: next?.holderName || "",
        isMine: Boolean(next?.isMine),
      });
    } catch {
      // 조회가 실패하면 마지막 안내를 유지한다.
    }
  }, [schoolId, label]);

  useEffect(() => {
    if (!schoolId || !label) return;
    void refresh();
    const id = window.setInterval(() => {
      void refresh();
    }, STATUS_POLL_MS);
    return () => window.clearInterval(id);
  }, [schoolId, label, refresh]);

  return {
    ...status,
    blocked: status.locked && !status.isMine,
    refresh,
  };
}

/**
 * 엑셀 팝업이 열려 있는 동안 잠금을 유지한다.
 * 팝업을 닫거나 저장이 끝나면 lockId가 같을 때만 해제한다.
 */
export function useArchiveExcelBulkLock(
  schoolId: string | undefined,
  label: string | undefined,
  onLost: () => void
) {
  const { ArchiveAPI } = useAPIv2();
  const apiRef = useRef(ArchiveAPI);
  const schoolIdRef = useRef(schoolId);
  const labelRef = useRef(label);
  const onLostRef = useRef(onLost);
  apiRef.current = ArchiveAPI;
  schoolIdRef.current = schoolId;
  labelRef.current = label;
  onLostRef.current = onLost;

  const lockIdRef = useRef<string | null>(null);
  const holdForSaveRef = useRef(false);
  const [holding, setHolding] = useState(false);

  const release = useCallback(async () => {
    const lockId = lockIdRef.current;
    const school = schoolIdRef.current;
    const formLabel = labelRef.current;
    lockIdRef.current = null;
    setHolding(false);
    if (!lockId || !school || !formLabel) return;
    try {
      await apiRef.current.DArchiveBulkLock({
        query: { school, label: formLabel, lockId },
      });
    } catch {
      // 해제 요청이 실패해도 잠금은 TTL 안에 풀린다.
    }
  }, []);

  const acquire = useCallback(async () => {
    const school = schoolIdRef.current;
    const formLabel = labelRef.current;
    if (!school || !formLabel) {
      throw new Error("ARCHIVE_BULK_LOCK_UNAVAILABLE");
    }
    const result = await apiRef.current.CArchiveBulkLock({
      data: { school, label: formLabel },
    });
    lockIdRef.current = result.lockId;
    setHolding(true);
    return result.lockId;
  }, []);

  const holdForSave = useCallback(() => {
    holdForSaveRef.current = true;
  }, []);

  const onPopupClosed = useCallback(async () => {
    if (holdForSaveRef.current) return;
    await release();
  }, [release]);

  const finishSave = useCallback(async () => {
    if (!holdForSaveRef.current) return;
    holdForSaveRef.current = false;
    await release();
  }, [release]);

  useEffect(() => {
    if (!holding) return;
    const id = window.setInterval(() => {
      const lockId = lockIdRef.current;
      const school = schoolIdRef.current;
      const formLabel = labelRef.current;
      if (!lockId || !school || !formLabel) return;
      void apiRef.current
        .UArchiveBulkLock({ data: { school, label: formLabel, lockId } })
        .catch((err: unknown) => {
          const status = (err as { response?: { status?: number } }).response
            ?.status;
          if (status !== 409) return;
          lockIdRef.current = null;
          holdForSaveRef.current = false;
          setHolding(false);
          alert(i18n.t("pages:archive.bulk.unlocked"));
          onLostRef.current();
        });
    }, RENEW_MS);
    return () => window.clearInterval(id);
  }, [holding]);

  useEffect(() => {
    return () => {
      const lockId = lockIdRef.current;
      const school = schoolIdRef.current;
      const formLabel = labelRef.current;
      lockIdRef.current = null;
      if (!lockId || !school || !formLabel) return;
      void apiRef.current
        .DArchiveBulkLock({ query: { school, label: formLabel, lockId } })
        .catch(() => {
          // 화면을 떠난 뒤의 해제는 TTL이 대신한다.
        });
    };
  }, []);

  return { acquire, holdForSave, onPopupClosed, finishSave, holding };
}

export function ArchiveBulkLockBanner(props: {
  blocked: boolean;
  holderName: string;
}) {
  if (!props.blocked) return null;
  return (
    <Callout
      type="warning"
      showIcon
      title={i18n.t("pages:archive.bulk.inProgress")}
      description={archiveBulkLockHeldMessage(props.holderName)}
      style={{ marginTop: "12px" }}
    />
  );
}
