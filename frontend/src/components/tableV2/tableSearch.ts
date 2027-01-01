import type { TTableHeader } from "./Table";
import { selectOptionLabel, selectOptionValue } from "./selectOptions";

type TColumn = Pick<TTableHeader, "key" | "status" | "option" | "optionFromRow"> & { type: string };

/** 글이 없거나(체크·단추) 줄 번호뿐인 칸. 번호까지 찾으면 숫자 하나만 쳐도 엉뚱한 줄이 걸린다 */
const isSearched = ({ type, key }: TColumn) =>
  Boolean(key?.trim()) && key !== "tableRowIndex" && !["checkbox", "toggle", "button", "rowEdit", "rowOrder"].includes(type);

/** 칸에 보이는 글. 상태·고르기 칸은 저장된 값이 아니라 이름이 보인다 */
const shownText = (column: TColumn, row: any): string => {
  const value = row[`${column.key}`];
  if (value === undefined || value === null) return "";
  if (column.type === "status") return column.status?.[`${value}`]?.text ?? `${value}`;
  if (column.type === "select") {
    const option = (column.optionFromRow?.(row) ?? column.option)?.find((one) => selectOptionValue(one) === `${value}`);
    return option === undefined ? `${value}` : selectOptionLabel(option);
  }
  return `${value}`;
};

/** 찾는 글이 어느 칸에든 보이는 줄만 남긴다. 대소문자는 가리지 않고, 어느 칸으로 줄을 세웠는지와 상관없다 */
export const searchRows = (rows: any[], header: TColumn[], keyword: string): any[] => {
  const wanted = keyword.trim().toLowerCase();
  if (!wanted) return rows;
  const columns = header.filter(isSearched);
  return rows.filter((row) => columns.some((column) => shownText(column, row).toLowerCase().includes(wanted)));
};
