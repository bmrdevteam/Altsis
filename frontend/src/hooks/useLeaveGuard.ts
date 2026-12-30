import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import { UNSAFE_LocationContext, UNSAFE_NavigationContext } from "react-router-dom";
import i18n from "i18n";
import { addPopGate } from "utils/popGate";

/** 나가기 전에 묻는 글. 부를 때의 화면 언어로 찾는다. */
export const leaveMessage = (): string => i18n.t("common:leaveMessage");

/** 떠나는 자리. 뒤로 가기는 주소가 먼저 바뀐 뒤에 알게 되므로, 그때는 바뀌기 전 주소를 넘긴다. */
export type TPlace = { pathname: string; search: string; hash: string };

/** 다른 화면으로 가는 이동인지(같은 주소 안의 ?·# 변경은 제외) */
export const leavesPage = (to: any, from: Pick<TPlace, "pathname"> = window.location) => {
  const pathname =
    typeof to === "string" ? to.split(/[?#]/)[0] : to?.pathname;
  return pathname !== undefined && pathname !== "" && pathname !== from.pathname;
};

const hashOf = (to: any) => {
  const raw = typeof to === "string" ? (to.includes("#") ? to.slice(to.indexOf("#")) : "") : to?.hash ?? "";
  try { return decodeURIComponent(String(raw).replace(/^#/, "")); } catch { return String(raw).replace(/^#/, ""); }
};
const tabOf = (to: any) => {
  const raw = typeof to === "string" ? (to.includes("?") ? to.slice(to.indexOf("?")).split("#")[0] : "") : to?.search ?? "";
  return new URLSearchParams(raw).get("tab") ?? "";
};
/** 탭 안의 편집 화면용: 다른 화면뿐 아니라 다른 탭(# 변경, 설정 화면처럼 ?tab= 변경)으로 가는 것도 떠나는 것으로 본다(#2572 #2650). */
export const leavesTab = (to: any, from: TPlace = window.location) =>
  leavesPage(to, from) || hashOf(to) !== hashOf(from.hash) || tabOf(to) !== tabOf(from.search);

const placeNow = (): TPlace => {
  const { pathname, search, hash } = window.location;
  return { pathname, search, hash };
};
/** 라우터가 기록 칸마다 적어 두는 차례 */
const stepOf = (state: any): number | null => (typeof state?.idx === "number" ? state.idx : null);

/** 지금 열린 화면·창들이 등록한 「저장하지 않은 것이 있는가」 */
const guards = new Set<() => boolean>();
/** 다른 화면으로 옮기면 사라질 글이 있는가. 사용자가 누르지 않은 이동(Alter가 화면을 여는 것)은 먼저 이것을 본다. */
export const hasUnsavedWork = (): boolean => Array.from(guards).some((dirty) => dirty());

/**
 * 저장하지 않은 변경이 있을 때 나가기 전에 묻는다.
 *
 * - 탭 닫기·새로고침·외부 링크: 브라우저의 beforeunload 확인 창.
 * - 앱 안 이동(메뉴, 머리글의 뒤로 화살표, navigate()): confirm 창.
 *   앱은 useBlocker가 없는 <BrowserRouter>를 쓰므로 router navigator의
 *   push/replace를 감싼다.
 *
 * - 브라우저의 뒤로/앞으로 버튼: 이미 옮겨 간 뒤에 알게 되므로, 라우터보다 먼저 듣고 묻는다(utils/popGate.ts). 남기로 하면
 *   라우터에는 알리지 않고 있던 칸으로 되돌려, 화면과 쓰던 글이 그대로 남는다.
 *   라우터가 적지 않은 칸(차례를 모르는 칸)으로 가는 것은 되돌릴 수 없어 막지 않는다.
 *
 * isDirty는 매번 최신 값을 읽도록 함수로 받는다.
 */
export default function useLeaveGuard(
  isDirty: () => boolean,
  enabled = true,
  message?: string,
  leaves: (to: any, from?: TPlace) => boolean = leavesPage
) {
  const { navigator } = (useContext(UNSAFE_NavigationContext) as any) || {}; // 라우터 밖(시험)에서도 쓸 수 있게
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  const leavesRef = useRef(leaves);
  leavesRef.current = leaves;
  const location = (useContext(UNSAFE_LocationContext) as any)?.location;
  /** 화면이 지금 보이는 기록 칸 */
  const hereRef = useRef({ place: placeNow(), step: stepOf(window.history.state) });
  useLayoutEffect(() => {
    hereRef.current = { place: placeNow(), step: stepOf(window.history.state) };
  }, [location]);

  useEffect(() => {
    if (!enabled) return;

    const dirty = () => {
      try {
        return !!isDirtyRef.current();
      } catch {
        return false;
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    guards.add(dirty);

    const removePopGate = addPopGate((e) => {
      const { place, step } = hereRef.current;
      const next = stepOf(e.state);
      if (step === null || next === null || next === step) return null;
      if (!leavesRef.current(placeNow(), place) || !dirty() || window.confirm(message ?? leaveMessage())) return null;
      return step - next;
    });

    const originalPush = navigator?.push;
    const originalReplace = navigator?.replace;
    const guard =
      (original: (...args: any[]) => void) =>
      (...args: any[]) => {
        if (leavesRef.current(args[0]) && dirty() && !window.confirm(message ?? leaveMessage())) {
          return;
        }
        original.apply(navigator, args);
      };
    if (originalPush) navigator.push = guard(originalPush);
    if (originalReplace) navigator.replace = guard(originalReplace);

    return () => {
      guards.delete(dirty);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      removePopGate();
      if (originalPush) navigator.push = originalPush;
      if (originalReplace) navigator.replace = originalReplace;
    };
  }, [enabled, navigator, message]);
}
