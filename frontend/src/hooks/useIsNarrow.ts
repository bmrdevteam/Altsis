import { RefObject, useLayoutEffect, useState } from "react";

/** 요소가 실제로 받은 너비가 limit 이하인가. 뷰포트가 아니라 요소를 본다: 옆 패널이 붙으면 넓은 화면에서도 본문이 좁아진다. */
const useIsNarrow = (box: RefObject<HTMLElement>, limit: number): boolean => {
  const [isNarrow, setIsNarrow] = useState(false);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const measure = () => {
      const { width } = element.getBoundingClientRect();
      // 가려져 있으면(너비 0) 앞서 잰 것을 둔다.
      if (width > 0) setIsNarrow(width <= limit);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box, limit]);

  return isNarrow;
};

export default useIsNarrow;
