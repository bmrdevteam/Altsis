import i18n from "i18n";
import { KeyboardEvent, PointerEvent, useRef } from "react";
import Svg from "assets/svg/Svg";
import style from "./archiveTable.module.scss";

type Props = {
  text: string;
  className?: string;
  width: number;
  sort?: "asc" | "desc";
  onSort: () => void;
  onWidth: (width: number, keep: boolean) => void;
  /** 내용에 맞춘 너비 */
  fitWidth: () => number;
};

const STEP = 12;

/** 열 머리: 누르면 차례를 바꾸고, 오른쪽 끝을 끌면 너비가 바뀐다. 손잡이를 두 번 누르면 내용에 맞춘다. */
const ColumnHead = ({ text, className, width, sort, onSort, onWidth, fitWidth }: Props) => {
  const drag = useRef<{ x: number; width: number; now: number } | null>(null);

  const start = (e: PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, width, now: width };
  };
  const move = (e: PointerEvent<HTMLSpanElement>) => {
    if (!drag.current) return;
    drag.current.now = drag.current.width + e.clientX - drag.current.x;
    onWidth(drag.current.now, false);
  };
  const end = () => {
    const done = drag.current;
    drag.current = null;
    if (done && done.now !== done.width) onWidth(done.now, true);
  };
  const byKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -STEP, ArrowRight: STEP }[e.key];
    if (!step) return;
    e.preventDefault();
    onWidth(width + step, true);
  };

  return (
    <th className={className} aria-sort={sort ? (sort === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" className={style.sort} onClick={onSort} title={text}>
        <span>{text}</span>
        {sort && <Svg type={sort === "asc" ? "chevronUp" : "chevronDown"} width="14px" height="14px" />}
      </button>
      <span
        className={style.handle}
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={Math.round(width)}
        aria-label={i18n.t("pages:archive.table.widthOf", { name: text })}
        tabIndex={0}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => onWidth(fitWidth(), true)}
        onKeyDown={byKey}
      />
    </th>
  );
};

export default ColumnHead;
