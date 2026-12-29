import { useEffect, useRef } from "react";

/**
 * 주소의 ?item=항목이름이면 그 기록 항목 편집 창을 연다(Alter 바로가기 「「…」 기록 항목 열기」, #1159 49R).
 * 목록을 읽은 뒤 한 번만 연다. 창을 닫고 목록이 다시 그려져도 또 열지 않는다.
 */
export default function useOpenItemFromUrl(
  items: { label: string }[] | undefined,
  open: (idx: number) => void
) {
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !items?.length) return;
    const want = new URLSearchParams(window.location.search).get("item");
    if (!want) return;
    opened.current = true;
    const idx = items.findIndex((item) => item.label === want);
    if (idx !== -1) open(idx);
  }, [items]);
}
