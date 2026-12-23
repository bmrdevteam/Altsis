import i18n from "i18n";
import { rowForHandler } from "./rowForHandler";
import { byteLength } from "utils/byteLength";
import React, {
  DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import style from "./table.module.scss";
import { cellInkStyle } from "./cellInk";
import { isArray, isBoolean, isNumber } from "lodash";
import { sortRowsBy } from "./naturalSort";
import { addRowIsBlank } from "./addRowIsBlank";
import Svg from "assets/svg/Svg";
import {
  dateFormat,
  flattenObject,
  objectDownloadAsCSV,
  objectDownloadAsJson,
  unflattenObject,
} from "functions/functions";
import useOutsideClick from "hooks/useOutsideClick";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";

/** 행 id 집합. 순서만 바뀐 경우는 같은 값이다. */
function dataIdKey(rows: any[] | undefined): string {
  if (!Array.isArray(rows)) return "";
  return rows
    .map((row) => String(row?._id ?? ""))
    .sort()
    .join("\0");
}

function flattenTableRow(val: any, index: number) {
  const flat = flattenObject(val);
  return {
    ...flat,
    ...(val?._id != null ? { _id: val._id } : {}),
    tableRowIndex: index + 1,
  };
}

function rowsFromProps(
  data: any[] | string[] | undefined,
  type: "object-array" | "string-array"
) {
  if (!Array.isArray(data)) return [];
  if (type === "object-array") {
    return data.map((val, index) => flattenTableRow(val, index));
  }
  return data.map((val, index) => ({
    ...[val],
    tableRowIndex: index + 1,
  }));
}

type TTableItems =
  | "text"
  | "checkbox"
  | "toggle"
  | "button"
  | "rowEdit"
  | "status"
  | "input"
  | "input-number"
  | "select"
  | "date"
  | "rowOrder";
export type TTableHeader = {
  text: string;
  type: TTableItems;
  key?: string;
  width?: string;
  /** Column never gets narrower than this (e.g. so titles don't wrap one letter per line on phones); the table scrolls sideways instead. Ignored when `width` is set. */
  minWidth?: string;
  byteCalc?: boolean;
  whiteSpace?: "pre" | "pre-wrap" | "normal";
  wordBreak?: "normal" | "break-all" | "keep-all" | "break-word";
  textAlign?: "left" | "center" | "right";
  fontSize?: string;
  fontWeight?:
    | "100"
    | "200"
    | "300"
    | "400"
    | "500"
    | "600"
    | "700"
    | "800"
    | "900";
  cursor?: string;
  status?: {
    [key: string]: {
      text?: string;
      color?: string;
      background?: string;
      onClick?: (value: any) => void;
    };
  };
  btnStyle?: {
    round?: boolean;
    color?: string;
    background?: string;
    padding?: string;
    border?: boolean;
  };
  option?: string[];
  /** Per-row select options; overrides `option` when provided */
  optionFromRow?: (row: any) => string[];
  onClick?: (value: any) => void;
  onBlur?: (value: any) => void;
  render?: (value: any, row: any) => React.ReactNode;
};
type Props = {
  type: "object-array" | "string-array";
  data: any[] | string[];
  header: TTableHeader[];
  control?: boolean;
  /** When true with control, hides the built-in search input but keeps pager/page-size UI */
  hideSearch?: boolean;
  /**
   * 외부(부모)에서 검색을 제어할 때 사용.
   * 지정되면 테이블 내부 필터 대신 헤더에 이 검색창만 표시한다.
   */
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Extra controls (chips, buttons) shown after the search box */
  controlExtra?: React.ReactNode;
  /** 내장 검색창 앞에 돋보기 아이콘을 붙인다 */
  searchIcon?: boolean;
  /**
   * 보이는 행이 없을 때 표 안에 띄울 안내.
   * 검색어가 있으면 noResultTitle과 '검색 지우기' 버튼을 보여 준다.
   */
  emptyState?: {
    title: string;
    description?: string;
    noResultTitle: (keyword: string) => string;
  };
  defaultPageBy?: 0 | 10 | 50 | 100 | 200;
  onChange?: (value: any[]) => void;
  menus?: { onClick: () => void; label: string }[];
};

const Table = (props: Props) => {
  const [tableSettings, setTableSettings] = useState<{
    pageBy: number;
    pageIndex: number;
  }>({
    pageBy: props.defaultPageBy ?? 0,
    pageIndex: 1,
  });

  const [tableData, setTableData] = useState<{
    data: any[];
    orderBy: string;
    order: "desc" | "asc";
    searchParam: string;
    searchParamName: string;
  }>({
    data: [],
    orderBy: "",
    order: "desc",
    searchParam: "",
    searchParamName: "",
  });
  const [addRowData, setAddRowData] = useState<any>(
    props.header
      .filter((val) => val.key)
      .map((h) => {
        if (h.key) return h.key;
      })
      .reduce((acc: any, value) => {
        acc[`${value}`] = "";
        return acc;
      }, {})
  );
  const moreOutSideClick = useOutsideClick();

  const hasRowOrder = props.header.some((h) => h.type === "rowOrder");
  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [dragOverInsertAt, setDragOverInsertAt] = useState<number | null>(null);
  const dragFromIndexRef = useRef<number | null>(null);

  const nextData = useMemo(
    () => rowsFromProps(props.data, props.type),
    [props.data, props.type]
  );
  const nextKey = dataIdKey(nextData);
  const [rowKey, setRowKey] = useState<string | null>(null);
  const rowsChanged = rowKey !== nextKey;
  if (rowsChanged) {
    setRowKey(nextKey);
    setTableData((prev) => {
      const reset = rowKey !== null;
      if (
        prev.data === nextData &&
        (!reset ||
          (prev.orderBy === "" &&
            prev.searchParam === "" &&
            prev.order === "desc"))
      ) {
        return prev;
      }
      return {
        ...prev,
        data: nextData,
        ...(reset
          ? {
              orderBy: "",
              order: "desc" as const,
              searchParam: "",
              searchParamName: "",
            }
          : {}),
      };
    });
    if (rowKey !== null) {
      setTableSettings((prev) =>
        prev.pageIndex === 1 ? prev : { ...prev, pageIndex: 1 }
      );
    }
  }

  const viewData = rowsChanged ? nextData : tableData.data;
  const resetView = rowsChanged && rowKey !== null;
  const viewOrderBy = resetView ? "" : tableData.orderBy;
  const viewOrder = resetView ? "desc" : tableData.order;
  const viewSearch =
    props.onSearchChange || resetView ? "" : tableData.searchParam;
  const viewPageIndex = resetView ? 1 : tableSettings.pageIndex;

  const filteredData = useCallback(() => {
    // 부모가 검색을 갖고 있으면 표 안에서 한 번 더 거르지 않는다.
    let result = [];

    if (!viewOrderBy) {
      result = viewData.filter((val) => {
        if (!viewSearch) return true;
        // 화면에 없는 기록 줄 번호(_rowId)는 찾지 않는다. 숫자나 글자 하나만 쳐도 모든 줄이 걸린다.
        const text = Object.values({ ...val, _rowId: "" }).join("");
        return text.includes(viewSearch);
      });
    } else if (!viewSearch) {
      result = sortRowsBy(viewData, viewOrderBy);
    } else {
      result = viewData.filter((val) => {
        const param = val[viewOrderBy];
        if (isBoolean(param)) {
          return `${param}`.includes(viewSearch);
        }
        if (param) {
          if (isNumber(param)) {
            return viewSearch === "" || param === parseFloat(viewSearch);
          }

          return param
            .toString()
            .toLowerCase()
            .includes(viewSearch.toLowerCase());
        }
        return false;
      });
      result = sortRowsBy(result, viewOrderBy);
    }

    if (viewOrder === "asc") result = [...result].reverse();

    return result;
  }, [viewData, viewOrderBy, viewOrder, viewSearch]);

  const visibleRowCount = filteredData().length;

  const setSearchParam = (searchParam: string) => {
    setTableData((prev) => ({ ...prev, searchParam }));
    setTableSettings((prev) => ({ ...prev, pageIndex: 1 }));
  };
  const pageCount =
    tableSettings.pageBy !== 0
      ? Math.ceil(visibleRowCount / tableSettings.pageBy)
      : 1;

  function slicedTableData() {
    if (tableSettings.pageBy !== 0) {
      const pageStart = tableSettings.pageBy * (viewPageIndex - 1);
      const pageEnd = tableSettings.pageBy * viewPageIndex;
      return filteredData().slice(pageStart, pageEnd);
    }
    return filteredData();
  }
  useEffect(() => {
    setTableData((prev) => {
      if (dataIdKey(prev.data) !== nextKey) return prev;
      if (prev.data === nextData) return prev;
      return { ...prev, data: nextData };
    });
  }, [nextData, nextKey]);
  // 새 줄 칸은 열이 바뀔 때와 「추가」를 눌렀을 때만 비운다(#2548): 다른 줄을 고쳐 표 데이터가 바뀔 때마다 비워 쓰던 글이 지워졌다.
  const headerKeys = props.header.map((h) => h.key || "").join("\u0000");
  const emptyAddRow = () => Object.fromEntries(props.header.filter((h) => h.key).map((h) => [h.key, ""]));
  useEffect(() => {
    if (props.type === "object-array") setAddRowData(emptyAddRow());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headerKeys, props.type]);

  useEffect(() => {
    if (tableSettings.pageBy === 0) return;
    const nextPage =
      pageCount < 1 ? 1 : Math.min(tableSettings.pageIndex, pageCount);
    if (tableSettings.pageIndex !== nextPage) {
      setTableSettings((prev) =>
        prev.pageIndex !== nextPage ? { ...prev, pageIndex: nextPage } : prev
      );
    }
  }, [pageCount, tableSettings.pageBy, tableSettings.pageIndex]);
  function callOnChangeFunc(data?: any) {
    if (props.onChange) {
      if (data) {
        props.onChange([...data]);
      } else {
        props.onChange([...tableData.data]);
      }
    }
  }

  const dndEnabled =
    hasRowOrder &&
    !tableData.searchParam &&
    !tableData.orderBy;

  const getInsertIndex = (e: DragEvent, index: number) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const mid = rect.top + rect.height / 2;
    return e.clientY < mid ? index : index + 1;
  };

  const reorderVisibleRows = (fromVisible: number, insertAt: number) => {
    const visible = slicedTableData();
    if (fromVisible < 0 || fromVisible >= visible.length) return;
    let insert = Math.max(0, Math.min(insertAt, visible.length));
    if (fromVisible === insert || fromVisible === insert - 1) return;

    const nextVisible = [...visible];
    const [item] = nextVisible.splice(fromVisible, 1);
    if (fromVisible < insert) insert -= 1;
    nextVisible.splice(insert, 0, item);

    let newData: any[];
    if (tableSettings.pageBy === 0) {
      newData = nextVisible;
    } else {
      const pageStart =
        tableSettings.pageBy * (tableSettings.pageIndex - 1);
      const before = tableData.data.slice(0, pageStart);
      const after = tableData.data.slice(pageStart + visible.length);
      newData = [...before, ...nextVisible, ...after];
    }

    newData = newData.map((row, i) => ({
      ...row,
      tableRowIndex: i + 1,
    }));

    setTableData((prev) => ({ ...prev, data: newData }));
    callOnChangeFunc(newData);
  };

  const handleRowDragStart = (e: DragEvent, index: number) => {
    if (!dndEnabled) {
      e.preventDefault();
      return;
    }
    dragFromIndexRef.current = index;
    setDragFromIndex(index);
    setDragOverInsertAt(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
    const tr = (e.currentTarget as HTMLElement).closest("tr");
    if (tr) {
      e.dataTransfer.setDragImage(tr, 24, 16);
    }
  };

  const handleRowDragOver = (e: DragEvent, index: number) => {
    if (!dndEnabled || dragFromIndexRef.current === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const insertAt = getInsertIndex(e, index);
    if (dragOverInsertAt !== insertAt) setDragOverInsertAt(insertAt);
  };

  const handleRowDrop = (e: DragEvent, index: number) => {
    if (!dndEnabled) return;
    e.preventDefault();
    const raw = e.dataTransfer.getData("text/plain");
    const from =
      dragFromIndexRef.current ??
      dragFromIndex ??
      parseInt(raw, 10);
    const insertAt = getInsertIndex(e, index);
    if (!Number.isNaN(from)) reorderVisibleRows(from, insertAt);
    dragFromIndexRef.current = null;
    setDragFromIndex(null);
    setDragOverInsertAt(null);
  };

  const handleRowDragEnd = () => {
    dragFromIndexRef.current = null;
    setDragFromIndex(null);
    setDragOverInsertAt(null);
  };

  function handleHeaderOnClick(val: TTableHeader) {
    if (val.key !== undefined && val.key !== " ") {
      if (tableData.orderBy !== val.key) {
        setTableData((prev) => ({
          ...prev,
          orderBy: `${val.key}`,
          searchParamName: `${val.text}`,
        }));
      } else {
        if (tableData.order === "desc") {
          setTableData((prev) => ({
            ...prev,
            order: "asc",
          }));
        } else {
          setTableData((prev) => ({
            ...prev,
            order: "desc",
            orderBy: "",
            searchParamName: "",
          }));
        }
      }
    }
  }
  return (
    <div className={style.table_container}>
      <table className={style.table}>
        <thead className={style.header}>
          {props.control && (
            <>
              <tr>
                <td colSpan={props.header.length}>
                  <div
                    className={`${style.control}${
                      props.hideSearch && !props.onSearchChange
                        ? ` ${style.control_pager_only}`
                        : ""
                    }`}
                  >
                    {props.onSearchChange ? (
                      <div className={style.search_wrap}>
                        <span className={style.search_icon} aria-hidden>
                          <Svg type="search" width="16px" height="16px" />
                        </span>
                        <input
                          className={style.search_external}
                          type="search"
                          placeholder={
                            props.searchPlaceholder ||
                            i18n.t("common:ui.table.courseSearch")
                          }
                          value={props.searchValue ?? ""}
                          onChange={(e) => {
                            props.onSearchChange?.(e.target.value);
                            setTableSettings((prev) => ({
                              ...prev,
                              pageIndex: 1,
                            }));
                          }}
                          aria-label={i18n.t("common:ui.table.search")}
                        />
                      </div>
                    ) : !props.hideSearch && props.searchIcon ? (
                      <div className={style.search_wrap}>
                        <span className={style.search_icon} aria-hidden>
                          <Svg type="search" width="16px" height="16px" />
                        </span>
                        <input
                          className={style.search_external}
                          type="search"
                          placeholder={i18n.t("common:ui.table.searchOf", { name: tableData.searchParamName })}
                          value={tableData.searchParam}
                          onChange={(e) => setSearchParam(e.target.value)}
                          aria-label={i18n.t("common:ui.table.search")}
                        />
                      </div>
                    ) : !props.hideSearch ? (
                      <input
                        className={style.search}
                        type="text"
                        placeholder={i18n.t("common:ui.table.searchOf", { name: tableData.searchParamName })}
                        value={tableData.searchParam}
                        onChange={(e) => setSearchParam(e.target.value)}
                      />
                    ) : null}
                    {props.controlExtra}
                    <div className={style.pager}>
                      <span
                        className={style.arrow}
                        onClick={() => {
                          tableSettings.pageBy !== 0 &&
                            tableSettings.pageIndex > 1 &&
                            setTableSettings((prev) => ({
                              ...prev,
                              pageIndex: prev.pageIndex - 1,
                            }));
                        }}
                      >
                        <Svg type={"chevronLeft"} width="20px" height="20px" />
                      </span>
                      <input
                        value={tableSettings.pageIndex}
                        className={style.number}
                        onChange={(e) => {
                          const number = isNaN(parseFloat(e.target.value))
                            ? 1
                            : parseFloat(e.target.value);
                          if (
                            number > 0 &&
                            tableSettings.pageBy !== 0 &&
                            number <= pageCount
                          ) {
                            setTableSettings((prev) => ({
                              ...prev,
                              pageIndex: number,
                            }));
                          }
                          if (
                            tableSettings.pageBy !== 0 &&
                            pageCount > 0 &&
                            number > pageCount
                          ) {
                            setTableSettings((prev) => ({
                              ...prev,
                              pageIndex: isNaN(
                                parseFloat(e.target.value.slice(-1))
                              )
                                ? 1
                                : parseFloat(e.target.value.slice(-1)),
                            }));
                          }
                        }}
                      />
                      /
                      <span
                        style={{
                          padding: "0 6px",
                          display: "flex",
                          fontSize: "13px",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 500,
                        }}
                      >
                        {tableSettings.pageBy !== 0 ? pageCount : 1}
                      </span>
                      <span
                        className={style.arrow}
                        onClick={() => {
                          tableSettings.pageBy !== 0 &&
                            pageCount > 0 &&
                            tableSettings.pageIndex < pageCount &&
                            setTableSettings((prev) => ({
                              ...prev,
                              pageIndex: prev.pageIndex + 1,
                            }));
                        }}
                      >
                        <Svg type={"chevronRight"} width="20px" height="20px" />
                      </span>
                      <select
                        value={tableSettings.pageBy}
                        className={style.page_by}
                        onChange={(e) => {
                          setTableSettings((prev) => ({
                            ...prev,
                            pageIndex: 1,
                            pageBy: parseFloat(e.target.value),
                          }));
                        }}
                      >
                        <option value="0">{i18n.t("common:ui.table.viewAll")}</option>
                        <option value="10">{i18n.t("common:ui.table.view10")}</option>
                        <option value="50">{i18n.t("common:ui.table.view50")}</option>
                        <option value="100">{i18n.t("common:ui.table.view100")}</option>
                        <option value="200">{i18n.t("common:ui.table.view200")}</option>
                      </select>
                    </div>
                    <div
                      className={style.more}
                      ref={moreOutSideClick.RefObject}
                      onClick={moreOutSideClick.handleOnClick}
                    >
                      <Svg type={"horizontalDots"} width="20px" height="20px" />
                      {moreOutSideClick.active &&
                        (!props.menus ? (
                          <div className={style.menu_container}>
                            <div
                              className={style.menu_item}
                              onClick={() => {
                                const headers = props.header
                                  .map((o) => {
                                    return o.key;
                                  })
                                  .filter((o) => {
                                    if (o) {
                                      return true;
                                    }
                                    return false;
                                  });

                                objectDownloadAsCSV(
                                  filteredData().map((o: any) => {
                                    return unflattenObject(
                                      Object.fromEntries(
                                        Object.entries(o).filter(([key]) =>
                                          headers.includes(key)
                                        )
                                      )
                                    );
                                  })
                                );
                              }}
                            >
                              {i18n.t("common:ui.table.csvDownload")}
                            </div>
                            <div
                              className={style.menu_item}
                              onClick={() => {
                                const headers = props.header
                                  .map((o) => {
                                    return o.key;
                                  })
                                  .filter((o) => {
                                    if (o) {
                                      return true;
                                    }
                                    return false;
                                  });
                                objectDownloadAsJson(
                                  filteredData().map((o: any) => {
                                    return unflattenObject(
                                      Object.fromEntries(
                                        Object.entries(o).filter(([key]) =>
                                          headers.includes(key)
                                        )
                                      )
                                    );
                                  })
                                );
                              }}
                            >
                              {i18n.t("common:ui.table.jsonDownload")}
                            </div>
                          </div>
                        ) : (
                          <div className={style.menu_container}>
                            {props.menus.map((menu) => (
                              <div
                                className={style.menu_item}
                                onClick={menu.onClick}
                              >
                                {menu.label}
                              </div>
                            ))}
                          </div>
                        ))}
                    </div>
                  </div>
                </td>
              </tr>
              <tr>
                <td
                  colSpan={props.header.length}
                  style={{
                    padding: 0,
                    background: "var(--border-default-color)",
                    height: "1px",
                  }}
                />
              </tr>
            </>
          )}
          <tr>
            {props.header.map((val, index) => {
              switch (val.type) {
                case "checkbox":
                  const allChecked =
                    filteredData().filter((c) => !c.tableRowChecked).length ===
                    0;
                  const allEmpty =
                    tableData.data.filter((c) => c.tableRowChecked).length ===
                    0;
                  const checkTo = (to: boolean) => {
                    let arr: any[] = tableData.data;
                    filteredData().forEach((e) => {
                      arr[
                        arr.findIndex(
                          (obj) => obj.tableRowIndex === e.tableRowIndex
                        )
                      ].tableRowChecked = to;
                    });
                    return arr;
                  };

                  return (
                    <th
                      style={{
                        textAlign: val.textAlign,
                        minWidth: val.width,
                        maxWidth: val.width,
                      }}
                      className={`${style.item_container} ${style.checkbox}`}
                      key={index}
                      onClick={() => {
                        if (allEmpty) {
                          setTableData((prev) => {
                            callOnChangeFunc(checkTo(true));
                            return { ...prev, data: checkTo(true) };
                          });
                        } else {
                          setTableData((prev) => {
                            callOnChangeFunc(checkTo(false));
                            return { ...prev, data: checkTo(false) };
                          });
                        }
                        // callOnChangeFunc();
                      }}
                    >
                      <span className={style.icon}>
                        {allChecked && filteredData().length !== 0 ? (
                          <Svg
                            type="checkboxChecked"
                            width="20px"
                            height="20px"
                          />
                        ) : allEmpty ? (
                          <Svg type="checkbox" width="20px" height="20px" />
                        ) : (
                          <Svg
                            type="checkboxMinus"
                            width="20px"
                            height="20px"
                          />
                        )}
                      </span>
                    </th>
                  );
                default:
                  return (
                    <th
                      style={{
                        textAlign: val.textAlign,
                        minWidth: val.width ?? val.minWidth,
                        width: val.width,
                        maxWidth: val.width,
                      }}
                      className={style.item_container}
                      key={index}
                      onClick={() => handleHeaderOnClick(val)}
                    >
                      <div className={style.item}>
                        <span className={style.icon}>
                          {tableData.orderBy === val.key &&
                            tableData.order === "asc" && (
                              <Svg type="chevronUp" />
                            )}
                        </span>
                        <span>{val.text}</span>
                        <span className={style.icon}>
                          {tableData.orderBy === val.key &&
                            tableData.order === "desc" && (
                              <Svg type="chevronDown" />
                            )}
                        </span>
                      </div>
                    </th>
                  );
              }
            })}
          </tr>
        </thead>
        <tbody>
          {props.header.filter((h) => h.type === "rowEdit").length > 0 && (
            <tr key={"tableAddRow"} data-alter-add-row>
              {props.header.map((val, index) => {
                switch (val.type) {
                  case "rowOrder": return <td key={index} className={style.item} />; // 새 줄에는 순서가 없다(#2566: 쓴 값이 남았다)
                  case "checkbox":
                    return (
                      <td style={{ textAlign: val.textAlign }}
                        className={`${style.item} ${style.checkbox}`}
                        key={index}
                      >
                        <span className={style.icon}>
                          <Svg type="checkbox" width="20px" height="20px" />
                        </span>
                      </td>
                    );
                  case "toggle":
                    return (
                      <td
                        style={{ textAlign: val.textAlign }}
                        className={`${style.item} ${style.toggle}`}
                        key={index}
                      >
                        <ToggleSwitch
                          onChange={(b) => {
                            setAddRowData((prev: any) => ({
                              ...prev,
                              [`${val.key}`]: b,
                            }));
                          }}
                        />
                      </td>
                    );
                  case "button":
                    return (
                      <td
                        style={{
                          textAlign: val.textAlign,
                          fontSize: val.fontSize,
                          fontWeight: val.fontWeight,
                          cursor: "pointer",
                        }}
                        className={style.item}
                        key={index}
                      >
                        <span
                          className={style.cell_pill}
                          style={{
                            ...cellInkStyle(val.btnStyle?.color),
                            background: val.btnStyle?.background,
                            border: val.btnStyle?.border ? "1px solid" : "",
                            borderRadius: val.btnStyle?.round ? "4px" : "",
                            padding: val.btnStyle?.padding,
                          }}
                        >
                          {val.text}
                        </span>
                      </td>
                    );
                  case "status":
                    return (
                      <td
                        style={{ textAlign: val.textAlign }}
                        className={`${style.item} ${style.input}`}
                        key={index}
                      >
                        {val.status && (
                          <select
                            value={addRowData[`${val.key}`]}
                            onChange={(e) => {
                              setAddRowData((prev: any) => ({
                                ...prev,
                                [`${val.key}`]: e.target.value,
                              }));
                            }}
                          >
                            <option value="" key={"none"}></option>
                            {Object.keys(val.status as any).map((a, index) => {
                              return (
                                <option key={index} value={a}>
                                  {val.status?.[`${a}`].text}
                                </option>
                              );
                            })}
                          </select>
                        )}
                      </td>
                    );
                  case "input-number":
                    return (
                      <td
                        style={{
                          whiteSpace: val.whiteSpace,
                          wordBreak: val.wordBreak,
                          textAlign: val.textAlign,
                          fontSize: val.fontSize,
                          fontWeight: val.fontWeight,
                        }}
                        className={`${style.item} ${style.input}`}
                        key={index}
                      >
                        <input
                          value={addRowData[`${val.key}`]}
                          type="number"
                          onChange={(e) => {
                            setAddRowData((prev: any) => ({
                              ...prev,
                              [`${val.key}`]: e.target.value,
                            }));
                          }}
                        />
                        {val.byteCalc && (
                          <div className={style.byte_calc}>
                            {
                              byteLength(addRowData[`${val.key}`])
                            }{" "}
                            bytes
                          </div>
                        )}
                      </td>
                    );
                  case "select":
                    return (
                      <td
                        style={{
                          whiteSpace: val.whiteSpace,
                          wordBreak: val.wordBreak,
                          textAlign: val.textAlign,
                          fontSize: val.fontSize,
                          fontWeight: val.fontWeight,
                        }}
                        className={`${style.item} ${style.input}`}
                        key={index}
                      >
                        <select
                          value={addRowData[`${val.key}`]}
                          onChange={(e) => {
                            setAddRowData((prev: any) => ({
                              ...prev,
                              [`${val.key}`]: e.target.value,
                            }));
                          }}
                        >
                          <option key={`nothing`} value={""}></option>
                          {(val.optionFromRow
                            ? val.optionFromRow(addRowData)
                            : val.option
                          )?.map((opt, index) => {
                            return (
                              <option key={`${opt}-${index}`} value={opt}>
                                {opt}
                              </option>
                            );
                          })}
                        </select>
                      </td>
                    );
                  case "rowEdit":
                    return (
                      <td
                        style={{
                          textAlign: val.textAlign,
                          fontSize: val.fontSize,
                          fontWeight: val.fontWeight,
                          cursor: "pointer",
                        }}
                        className={style.item}
                        key={index}
                        onClick={() => {
                          if (addRowIsBlank(props.header, addRowData)) return; // 글 칸이 모두 비면 더하지 않는다(#2548 #2566)
                          let data: any = [];
                          if (tableData.data.length > 0) {
                            data = [
                              ...tableData.data,
                              {
                                tableRowIndex:
                                  Math.max(
                                    ...tableData.data.map(
                                      (obj) => obj.tableRowIndex
                                    )
                                  ) + 1,
                                ...addRowData,
                              },
                            ];
                          } else {
                            data = [
                              ...tableData.data,
                              {
                                tableRowIndex: 1,
                                ...addRowData,
                              },
                            ];
                          }

                          setTableData((prev) => ({ ...prev, data }));
                          setAddRowData(emptyAddRow());
                          callOnChangeFunc(data);
                        }}
                      >
                        <span
                          className={style.cell_pill}
                          style={{
                            ...cellInkStyle("blue"),
                            border: "1px solid",
                            borderRadius: "4px",
                            padding: "4px",
                          }}
                        >
                          {i18n.t("common:ui.table.add")}
                        </span>
                      </td>
                    );
                  default:
                    return (
                      <td
                        style={{
                          whiteSpace: val.whiteSpace,
                          wordBreak: val.wordBreak,
                          textAlign: val.textAlign,
                          fontSize: val.fontSize,
                          fontWeight: val.fontWeight,
                        }}
                        className={`${style.item} ${style.input}`}
                        key={index}
                      >
                        <textarea
                          rows={1}
                          onKeyUp={(e) => {
                            const scrollHeight = e.currentTarget.scrollHeight;
                            e.currentTarget.style.height = scrollHeight + "px";
                          }}
                          value={addRowData[`${val.key}`]}
                          onChange={(e) => {
                            setAddRowData((prev: any) => ({
                              ...prev,
                              [`${val.key}`]: e.target.value,
                            }));
                          }}
                        ></textarea>
                        {val.byteCalc && (
                          <div className={style.byte_calc}>
                            {
                              byteLength(addRowData[`${val.key}`])
                            }{" "}
                            bytes
                          </div>
                        )}
                      </td>
                    );
                }
              })}
            </tr>
          )}
          {props.data &&
            isArray(props.data) &&
            slicedTableData().map((row, rowIndex) => {
              return (
                <tr
                  key={
                    row._id != null && row._id !== ""
                      ? String(row._id)
                      : (row.tableRowIndex ?? rowIndex)
                  }
                  className={[
                    dragFromIndex === rowIndex ? style.rowDragging : "",
                    dragOverInsertAt === rowIndex ? style.dropLineBefore : "",
                    dragOverInsertAt === rowIndex + 1
                      ? style.dropLineAfter
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onDragOver={
                    dndEnabled
                      ? (e) => handleRowDragOver(e, rowIndex)
                      : undefined
                  }
                  onDrop={
                    dndEnabled ? (e) => handleRowDrop(e, rowIndex) : undefined
                  }
                >
                  {props.header.map((val, index) => {
                    switch (val.type) {
                      case "checkbox":
                        return (
                          <td
                            style={{ textAlign: val.textAlign }}
                            className={`${style.item} ${style.checkbox}`}
                            key={index}
                            onClick={() => {
                              const arr = [...tableData.data];
                              const ii = arr.findIndex(
                                (r) => r.tableRowIndex === row.tableRowIndex
                              );
                              arr[ii].tableRowChecked =
                                !arr[ii].tableRowChecked;
                              setTableData((prev) => ({
                                ...prev,
                                data: arr,
                              }));
                              callOnChangeFunc();
                            }}
                          >
                            <span className={style.icon}>
                              {!row.tableRowChecked ? (
                                <Svg
                                  type="checkbox"
                                  width="20px"
                                  height="20px"
                                />
                              ) : (
                                <Svg
                                  type="checkboxChecked"
                                  width="20px"
                                  height="20px"
                                />
                              )}
                            </span>
                          </td>
                        );
                      case "toggle":
                        return (
                          <td
                            style={{ textAlign: val.textAlign }}
                            className={`${style.item} ${style.toggle}`}
                            key={index}
                          >
                            <ToggleSwitch
                              defaultChecked={row[`${val.key}`]}
                              onChange={(b) => {
                                const arr = [...tableData.data];
                                const ii = arr.findIndex(
                                  (r) => r.tableRowIndex === row.tableRowIndex
                                );
                                arr[ii][`${val.key}`] = !arr[ii][`${val.key}`];
                                setTableData((prev) => ({
                                  ...prev,
                                  data: arr,
                                }));
                                callOnChangeFunc();
                              }}
                            />
                          </td>
                        );
                      case "button":
                        return (
                          <td
                            style={{
                              textAlign: val.textAlign,
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                              cursor: "pointer",
                            }}
                            className={style.item}
                            key={index}
                            onClick={() => {
                              val.onClick && val.onClick(rowForHandler(row));
                            }}
                          >
                            <span
                              className={style.cell_pill}
                              style={{
                                ...cellInkStyle(val.btnStyle?.color),
                                background: val.btnStyle?.background,
                                border: val.btnStyle?.border ? "1px solid" : "",
                                borderRadius: val.btnStyle?.round ? "4px" : "",
                                padding: val.btnStyle?.padding,
                              }}
                            >
                              {val.text}
                            </span>
                          </td>
                        );
                      case "status":
                        return (
                          <td
                            style={{ textAlign: val.textAlign }}
                            className={style.item}
                            key={index}
                          >
                            {val.status &&
                              val.key !== undefined &&
                              (val.status[`${row[val.key]}`] ? (
                                <span
                                  className={style.cell_pill}
                                  style={{
                                    ...cellInkStyle(val.status[`${row[val.key]}`].color),
                                    border: "1px solid",
                                    padding: "4px",
                                    fontSize: val.fontSize,
                                    fontWeight: val.fontWeight,
                                    borderRadius: "4px",
                                    cursor: "pointer",
                                    background:
                                      val.status[`${row[val.key]}`].background,
                                  }}
                                  onClick={() => {
                                    if (
                                      val.status &&
                                      val.key !== undefined &&
                                      val.status[`${row[val.key]}`].onClick
                                    ) {
                                      val.status[`${row[val.key]}`].onClick?.(
                                        rowForHandler(row)
                                      );
                                    }

                                    // val.status?.[row[`${val.key}`]].onClick &&
                                    //   val.status[row[`${val.key}`]].onClick?.(
                                    //     row
                                    //   );
                                  }}
                                >
                                  {val.status[`${row[val.key]}`].text}
                                </span>
                              ) : (
                                `${row[val.key]}`
                              ))}
                          </td>
                        );
                      case "input":
                        return (
                          <td
                            style={{
                              textAlign: val.textAlign,
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                            }}
                            className={`${style.item} ${style.input}`}
                            key={index}
                          >
                            <textarea
                              rows={1}
                              onFocus={(e) => {
                                e.currentTarget.style.height =
                                  e.currentTarget.scrollHeight + "px";
                                e.currentTarget.style.width = "100%"; // 최소 너비는 100%로 설정
                                if (e.currentTarget.offsetWidth < 300) {
                                  e.currentTarget.style.width = "300px"; // 최소 너비가 300px보다 작을 경우 300px로 조정
                                }
                              }}
                              onBlur={(e) => {
                                e.currentTarget.style.height =
                                  e.currentTarget.scrollHeight + "px";
                                e.currentTarget.style.width = "100%"; // 최소 너비는 100%로 설정
                                if (val.onBlur && row.isModified) {
                                  val.onBlur(row);
                                }
                              }}
                              style={{
                                whiteSpace: val.whiteSpace,
                                wordBreak: val.wordBreak,
                              }}
                              value={row[`${val.key}`] ?? ""}
                              onChange={(e) => {
                                const arr = [...tableData.data];
                                const ii = tableData.data.findIndex(
                                  (r) => r.tableRowIndex === row.tableRowIndex
                                );
                                arr[ii][`${val.key}`] = e.target.value;
                                arr[ii].isModified = true;
                                setTableData((prev) => ({
                                  ...prev,
                                  data: arr,
                                }));
                                callOnChangeFunc();
                              }}
                            ></textarea>
                            {val.byteCalc && (
                              <div className={style.byte_calc}>
                                {byteLength(row[`${val.key}`])}{" "}
                                bytes
                              </div>
                            )}
                          </td>
                        );
                      case "input-number":
                        return (
                          <td
                            style={{
                              whiteSpace: val.whiteSpace,
                              wordBreak: val.wordBreak,
                              textAlign: val.textAlign,
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                            }}
                            className={`${style.item} ${style.input}`}
                            key={index}
                          >
                            <input
                              value={parseFloat(row[`${val.key}`]) || 0}
                              type="number"
                              onChange={(e) => {
                                const arr = [...tableData.data];
                                const ii = tableData.data.findIndex(
                                  (r) => r.tableRowIndex === row.tableRowIndex
                                );
                                arr[ii][`${val.key}`] = parseFloat(
                                  e.target.value
                                );
                                arr[ii].isModified = true;
                                setTableData((prev) => ({
                                  ...prev,
                                  data: arr,
                                }));
                                callOnChangeFunc();
                              }}
                            />
                            {val.byteCalc && (
                              <div className={style.byte_calc}>
                                {byteLength(row[`${val.key}`])}{" "}
                                bytes
                              </div>
                            )}
                          </td>
                        );
                      case "select":
                        return (
                          <td
                            style={{
                              whiteSpace: val.whiteSpace,
                              wordBreak: val.wordBreak,
                              textAlign: val.textAlign,
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                            }}
                            className={`${style.item} ${style.input}`}
                            key={index}
                          >
                            <select
                              value={row[`${val.key}`]}
                              onChange={(e) => {
                                const arr = [...tableData.data];
                                const ii = tableData.data.findIndex(
                                  (r) => r.tableRowIndex === row.tableRowIndex
                                );
                                arr[ii][`${val.key}`] = e.target.value;
                                arr[ii].isModified = true;
                                setTableData((prev) => ({
                                  ...prev,
                                  data: arr,
                                }));
                                callOnChangeFunc();
                              }}
                            >
                              <option key={`nothing`} value={""}></option>
                              {(val.optionFromRow
                                ? val.optionFromRow(row)
                                : val.option
                              )?.map((opt, index) => {
                                return (
                                  <option key={`${opt}-${index}`} value={opt}>
                                    {opt}
                                  </option>
                                );
                              })}
                            </select>
                          </td>
                        );
                      case "rowEdit":
                        return (
                          <td
                            style={{
                              textAlign: val.textAlign,
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                              cursor: "pointer",
                            }}
                            className={style.item}
                            key={index}
                            onClick={() => {
                              // 팝업 띄우는 메세지 추가 25.01.06 devgoodway
                              if (!window.confirm(i18n.t("common:ui.table.deleteConfirm"))) {
                                return;
                              }
                              setTableData((prev) => {
                                callOnChangeFunc(
                                  prev.data.filter(
                                    (a) => a.tableRowIndex !== row.tableRowIndex
                                  )
                                );
                                return {
                                  ...prev,
                                  data: prev.data.filter(
                                    (a) => a.tableRowIndex !== row.tableRowIndex
                                  ),
                                };
                              });
                            }}
                          >
                            <span
                              className={style.cell_pill}
                              style={{
                                ...cellInkStyle("red"),
                                border: "1px solid",
                                borderRadius: "4px",
                                padding: "4px",
                              }}
                            >
                              {i18n.t("common:ui.table.delete")}
                            </span>
                          </td>
                        );
                      case "date":
                        return (
                          <td
                            style={{
                              whiteSpace: val.whiteSpace,
                              wordBreak: val.wordBreak,
                              textAlign: val.textAlign,
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                            }}
                            className={style.item}
                            key={index}
                          >
                            {row[`${val.key}`] &&
                              dateFormat(new Date(row[`${val.key}`]))}
                          </td>
                        );
                      case "rowOrder":
                        return (
                          <td
                            style={{
                              textAlign: "center",
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                              width: val.width || "52px",
                              minWidth: val.width || "52px",
                              maxWidth: val.width || "52px",
                            }}
                            className={style.item}
                            key={index}
                          >
                            <button
                              type="button"
                              className={`${style.dragHandle} ${
                                !dndEnabled ? style.dragHandleDisabled : ""
                              }`}
                              draggable={dndEnabled}
                              title={
                                dndEnabled
                                  ? i18n.t("common:ui.table.drag")
                                  : i18n.t("common:ui.table.dragDisabled")
                              }
                              aria-label={i18n.t("common:ui.table.drag")}
                              onDragStart={(e) =>
                                handleRowDragStart(e, rowIndex)
                              }
                              onDragEnd={handleRowDragEnd}
                            >
                              <Svg
                                type="dragIndicator"
                                width="20px"
                                height="20px"
                              />
                            </button>
                          </td>
                        );

                      default:
                        return (
                          <td
                            style={{
                              whiteSpace: val.whiteSpace,
                              wordBreak: val.wordBreak,
                              textAlign: val.textAlign,
                              fontSize: val.fontSize,
                              fontWeight: val.fontWeight,
                              cursor: val.cursor || 'default',
                            }}
                            className={style.item}
                            key={index}
                            onClick={(_e) => { if(typeof(val.onClick) !== 'undefined') val.onClick(rowForHandler(row)) }}
                          >
                            {val.render ? val.render(row[`${val.key}`], row) : row[`${val.key}`]}
                            {val.byteCalc && (
                              <div className={style.byte_calc}>
                                {byteLength(row[`${val.key}`])}{" "}
                                bytes
                              </div>
                            )}
                          </td>
                        );
                    }
                  })}
                </tr>
              );
            })}
          {props.emptyState && visibleRowCount === 0 && (
            <tr>
              <td colSpan={props.header.length} className={style.empty_state}>
                <span className={style.empty_state_icon} aria-hidden>
                  <Svg
                    type={viewSearch ? "search" : "description"}
                    width="20px"
                    height="20px"
                  />
                </span>
                <strong className={style.empty_state_title}>
                  {viewSearch
                    ? props.emptyState.noResultTitle(viewSearch)
                    : props.emptyState.title}
                </strong>
                <span className={style.empty_state_desc}>
                  {viewSearch
                    ? i18n.t("common:ui.table.tryOther")
                    : props.emptyState.description}
                </span>
                {viewSearch && (
                  <button
                    type="button"
                    className={style.empty_state_clear}
                    onClick={() => setSearchParam("")}
                  >
                    {i18n.t("common:ui.table.clearSearch")}
                  </button>
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
export default Table;
