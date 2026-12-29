import i18n from "i18n";
import { useEffect, useMemo, useRef } from "react";
import useLeaveGuard, { leaveMessage } from "hooks/useLeaveGuard";
import { TAltSheetRow } from "types/altSheet";
import { isRowConflict, rowConflictMessage } from "utils/postConflict";

/** 쓰던 응답을 두고 나갈 때 묻는 말 */
export const formLeaveMessage = (): string => i18n.t("forms:misc.leave");

type Input = {
  isLoading: boolean;
  /** 작성 중이거나 제출한 응답을 고치는 중 */
  editing: boolean;
  fields?: { _id: string; type: string }[];
  /** 작성 대상(보기 모드·행)이 바뀌면 고친 표시를 지운다 */
  resetKey: string;
};

type Extra = { baseUpdatedAt?: string | null; force?: boolean };

const latest = (a?: string | null, b?: string | null) => {
  const ta = a ? new Date(a).getTime() : NaN;
  const tb = b ? new Date(b).getTime() : NaN;
  if (Number.isNaN(ta)) return b ?? null;
  if (Number.isNaN(tb)) return a ?? null;
  return ta >= tb ? a! : b!;
};

/**
 * 양식 응답 화면의 나가기 경고와 동시 수정 감지.
 *
 * - 이번에 들어와서 사용자가 직접 고친 것이 있으면 다른 화면으로 가거나 탭을 닫을 때 묻는다.
 *   응답 문서는 편집기가 불러오기·변환으로 내보내는 값이 있어 onUserEdit로만 센다.
 * - 기존 행을 저장할 때 불러온 _updatedAt을 보내고, 그사이 다른 곳에서 저장됐으면 덮어쓸지 묻는다.
 *   이 화면이 저장해 받은 _updatedAt을 기억해 두어, 아직 목록이 갱신되지 않은 행으로 저장해도
 *   자기 저장과 충돌하지 않게 한다.
 */
export default function useFormResponseGuard({
  isLoading,
  editing,
  fields,
  resetKey,
}: Input) {
  const editedRef = useRef(false);
  const knownRef = useRef<Record<string, string | null>>({});
  const stateRef = useRef({ isLoading, editing });
  stateRef.current = { isLoading, editing };

  const docFieldIds = useMemo(
    () =>
      new Set(
        (fields || [])
          .filter((f) => f.type === "docResponse")
          .map((f) => f._id),
      ),
    [fields],
  );

  useEffect(() => {
    editedRef.current = false;
  }, [resetKey]);

  useLeaveGuard(
    () =>
      !stateRef.current.isLoading &&
      stateRef.current.editing &&
      editedRef.current,
    !isLoading,
    formLeaveMessage(),
  );

  const remember = (row?: TAltSheetRow | null) => {
    if (row?._id) knownRef.current[row._id] = row._updatedAt ?? null;
  };

  return {
    /** 화면 안에서 다른 응답으로 넘어가거나 목록으로 나가기 전에: 고친 것이 있으면 묻는다(#2622). */
    confirmLeave: () =>
      !(stateRef.current.editing && editedRef.current) || window.confirm(leaveMessage()),
    /** setValue에서 부른다. 응답 문서 칸은 noteUserEdit로 센다. */
    noteChange: (fieldId: string) => {
      if (!docFieldIds.has(fieldId)) editedRef.current = true;
    },
    noteUserEdit: () => {
      editedRef.current = true;
    },
    /**
     * 충돌을 확인하며 저장한다. target이 없으면(새 응답) 예전처럼 저장한다.
     * 덮어쓰기를 취소하면 null.
     */
    save: async (
      target: TAltSheetRow | null | undefined,
      call: (extra: Extra) => Promise<{ row: TAltSheetRow }>,
    ) => {
      let extra: Extra = {};
      if (target?._id) {
        extra = {
          baseUpdatedAt: latest(
            knownRef.current[target._id],
            target._updatedAt,
          ),
        };
      }
      let result;
      try {
        result = await call(extra);
      } catch (err: any) {
        if (!target?._id || !isRowConflict(err)) throw err;
        if (!window.confirm(rowConflictMessage(err.response.data.updatedAt))) {
          return null;
        }
        result = await call({ ...extra, force: true });
      }
      remember(result?.row);
      editedRef.current = false;
      return result;
    },
    remember,
  };
}
