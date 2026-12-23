import { useContext, useEffect, useRef } from "react";
import { UNSAFE_NavigationContext } from "react-router-dom";
import i18n from "i18n";

/** 나가기 전에 묻는 글. 부를 때의 화면 언어로 찾는다. */
export const leaveMessage = (): string => i18n.t("common:leaveMessage");

/** 다른 화면으로 가는 이동인지(같은 주소 안의 ?·# 변경은 제외) */
export const leavesPage = (to: any, currentPath = window.location.pathname) => {
  const pathname =
    typeof to === "string" ? to.split(/[?#]/)[0] : to?.pathname;
  return pathname !== undefined && pathname !== "" && pathname !== currentPath;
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
export const leavesTab = (to: any) => leavesPage(to) || hashOf(to) !== hashOf(window.location.hash) || tabOf(to) !== tabOf(window.location.search);

/**
 * 저장하지 않은 변경이 있을 때 나가기 전에 묻는다.
 *
 * - 탭 닫기·새로고침·외부 링크: 브라우저의 beforeunload 확인 창.
 * - 앱 안 이동(메뉴, 머리글의 뒤로 화살표, navigate()): confirm 창.
 *   앱은 useBlocker가 없는 <BrowserRouter>를 쓰므로 router navigator의
 *   push/replace를 감싼다.
 *
 * 브라우저 자체의 뒤로/앞으로 버튼(popstate)은 막지 않는다.
 *
 * isDirty는 매번 최신 값을 읽도록 함수로 받는다.
 */
export default function useLeaveGuard(
  isDirty: () => boolean,
  enabled = true,
  message?: string,
  leaves: (to: any) => boolean = leavesPage
) {
  const { navigator } = (useContext(UNSAFE_NavigationContext) as any) || {}; // 라우터 밖(시험)에서도 쓸 수 있게
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  const leavesRef = useRef(leaves);
  leavesRef.current = leaves;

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
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (originalPush) navigator.push = originalPush;
      if (originalReplace) navigator.replace = originalReplace;
    };
  }, [enabled, navigator, message]);
}
