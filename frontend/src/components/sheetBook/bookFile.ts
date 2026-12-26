import { bookOfTables, TBook } from "./book";
import { readXlsx } from "./xlsxRead";
import { writeXlsx } from "./xlsxWrite";

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const isXlsxName = (name: string): boolean => /\.xlsx$/i.test(name);

/** 파일 이름에 못 쓰는 글자를 빼고 .xlsx를 붙인다 */
export const xlsxName = (title: string, fallback: string): string => {
  const safe = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${safe || fallback}.xlsx`;
};

export const bookToFile = async (book: TBook, name: string): Promise<File> =>
  new File([await writeXlsx(book)], name, { type: XLSX_TYPE });

export const bookFromBytes = (bytes: ArrayBuffer): Promise<TBook> => readXlsx(new Uint8Array(bytes));

export const blankBook = (sheetName: string): TBook => bookOfTables([], sheetName);
