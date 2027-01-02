/**
 * @file 표의 카드 보기: 휴대폰에서 줄마다 카드 한 장. 칸 너비 합이 화면보다 넓은 표는 뒤쪽 칸이 잘리고 이름이 쪼개졌다.
 * 어느 칸이 카드의 어디에 놓이는지는 머리의 `card`가 정한다. 정하지 않은 칸(번호, _id)은 카드에 없다.
 * 찾기·쪽수·내려받기와 정렬·선택 상태는 Table이 들고, 여기서는 그리기만 한다. 값을 고치는 칸은 다루지 않는다.
 */
import { ReactNode } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { cellInkStyle } from "./cellInk";
import { rowForHandler } from "./rowForHandler";
import type { TTableHeader } from "./Table";
import style from "./tableCards.module.scss";

/**
 * title: 이름 · sub: 이름 아래 한 줄 · badge: 오른쪽 상태(보통 상태는 빼고. 누를 수 있는 상태는 단추) ·
 * open: 카드를 누르면 할 일(없으면 이름 칸의 할 일) · action: 오른쪽 단추
 */
export type TCardSlot = "title" | "sub" | "badge" | "open" | "action";

/** 카드로 그릴 수 있는 표인가: 이름이 될 칸을 정해 둔 표만 */
export const hasCards = (header: TTableHeader[]) =>
  header.some((column) => column.card === "title");

type Row = Record<string, any>;

type Props = {
  header: TTableHeader[];
  rows: Row[];
  /** 정렬 단추를 보일지. 한눈에 들어오는 목록이면 찾기로 넉넉하다 */
  sortable: boolean;
  orderBy: string;
  order: "asc" | "desc";
  onSort: (column: TTableHeader) => void;
  onCheck: (row: Row) => void;
  onCheckAll: () => void;
};

/** named면 이름을 옆에 적는다 */
const Check = ({ on, label, named, onClick }: { on: boolean; label: string; named?: boolean; onClick: () => void }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={on}
    aria-label={label}
    className={`${style.check} ${named ? style.checkAll : ""}`}
    onClick={onClick}
  >
    <Svg type={on ? "checkboxChecked" : "checkbox"} width="20px" height="20px" />
    {named && label}
  </button>
);

const TableCards = ({ header, rows, sortable, orderBy, order, onSort, onCheck, onCheckAll }: Props) => {
  const at = (slot: TCardSlot) => header.filter((column) => column.card === slot);
  const [title] = at("title");
  const open = at("open")[0] ?? (title.onClick ? title : undefined);
  const subs = at("sub");
  const badges = at("badge");
  const actions = at("action");
  const checks = header.some((column) => column.type === "checkbox");

  /** 한 칸의 글. 상태 칸은 정해 둔 이름으로 */
  const textOf = (column: TTableHeader, row: Row): ReactNode => {
    if (column.cardText) return column.cardText(row);
    const value = row[`${column.key}`];
    return column.type === "status" ? column.status?.[`${value}`]?.text ?? value : value;
  };

  const statusOf = (column: TTableHeader, row: Row) => column.status?.[`${row[`${column.key}`]}`];

  const main = (row: Row) => (
    <>
      {title.lead?.(row)}
      <span className={style.text}>
        <span className={style.title}>{textOf(title, row)}</span>
        {subs.length > 0 && (
          <span className={style.sub}>
            {subs.map((column) => textOf(column, row)).filter(Boolean).join(" · ")}
          </span>
        )}
      </span>
      {badges.map((column) => {
        const status = statusOf(column, row);
        return !status || status.usual || status.onClick ? null : (
          <span key={column.key} className={style.badge} style={cellInkStyle(status.color)}>
            {status.text}
          </span>
        );
      })}
    </>
  );

  return (
    <>
      {(checks || sortable) && <div className={style.columns}>
        {checks && (
          <Check
            on={rows.length > 0 && rows.every((row) => row.tableRowChecked)}
            label={i18n.t("common:ui.table.checkAll")}
            named
            onClick={onCheckAll}
          />
        )}
        {sortable && [title, ...subs, ...badges].map((column) => (
          <button key={column.key} type="button" className={style.sort} aria-pressed={orderBy === column.key} onClick={() => onSort(column)}>
            {column.text}
            {orderBy === column.key && <Svg type={order === "asc" ? "chevronUp" : "chevronDown"} width="16px" height="16px" />}
          </button>
        ))}
      </div>}
      {rows.length > 0 && <ul className={style.cards}>
        {rows.map((row) => (
          <li key={row._id || row.tableRowIndex} className={style.card}>
            {checks && <Check on={!!row.tableRowChecked} label={`${row[`${title.key}`]}`} onClick={() => onCheck(row)} />}
            {open ? (
              <button type="button" className={style.main} onClick={() => open.onClick?.(rowForHandler(row))}>
                {main(row)}
                <span className={style.chevron}>
                  <Svg type="chevronRight" width="20px" height="20px" />
                </span>
              </button>
            ) : (
              <div className={style.main}>{main(row)}</div>
            )}
            {badges.map((column) => {
              const status = statusOf(column, row);
              return !status?.onClick ? null : (
                <button
                  key={column.key}
                  type="button"
                  className={style.action}
                  style={cellInkStyle(status.color)}
                  onClick={() => status.onClick?.(rowForHandler(row))}
                >
                  {status.text}
                </button>
              );
            })}
            {actions.map((column) => (
              <button
                key={column.key}
                type="button"
                className={style.action}
                style={cellInkStyle(column.btnStyle?.color)}
                onClick={() => column.onClick?.(rowForHandler(row))}
              >
                {column.text}
              </button>
            ))}
          </li>
        ))}
      </ul>}
    </>
  );
};

export default TableCards;
