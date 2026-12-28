import { useEffect, useRef } from "react";
import style from "./signup.module.scss";
import type { TSeatNotice } from "./useSignupSeats";

/** 내는 사이에 자리가 찼을 때의 안내. 단추가 아래에 있어도 보이게 그 자리로 옮겨 간다. */
const SeatNotice = ({ notice }: { notice: TSeatNotice | null }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (notice) ref.current?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [notice]);
  if (!notice) return null;
  return (
    <div ref={ref} role="alert" className={style.notice}>
      <strong>{notice.title}</strong>
      <span>{notice.hint}</span>
    </div>
  );
};

export default SeatNotice;
