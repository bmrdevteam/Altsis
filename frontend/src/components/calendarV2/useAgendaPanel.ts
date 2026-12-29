/** 일정 화면의 옆 패널(오늘·메모·알림·다가오는 일정)을 열고 닫는다. */
import { useRef, useState } from "react";
import useIsNarrow from "hooks/useIsNarrow";
import useUnreadNotificationCount from "hooks/useUnreadNotificationCount";

/** 숨겼는지 브라우저에 기억한다. 나란히 놓이는 너비에서만 쓴다 */
const HIDDEN_KEY = "altsis.schedulePanelHidden";
/** 이보다 넓어야 달력(600px)과 패널(300px)을 나란히 둔다 */
const BESIDE_WIDTH = 920;

/**
 * 넓으면 달력 옆에, 좁으면(휴대폰) 달력 자리에 편다. 좁을 때는 늘 달력으로 시작한다.
 * @param isOffered 이 화면에 패널이 있는가(새 디자인의 내 일정)
 */
const useAgendaPanel = (isOffered: boolean) => {
  const layoutRef = useRef<HTMLDivElement>(null);
  const isNarrow = useIsNarrow(layoutRef, BESIDE_WIDTH);
  const [isHidden, setIsHidden] = useState(() => window.localStorage.getItem(HIDDEN_KEY) === "1");
  const [isInPlace, setIsInPlace] = useState(false);
  const isOpen = isNarrow ? isInPlace : !isHidden;
  const unread = useUnreadNotificationCount(isOffered && !isOpen);

  const toggle = () => {
    if (isNarrow) setIsInPlace(!isInPlace);
    else {
      window.localStorage.setItem(HIDDEN_KEY, isHidden ? "0" : "1");
      setIsHidden(!isHidden);
    }
  };

  return {
    layoutRef,
    isNarrow,
    isOpen,
    /** 닫혀 있을 때 여는 단추에 다는 안 읽은 알림 수 */
    unreadCount: isOpen ? 0 : unread,
    toggle,
    /** 패널이 달력 자리에 있으면 달력을 다시 보인다 */
    showCalendar: () => setIsInPlace(false),
  };
};

export default useAgendaPanel;
