import { useMemo, useRef, useState, useLayoutEffect } from "react";
import { useTranslation } from "react-i18next";
import { columnName, sheetsOf, TBook, TBookSheet, usedSize } from "./book";
import { cellText } from "./cellText";
import { conditionPaint } from "./sheetConditions";
import { isDarkColor, readSheetColors } from "./sheetTheme";
import useThemeStamp from "./useThemeStamp";
import { viewStyle } from "./viewStyle";
import style from "./sheetBook.module.scss";

/** 한 번에 그리는 줄 수. 넘으면 「더 보기」로 잇는다. */
const PAGE_ROWS = 300;
/** 이 칸 수까지는 다른 시트도 함께 그려 두어 인쇄에 모두 나온다 */
const PRINT_ALL_CELLS = 5000;
const ROW_HEAD_WIDTH = 40;

type TableProps = { book: TBook; sheet: TBookSheet; dark: boolean; limit: number };

const SheetTable = ({ book, sheet, dark, limit }: TableProps) => {
  const size = usedSize(sheet);
  const rows = Math.min(size.rows, limit);
  const columns = Array.from({ length: size.columns }, (_, c) => c).filter((c) => !sheet.columnData?.[c]?.hd);
  const widthOf = (c: number) => sheet.columnData?.[c]?.w ?? sheet.defaultColumnWidth;
  const { heads, covered } = useMemo(() => {
    const [starts, inside] = [new Map<string, { row: number; col: number }>(), new Set<string>()];
    for (const range of sheet.mergeData || []) {
      starts.set(`${range.startRow}:${range.startColumn}`, { row: range.endRow, col: range.endColumn });
      for (let r = range.startRow; r <= range.endRow; r += 1) {
        for (let c = range.startColumn; c <= range.endColumn; c += 1) {
          if (r !== range.startRow || c !== range.startColumn) inside.add(`${r}:${c}`);
        }
      }
    }
    return { heads: starts, covered: inside };
  }, [sheet]);
  const paint = useMemo(() => conditionPaint(sheet), [sheet]);
  const isHidden = useMemo(() => {
    const filtered = new Set(sheet.filter?.cachedFilteredOut);
    return (r: number) => !!sheet.rowData?.[r]?.hd || filtered.has(r);
  }, [sheet]);
  const shownRows = (from: number, to: number) => {
    let count = 0;
    for (let r = from; r <= Math.min(to, rows - 1); r += 1) if (!isHidden(r)) count += 1;
    return count;
  };

  return (
    <table
      className={style.table}
      style={{ width: columns.reduce((sum, c) => sum + widthOf(c), ROW_HEAD_WIDTH) }}
      data-gridlines={sheet.showGridlines !== 0}
    >
      <colgroup>
        <col className={style.rowHead} style={{ width: ROW_HEAD_WIDTH }} />
        {columns.map((c) => (
          <col key={c} style={{ width: widthOf(c) }} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th aria-hidden="true" />
          {columns.map((c) => (
            <th key={c} scope="col">
              {columnName(c)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, r) => r)
          .filter((r) => !isHidden(r))
          .map((r) => (
            <tr key={r} style={{ height: sheet.rowData?.[r]?.h }}>
              <th scope="row">{r + 1}</th>
              {columns.map((c) => {
                const key = `${r}:${c}`;
                if (covered.has(key)) return null;
                const end = heads.get(key);
                const cell = sheet.cellData[r]?.[c];
                return (
                  <td
                    key={c}
                    style={viewStyle(book, cell, dark, paint?.(r, c))}
                    rowSpan={end ? shownRows(r, end.row) : undefined}
                    colSpan={end ? columns.filter((col) => col >= c && col <= end.col).length : undefined}
                  >
                    {cellText(book, cell)}
                  </td>
                );
              })}
            </tr>
          ))}
      </tbody>
    </table>
  );
};

type Props = {
  book: TBook;
  className?: string;
  /** 인쇄용: 숨긴 것 빼고 모든 시트의 모든 줄을, 흰 종이의 색으로 */
  whole?: boolean;
};

/** 시트를 읽는 칸. 엔진 없이 표로 그려 가볍고, 휴대폰과 인쇄에서도 보인다. */
const SheetView = ({ book, className, whole = false }: Props) => {
  const { t } = useTranslation("editor");
  const root = useRef<HTMLDivElement>(null);
  const sheets = useMemo(() => sheetsOf(book).filter((sheet) => !sheet.hidden), [book]);
  const [activeId, setActiveId] = useState("");
  const [limit, setLimit] = useState(whole ? Infinity : PAGE_ROWS);
  const [dark, setDark] = useState(false);
  const themeStamp = useThemeStamp();
  useLayoutEffect(() => {
    if (root.current && !whole) setDark(isDarkColor(readSheetColors(root.current).background));
  }, [themeStamp, whole]);

  const active = sheets.find((sheet) => sheet.id === activeId) ?? sheets[0];
  const cells = useMemo(
    () => sheets.reduce((sum, sheet) => sum + usedSize(sheet).rows * usedSize(sheet).columns, 0),
    [sheets]
  );
  const printAll = whole || cells <= PRINT_ALL_CELLS;
  const left = active ? usedSize(active).rows - limit : 0;

  return (
    <div ref={root} className={`${style.view} ${className ?? ""}`}>
      {sheets.length > 1 && (
        <div className={style.sheetTabs} role="tablist" aria-label={t("sheet.sheets")}>
          {sheets.map((sheet) => (
            <button
              key={sheet.id}
              type="button"
              role="tab"
              aria-selected={sheet === active}
              onClick={() => {
                setActiveId(sheet.id);
                setLimit(PAGE_ROWS);
              }}
            >
              {sheet.name}
            </button>
          ))}
        </div>
      )}
      {sheets
        .filter((sheet) => sheet === active || printAll)
        .map((sheet) => (
          <section key={sheet.id} className={sheet === active ? style.page : style.printPage} aria-label={sheet.name}>
            {sheets.length > 1 && <h3 className={style.printName}>{sheet.name}</h3>}
            {usedSize(sheet).rows ? (
              <SheetTable book={book} sheet={sheet} dark={dark} limit={sheet === active || whole ? limit : PRINT_ALL_CELLS} />
            ) : (
              <p className={style.empty}>{t("sheet.empty")}</p>
            )}
          </section>
        ))}
      {left > 0 && (
        <button type="button" className={style.more} onClick={() => setLimit((n) => n + PAGE_ROWS)}>
          {t("sheet.more", { n: left })}
        </button>
      )}
    </div>
  );
};

export default SheetView;
