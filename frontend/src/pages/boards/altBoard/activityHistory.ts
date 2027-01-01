/**
 * 활동 탭의 상세 화면(양식 작성·편집, 기록)과 브라우저 기록을 맞추는 규칙.
 *
 * - 목록에서 상세 화면을 열면 기록을 하나 쌓는다(push). 그래야 휴대폰·브라우저의
 *   뒤로 단추가 보드 밖으로 나가지 않고 활동 목록으로 돌아온다.
 * - 상세 화면 안에서 주소만 바뀌면(작성 ↔ 내 응답 등) 기록을 바꿔 끼운다(replace).
 *   이때 "목록에서 들어왔다"는 표시는 그대로 넘긴다.
 * - 화면 안의 뒤로 단추는 목록에서 들어온 경우 기록을 한 칸 되돌린다(-1).
 *   딥링크로 바로 들어온 경우에는 목록 주소로 바꿔 끼운다.
 */

export type TActivityHistoryState = { fromActivityList: true };

export const ACTIVITY_HISTORY_STATE: TActivityHistoryState = {
  fromActivityList: true,
};

/** 주소의 history state가 활동 목록에서 들어왔다는 표시를 갖고 있는지 */
export function cameFromActivityList(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as { fromActivityList?: unknown }).fromActivityList === true
  );
}

/** 지금 주소가 상세 화면이 아닌 활동 목록인지 (?form=, ?sheet= 둘 다 없음) */
export function isActivityListUrl(params: URLSearchParams): boolean {
  return !params.has("form") && !params.has("sheet");
}

export type TActivityOpenNav = {
  replace: boolean;
  state: TActivityHistoryState | undefined;
};

/** 상세 화면을 열거나 상세 화면 안에서 주소를 바꿀 때 쓸 navigate 옵션 */
export function getActivityOpenNav(
  onList: boolean,
  currentState: unknown
): TActivityOpenNav {
  if (onList) return { replace: false, state: ACTIVITY_HISTORY_STATE };
  return {
    replace: true,
    state: cameFromActivityList(currentState)
      ? ACTIVITY_HISTORY_STATE
      : undefined,
  };
}

/**
 * 활동에 보이지 않는 양식(앱)을 가리키는 form·sheet 파라미터를 지운다.
 * 바꾼 것이 있으면 true. 바꿀 것이 없을 때 주소를 건드리지 않게 하려는 용도.
 */
export function removeHiddenActivityParams(
  params: URLSearchParams,
  hiddenIds: ReadonlySet<string>
): boolean {
  const formId = params.get("form");
  const sheetId = params.get("sheet");
  const hidesForm = !!formId && hiddenIds.has(formId);
  const hidesSheet = !!sheetId && hiddenIds.has(sheetId);
  if (hidesForm) {
    params.delete("form");
    params.delete("mode");
    params.delete("row");
  }
  if (hidesSheet) {
    params.delete("sheet");
    params.delete("row");
    params.delete("edit");
  }
  return hidesForm || hidesSheet;
}

/** 활동 탭의 상세 화면만 쓰는 주소 파라미터. 다른 탭으로 옮기면 지운다. */
export const ACTIVITY_PARAMS = ["sheet", "form", "mode", "approval", "row", "edit", "from"] as const;

/**
 * 주소에서 파라미터를 지운다. 지운 것이 있으면 true.
 * 주소를 고칠 때는 해시와 기록 표시(state)를 지키는 쪽(AltBoardView의 updateLiveSearchParams)과 함께 쓴다 —
 * react-router의 setSearchParams는 해시를 지워서, 탭이 첫 탭으로 돌아간다(#2574).
 */
export function removeParams(
  params: URLSearchParams,
  names: readonly string[]
): boolean {
  let changed = false;
  for (const name of names) {
    if (!params.has(name)) continue;
    params.delete(name);
    changed = true;
  }
  return changed;
}

/** 상세 화면에서 목록으로 돌아갈 때: 기록을 되돌릴지("pop"), 바꿔 끼울지("replace") */
export function getActivityBackNav(currentState: unknown): "pop" | "replace" {
  return cameFromActivityList(currentState) ? "pop" : "replace";
}
