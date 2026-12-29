import type { TBook } from "./book";
import { readXlsx } from "./xlsxRead";
import { writeXlsx } from "./xlsxWrite";

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const isXlsxName = (name: string): boolean => /\.xlsx$/i.test(name);

export const bookToFile = async (book: TBook, name: string): Promise<File> =>
  new File([await writeXlsx(book)], name, { type: XLSX_TYPE });

export const bookFromBytes = (bytes: ArrayBuffer): Promise<TBook> => readXlsx(new Uint8Array(bytes));
