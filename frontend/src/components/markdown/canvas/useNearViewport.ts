import { useEffect, useState, type RefObject } from "react";

/**
 * 요소가 화면 근처(margin 안)에 한 번이라도 들어오면 true가 되고, 그 뒤로는 계속 true다.
 *
 * srcdoc iframe은 loading="lazy"가 적용되지 않으므로(HTML 표준상 src iframe만 해당)
 * 글에 캔버스가 여러 개 있어도 화면에 가까운 것만 실행되도록 직접 늦춘다.
 * 한 번 실행된 캔버스는 스크롤로 벗어나도 내리지 않는다(안에서 바꾼 상태 유지).
 * IntersectionObserver가 없는 환경에서는 바로 true다.
 */
export function useNearViewport(
  ref: RefObject<Element>,
  rootMargin = "300px 0px"
): boolean {
  const [near, setNear] = useState(
    () => typeof window === "undefined" || !("IntersectionObserver" in window)
  );

  useEffect(() => {
    if (near) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near, ref, rootMargin]);

  return near;
}
