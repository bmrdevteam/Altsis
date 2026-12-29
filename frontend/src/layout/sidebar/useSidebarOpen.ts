/**
 * 왼쪽 메뉴의 펼침. 좁은 화면(sidebar.module.scss의 800px)에서는 메뉴가 화면을 다 덮으므로
 * 늘 접힌 채 시작하고 기억하지 않는다. 펼침을 기억하는 것은 넓은 화면뿐이다.
 */
import { useEffect, useState } from "react";
import useMediaQuery from "hooks/useMediaQuery";

const KEY = "AppSidebarStatus";
const COVERS_PAGE = "(max-width: 800px)";

const useSidebarOpen = () => {
  const covers = useMediaQuery(COVERS_PAGE);
  const [pinned, setPinned] = useState(
    () => window.localStorage.getItem(KEY) === "open",
  );
  const [covering, setCovering] = useState(false);

  useEffect(() => {
    window.localStorage.setItem(KEY, pinned ? "open" : "close");
  }, [pinned]);
  useEffect(() => setCovering(false), [covers]);

  return {
    open: covers ? covering : pinned,
    toggle: () => (covers ? setCovering : setPinned)((now) => !now),
    /** 메뉴에서 화면을 고른 뒤: 덮고 있던 메뉴만 접는다 */
    uncover: () => setCovering(false),
  };
};

export default useSidebarOpen;
