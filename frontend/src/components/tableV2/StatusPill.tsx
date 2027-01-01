import { CSSProperties } from "react";
import { cellInkStyle } from "./cellInk";
import { rowForHandler } from "./rowForHandler";
import type { TTableHeader } from "./Table";
import style from "./table.module.scss";

type Props = { status: NonNullable<TTableHeader["status"]>[string]; font: CSSProperties; row: any };

/** 상태 칸의 이름표. 누를 일이 있을 때만 단추다 */
const StatusPill = ({ status, font, row }: Props) => {
  const { text, color, background, onClick } = status;
  const look: CSSProperties = { ...cellInkStyle(color), border: "1px solid", padding: "4px", ...font, borderRadius: "4px", background };
  if (!onClick)
    return (
      <span className={style.cell_pill} style={look}>
        {text}
      </span>
    );
  return (
    <button type="button" className={`${style.cell_pill} ${style.cell_button}`} style={look} onClick={() => onClick(rowForHandler(row))}>
      {text}
    </button>
  );
};

export default StatusPill;
