/** 표만 쓰는 「응답 문서」: 칸을 바로 눌러 쓰고, 셈하는 열은 저절로 채운다. 답은 마크다운 표 그대로 저장한다. */
import { ClipboardEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import type { TAltFormField } from "types/altForm";
import { fillProducts, productOf, readTable, TTable, writeTable } from "utils/activityCalc";
import style from "./answers.module.scss";

type Props = {
  field: TAltFormField;
  /** 표 하나로 읽히는 글(readTable) */
  value: string;
  onChange: (markdown: string) => void;
};

const shownCell = (cell: string) => cell.replace(/\\([|\\])/g, "$1").replace(/<br\s*\/?>/gi, " ");
/** 「4200」은 쓰고 나오면 「4,200」으로 */
const groupedCell = (text: string) => (/^\d{4,}$/.test(text.trim()) ? Number(text).toLocaleString("en-US") : text);
const savedCell = (text: string) => text.replace(/[|\\]/g, "\\$&").replace(/\s*\n\s*/g, " ");

const TableAnswer = ({ field, value, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const box = useRef<HTMLDivElement>(null);
  const sent = useRef(value);
  /** 쓰는 중인 칸의 끝 빈칸이 지워지지 않게 쓴 그대로 들고 있는다 */
  const [table, setTable] = useState<TTable>(() => readTable(value)!);
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    const next = readTable(value);
    if (next) setTable(next);
  }, [value]);

  const product = productOf(field);
  const numbers = product ? [product.left, product.right, product.target] : [];
  const auto = product ? table.heads.indexOf(product.target) : -1;

  const change = (rows: string[][]) => {
    const markdown = fillProducts(field, writeTable({ ...table, rows }));
    const counted = readTable(markdown)!.rows;
    setTable({ ...table, rows: rows.map((row, y) => row.map((cell, x) => (x === auto ? counted[y][x] : cell))) });
    sent.current = markdown;
    onChange(markdown);
  };
  const blank = () => table.heads.map(() => "");
  const write = (y: number, x: number, text: string) => change(table.rows.map((row, at) => (at === y ? row.map((cell, to) => (to === x ? savedCell(text) : cell)) : row)));

  const focusCell = (y: number, x: number) => box.current?.querySelector<HTMLInputElement>(`[data-cell="${y}:${x}"]`)?.focus();
  const addRow = () => {
    change([...table.rows, blank()]);
    window.setTimeout(() => focusCell(table.rows.length, 0));
  };
  /** 엑셀에서 복사한 칸 여럿은 자리를 맞춰 나눠 넣는다 */
  const paste = (event: ClipboardEvent, y: number, x: number) => {
    const lines = event.clipboardData.getData("text/plain").replace(/\r/g, "").replace(/\n$/, "").split("\n");
    if (lines.length < 2 && !lines[0].includes("\t")) return;
    event.preventDefault();
    const rows = table.rows.map((row) => [...row]);
    lines.forEach((line, down) => {
      while (rows.length <= y + down) rows.push(blank());
      line.split("\t").forEach((text, right) => {
        if (x + right < table.heads.length) rows[y + down][x + right] = savedCell(text.trim());
      });
    });
    change(rows);
  };
  /** Enter는 아래 칸으로 */
  const onKeyDown = (event: KeyboardEvent, y: number, x: number) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (y + 1 < table.rows.length) focusCell(y + 1, x);
    else addRow();
  };

  return (
    <div className={style.table} ref={box}>
      <table>
        <thead>
          <tr>
            {table.heads.map((head, x) => (
              <th key={x} data-number={numbers.includes(head) ? "" : undefined}>
                {shownCell(head)}
              </th>
            ))}
            <td aria-hidden="true" />
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, y) => (
            <tr key={y}>
              {row.map((cell, x) => {
                const head = shownCell(table.heads[x]);
                const isNumber = numbers.includes(table.heads[x]);
                return (
                  <td key={x} data-label={head} data-number={isNumber ? "" : undefined} data-auto={x === auto ? "" : undefined}>
                    {x === auto ? (
                      <output>{cell}</output>
                    ) : (
                      <input
                        data-cell={`${y}:${x}`}
                        aria-label={t("table.cell", { n: y + 1, column: head })}
                        inputMode={isNumber ? "decimal" : undefined}
                        value={shownCell(cell)}
                        onChange={(event) => write(y, x, event.target.value)}
                        onBlur={() => isNumber && write(y, x, groupedCell(shownCell(cell)))}
                        onPaste={(event) => paste(event, y, x)}
                        onKeyDown={(event) => onKeyDown(event, y, x)}
                      />
                    )}
                  </td>
                );
              })}
              <td className={style.rowEnd}>
                <button
                  type="button"
                  className={style.iconButton}
                  aria-label={t("table.removeRow", { n: y + 1 })}
                  title={t("table.removeRow", { n: y + 1 })}
                  disabled={table.rows.length < 2}
                  onClick={() => change(table.rows.filter((_row, at) => at !== y))}
                >
                  <Svg type="x" width="16px" height="16px" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className={style.addRow} onClick={addRow}>
        + {t("table.addRow")}
      </button>
    </div>
  );
};

export default TableAnswer;
