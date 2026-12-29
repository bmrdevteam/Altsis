import { ReactNode, useMemo, useRef, useState, useLayoutEffect } from "react";
import { useTranslation } from "react-i18next";
import { columnName, columnSize, printsLines, sheetsOf, shownSize, TBook, TBookLink, TBookSheet, usedSize } from "./book";
import { cellText } from "./cellText";
import { chartDataIn } from "./chart";
import SheetChart from "./SheetChart";
import { conditionPaint } from "./sheetConditions";
import { isDarkColor, readSheetColors } from "./sheetTheme";
import useThemeStamp from "./useThemeStamp";
import { viewStyle } from "./viewStyle";
import { isOpenable } from "./xlsxLinks";
import style from "./sheetBook.module.scss";

/** 한 번에 그리는 줄 수. 넘으면 「더 보기」로 잇는다. */
const PAGE_ROWS = 300;
/** 이 칸 수까지는 다른 시트도 함께 그려 두어 인쇄에 모두 나온다 */
const PRINT_ALL_CELLS = 5000;
const ROW_HEAD_WIDTH = 40;

/** A4에서 여백을 뺀 너비(px) */
const PAPER = { portrait: 718, landscape: 1047 };

type TableProps = {
  book: TBook;
  sheet: TBookSheet;
  dark: boolean;
  limit: number;
  /** 인쇄용이면 시트에 정한 인쇄 모양을 따른다 */
  whole: boolean;
  onSheet: (id: string) => void;
};

const SheetTable = ({ book, sheet, dark, limit, whole, onSheet }: TableProps) => {
  const size = shownSize(sheet);
  const rows = Math.min(size.rows, limit);
  const columns = Array.from({ length: size.columns }, (_, c) => c).filter((c) => !sheet.columnData?.[c]?.hd);
  const { t } = useTranslation("editor");
  const widthOf = (c: number) => columnSize(sheet, c);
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
  const attached = useMemo(() => {
    const at = <T extends { row: number; column: number }>(items: T[] = []) => {
      const cells = new Map<string, T[]>();
      for (const item of items) {
        const key = `${item.row}:${item.column}`;
        cells.set(key, [...(cells.get(key) ?? []), item]);
      }
      return cells;
    };
    return { notes: at(sheet.notes), pictures: at(sheet.pictures), charts: at(sheet.charts) };
  }, [sheet]);
  const shownRows = (from: number, to: number) => {
    let count = 0;
    for (let r = from; r <= Math.min(to, rows - 1); r += 1) if (!isHidden(r)) count += 1;
    return count;
  };

  const linked = (link: TBookLink | null | undefined, text: string): ReactNode => {
    if (!link || !text) return text;
    if ("url" in link) {
      return isOpenable(link.url) ? (
        <a href={link.url} target="_blank" rel="noopener noreferrer">
          {text}
        </a>
      ) : (
        text
      );
    }
    return book.sheets[link.sheet] && !book.sheets[link.sheet].hidden ? (
      <button type="button" className={style.sheetLink} onClick={() => onSheet(link.sheet)}>
        {text}
      </button>
    ) : (
      text
    );
  };

  const width = columns.reduce((sum, c) => sum + widthOf(c), 0);
  const print = whole ? sheet.print ?? {} : {};
  // 너비 맞춤: 줄을 바꾸는 대신 표 전체를 줄인다
  const zoom = print.fit ? Math.min(1, PAPER[print.landscape ? "landscape" : "portrait"] / Math.max(1, width)) : undefined;
  const allRows = Array.from({ length: rows }, (_, r) => r).filter((r) => !isHidden(r));
  const rowOf = (r: number) => (
    <tr key={r} style={{ height: sheet.rowData?.[r]?.h }}>
      <th scope="row">{r + 1}</th>
      {columns.map((c) => {
        const key = `${r}:${c}`;
        if (covered.has(key)) return null;
        const end = heads.get(key);
        const cell = sheet.cellData[r]?.[c];
        const [notes, pictures, charts] = [attached.notes.get(key), attached.pictures.get(key), attached.charts.get(key)];
        return (
          <td
            key={c}
            style={viewStyle(book, cell, dark, paint?.(r, c))}
            rowSpan={end ? shownRows(r, end.row) : undefined}
            colSpan={end ? columns.filter((col) => col >= c && col <= end.col).length : undefined}
            data-holds={notes || pictures || charts ? true : undefined}
          >
            {linked(cell?.custom?.link, cellText(book, cell))}
            {notes && (
              <span className={style.note}>
                <button type="button" aria-label={t("sheet.note")} />
                <span role="note">{notes.map(({ text }) => text).join("\n")}</span>
              </span>
            )}
            {pictures?.map(({ id, src, x, y, width: w, height: h, angle }) => (
              <img key={id} src={src} alt="" style={{ left: x, top: y, width: w, height: h, transform: angle ? `rotate(${angle}deg)` : undefined }} />
            ))}
            {charts?.map((chart) => (
              <span key={chart.id} className={style.chart} style={{ left: chart.x, top: chart.y, width: chart.width, height: chart.height }}>
                <SheetChart kind={chart.kind} title={chart.title} data={chartDataIn(book, sheet, chart)} width={chart.width} height={chart.height} />
              </span>
            ))}
          </td>
        );
      })}
    </tr>
  );

  return (
    <table
      className={style.table}
      style={{ width: width + ROW_HEAD_WIDTH, zoom }}
      data-gridlines={sheet.showGridlines !== 0}
      data-fit={print.fit}
      data-lines={whole ? printsLines(sheet) : undefined}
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
      {!!print.head && (
        <thead data-repeat>{allRows.filter((r) => r < print.head!).map(rowOf)}</thead>
      )}
      <tbody>{allRows.filter((r) => r >= (print.head ?? 0)).map(rowOf)}</tbody>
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

  const openSheet = (id: string) => {
    setActiveId(id);
    setLimit(PAGE_ROWS);
  };
  const active = sheets.find((sheet) => sheet.id === activeId) ?? sheets[0];
  const cells = useMemo(
    () => sheets.reduce((sum, sheet) => sum + usedSize(sheet).rows * usedSize(sheet).columns, 0),
    [sheets]
  );
  const printAll = whole || cells <= PRINT_ALL_CELLS;
  const left = active ? shownSize(active).rows - limit : 0;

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
              onClick={() => openSheet(sheet.id)}
            >
              {sheet.name}
            </button>
          ))}
        </div>
      )}
      {sheets
        .filter((sheet) => sheet === active || printAll)
        .map((sheet) => (
          <section key={sheet.id} className={sheet === active ? style.page : style.printPage} aria-label={sheet.name} data-paper={whole && sheet.print?.landscape ? "landscape" : undefined}>
            {sheets.length > 1 && <h3 className={style.printName}>{sheet.name}</h3>}
            {usedSize(sheet).rows ? (
              <SheetTable book={book} sheet={sheet} dark={dark} whole={whole} onSheet={openSheet} limit={sheet === active || whole ? limit : PRINT_ALL_CELLS} />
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
