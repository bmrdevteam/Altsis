import { useContext, useEffect } from "react";
import { UNSAFE_NavigationContext } from "react-router-dom";
import useEditorStore from "../store/useEditorStore";

const LEAVE_MESSAGE =
  "저장하지 않은 변경사항이 있습니다. 저장하지 않고 나가시겠습니까?";

/**
 * Warn before leaving the editor with unsaved changes.
 *
 * - Tab close / reload / external link: the browser's own beforeunload prompt.
 * - In-app navigation (menu, back arrow in the header, navigate()): a confirm
 *   dialog. The app uses <BrowserRouter>, which has no useBlocker, so this
 *   wraps the router's navigator push/replace instead.
 *
 * The browser's own Back/Forward buttons (popstate) are not intercepted.
 */
export default function useUnsavedChangesGuard(enabled: boolean) {
  const { navigator } = useContext(UNSAFE_NavigationContext) as any;

  useEffect(() => {
    if (!enabled) return;

    const isDirty = () => useEditorStore.getState().getIsDirty();

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    const originalPush = navigator?.push;
    const originalReplace = navigator?.replace;
    const leavesPage = (to: any) => {
      const pathname =
        typeof to === "string" ? to.split(/[?#]/)[0] : to?.pathname;
      return (
        pathname !== undefined &&
        pathname !== "" &&
        pathname !== window.location.pathname
      );
    };
    const guard =
      (original: (...args: any[]) => void) =>
      (...args: any[]) => {
        if (
          leavesPage(args[0]) &&
          isDirty() &&
          !window.confirm(LEAVE_MESSAGE)
        ) {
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
  }, [enabled, navigator]);
}
