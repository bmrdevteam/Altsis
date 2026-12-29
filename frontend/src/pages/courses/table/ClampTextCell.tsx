import { useLayoutEffect, useRef, useState } from "react";
import i18n from "i18n";
import style from "./table.module.scss";

/** maxLines clamp: 실제로 잘린 경우에만 더보기 표시 */
const ClampTextCell = ({
  text,
  maxLines,
  isExpanded,
  onToggle,
  fluid,
}: {
  text: unknown;
  maxLines: number;
  isExpanded: boolean;
  onToggle: () => void;
  /** 칸 너비를 표가 정한다 */
  fluid: boolean;
}) => {
  const textRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || isExpanded) return;

    const measure = () => {
      setOverflows(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, maxLines, isExpanded]);

  const showToggle = overflows || isExpanded;

  return (
    <td
      style={{
        whiteSpace: "normal",
        wordBreak: "break-word",
        cursor: showToggle ? "pointer" : "default",
        verticalAlign: "top",
        minWidth: fluid ? undefined : "200px",
        maxWidth: "none",
      }}
      className={style.item}
      title={showToggle && !isExpanded ? String(text) : undefined}
      onClick={() => {
        if (showToggle) onToggle();
      }}
    >
      <div
        ref={textRef}
        className={isExpanded ? style.clampTextExpanded : style.clampText}
        style={isExpanded ? undefined : { WebkitLineClamp: maxLines }}
      >
        {text as any}
      </div>
      {showToggle && (
        <div className={style.clampHint}>{isExpanded ? i18n.t("courses:table.fold") : i18n.t("courses:table.more")}</div>
      )}
    </td>
  );
};

export default ClampTextCell;
