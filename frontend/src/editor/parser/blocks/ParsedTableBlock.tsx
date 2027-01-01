import i18n from "i18n";
import { useAuth } from "contexts/authContext";
import _, { isArray, isNumber } from "lodash";
import DOMPurify from "dompurify";
import React from "react";
import style from "../../editor.module.scss";
import { matchesDataFilter } from "../../functions/dataConnFilters";
import { sortDataRows } from "../../functions/sortDataRows";
import ParsedDataText from "./ParsedDataText";
import ParsedFileCell from "./ParsedFileCell";
import LevelMarks from "./LevelMarks";
import { parsedCellStyle, parsedTableStyle } from "./parsedCellStyle";
import { headRows, repeatRowIndex } from "../tableRepeat";
import { fillSubjectItems } from "../../functions/subjectItemFallback";
import { docFormArchive } from "../../functions/docFormArchive";
import { cellHtml, cellPlainText, isPlainCellText } from "../../functions/cellText";
import { readEditableText } from "../../functions/editableText";
import { addArchiveTotals, addPointTotals } from "../../functions/rowTotals";
import { drawnRows, type DrawnRow } from "../../functions/tableGrid";
import type { CellData } from "../../types";

type Props = {
  blockData: any;
  auth: "edit" | "view";
  returnData: any;
  type: "timetable" | "archive" | "syllabus";
  defaultValues?: any;
  defaultTimetable?: any;
  idTimetable?: any;
  onClickCourse?: any;
  dbData?: any;
  strictMode?: boolean;
};

/** 저장 키는 셀 id. 예전 name 키 값은 하위 호환으로만 읽음 */
function readByCellKey(store: any, data: { id?: string; name?: string }) {
  if (!store || !data) return undefined;
  if (data.id != null && store[data.id] !== undefined) return store[data.id];
  if (data.name != null && store[data.name] !== undefined) return store[data.name];
  return undefined;
}

function writeByCellId(store: any, data: { id?: string; name?: string }, value: any) {
  if (!store || !data?.id) return;
  store[data.id] = value;
  // 예전 name 키에 남아 있던 값과 혼선되지 않도록 정리
  if (data.name && data.name !== data.id && data.name in store) {
    delete store[data.name];
  }
}

function deleteByCellId(store: any, data: { id?: string; name?: string }) {
  if (!store || !data) return;
  if (data.id != null) delete store[data.id];
  if (data.name && data.name !== data.id) delete store[data.name];
}

/** 글 칸의 글. 서식이 없는 값은 글자 그대로 그린다. */
const CellText = ({ text }: { text?: string }) =>
  isPlainCellText(String(text ?? "")) ? <>{text}</> : <span dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(cellHtml(text)) }} />;

/** 인쇄할 때 쪽을 나누지 않고 통째로 넘기는 표의 줄 수(기준표, 서명). 더 긴 표를 넘기면 앞쪽이 비어 보인다 */
const WHOLE_ROWS = 8;

/** 반복 줄에서 칸이 읽는 첫 자료의 값 */
const levelOf = (cell: CellData, row: any) => {
  const piece = cell.dataText?.find((one): one is { tag: "DATA"; location: string } => typeof one === "object" && one.tag === "DATA");
  return piece && row[piece.location.split("//").pop() || ""];
};

/** 시간표에서 고른 시간의 요일: 첫 줄에 적힌 글 */
const dayOf = (head: CellData | undefined) => (head?.data?.text === undefined ? undefined : cellPlainText(head.data.text));

const ParsedTableBlock = (props: Props) => {
  const { currentSchool } = useAuth();

  const SetColumn = () => {
    const columns = props.blockData?.data?.columns;
    if (columns && isArray(columns)) {
      const columnsSum = columns.reduce((a: number, b: number) => a + b, 0);
      let result = [];
      for (let i = 0; i < columns.length; i++) {
        result.push(
          <col width={`${(100 / columnsSum) * columns[i]}%`} key={i} />
        );
      }
      return <colgroup>{result}</colgroup>;
    }
    return <colgroup></colgroup>;
  };
  const repeat = sortDataRows(
    _.cloneDeep(_.get(props.dbData, props.blockData.data?.dataRepeat?.by.split("//"))),
    props.blockData.data?.dataOrder
  );

  // 필터

// CELL 필터
  let cellName : any [] = [];
  // filteredRepeat 배열의 각 항목에 대해 반복합니다.
  _.forEach(repeat, (item : any, index : number) => {
    // props로 전달된 dataCellFilter가 비어있지 않은 경우에만 아래 코드 블록을 실행합니다.
    if (props.blockData.data.dataCellFilter?.length > 0) {
      // dataCellFilter 배열의 각 filter에 대해 반복합니다.
      _.forEach(props.blockData.data.dataCellFilter, (filter: any) => {
        // 조건에 맞지 않으면 해당 cell 값을 비움 (기존: 실패 시 cell 수집)
        if (!matchesDataFilter(item, filter)) {
          if (filter.cell) {
            cellName = [...cellName, filter.cell];
          }
        }
      })
      // cellName 배열에 저장된 값들에 대해 반복합니다.
      _.forEach(cellName, (cv: any, ci: number) => {      
        // item[cv] 값을 빈 문자열로 변경하여 해당 데이터 항목의 값을 비웁니다.
        item[cv] = null;
      })
      // 작업이 끝난 후, cellName 배열을 초기화합니다.
      cellName = [];
    }
  });
  
  const repeatRow = repeatRowIndex(props.blockData.data.dataRepeat, props.blockData.data.table); // 창과 같은 반복 시작 행(#2479)
  let filteredRepeat: any[] = repeat.filter((v: any, i: number) => {
     // AND 필터: 모든 조건이 맞아야 통과
    if (props.blockData.data.dataFilter?.length > 0) {
      const failed = props.blockData.data.dataFilter.some(
        (filter: any) => !matchesDataFilter(v, filter)
      );
      if (failed) {
        return false;
      }
    }
    // OR 필터: 하나라도 맞으면 통과 (전부 실패 시 제외)
    if (props.blockData.data.dataOrFilter?.length > 0) {
      const anyMatch = props.blockData.data.dataOrFilter.some((filter: any) =>
        matchesDataFilter(v, filter)
      );
      if (!anyMatch) {
        return false;
      }
    }
  return true;
});
  filteredRepeat = fillSubjectItems(filteredRepeat, props.dbData, props.blockData.data?.dataRepeat?.by, props.blockData.data?.subjectItemEmpty);

  // sort
  if (
    props.blockData.data?.dataRepeat?.by.split("//").includes("archive") &&
    repeat
  ) {
    const z =
      props.blockData.data?.dataRepeat?.by.split("//")[
        props.blockData.data?.dataRepeat?.by.split("//").length - 1
      ];
    const fields = docFormArchive(props.dbData, props.blockData.data?.dataRepeat?.by, currentSchool).find((o: any) => o.label === z)?.fields ?? [];
    addArchiveTotals(filteredRepeat, fields);
  }

  //evaluation total
  addPointTotals(filteredRepeat);

  // max
  if (
    props.blockData.data.dataRepeat?.max !== undefined && // max 속성이 정의되어 있는지 확인
    isNumber(props.blockData.data.dataRepeat.max) && // max가 숫자인지 확인
    props.blockData.data.dataRepeat.max > 0 // max가 음수가 아닌지 확인 (선택 사항)
  ) {
    filteredRepeat = filteredRepeat.slice(
      0,
      props.blockData.data.dataRepeat.max
    );
  }
  const Cell = ({
    data,
    dataRepeatIndex,
    dataRepeat,
    row,
    table,
    colIndex,
  }: {
    data: any;
    dataRepeat?: any[];
    dataRepeatIndex?: number;
    row: any;
    table: any;
    colIndex: number;
  }) => {
    switch (data.type) {
      case "paragraph":
        return (
          <div
            className={style.cell}
            style={{ textAlign: data.align, fontSize: data.fontSize }}
          >
            <CellText text={data.data?.text} />
          </div>
        );

      case "data":
        return (
          <div
            className={style.cell}
            style={{ textAlign: data.align, fontSize: data.fontSize }}
          >
            {data.levelMax ? <LevelMarks max={data.levelMax} value={dataRepeat ? levelOf(data, dataRepeat) : undefined} /> : null}
            <ParsedDataText dataText={data?.dataText} dbData={props.dbData} repeatRow={dataRepeat} />
          </div>
        );
      case "input": {
        const inputValue = readByCellKey(props.returnData, data) ?? "";
        return props.auth === "edit" ? (
          <div
            className={`${style.cell} ${style.input}`}
            style={{ textAlign: data.align }}
            placeholder={data.placeholder ?? i18n.t("editor:form.input")}
            contentEditable
            onClick={() => {}}
            defaultValue={inputValue}
            data-inputrequired={data.required}
            suppressContentEditableWarning
            onInput={(e) => {
              // 다 지운 칸에 브라우저가 남기는 <br>을 치워야 안내 글과 필수 표시(:empty)가 돌아온다(#2559)
              if (e.currentTarget.innerHTML === "<br>") e.currentTarget.innerHTML = "";
              writeByCellId(
                props.returnData,
                data,
                readEditableText(e.currentTarget)
              );
            }}
          >
            {inputValue}
          </div>
        ) : (
          <div>
            <div className={style.cell} style={{ textAlign: data.align }}>
              {readByCellKey(props.defaultValues, data)}
            </div>
          </div>
        );
      }
      case "select": {
        const chosen = String(readByCellKey(props.defaultValues, data) ?? "");
        const options: { id: string; text: string; value: string }[] = data.options ?? [];
        const picked = options.find((option) => String(option.value) === chosen);
        if (props.auth !== "edit") {
          return (
            <div className={style.cell} style={{ textAlign: data.align, fontSize: data.fontSize }}>
              {picked ? picked.text : chosen}
            </div>
          );
        }
        return (
          <div
            className={`${style.cell} ${style.select}`}
            placeholder={data.placeholder ?? i18n.t("editor:form.input")}
          >
            <select
              style={{ textAlign: data.align, fontSize: data.fontSize }}
              onChange={(e) => {
                if (e.target.value) writeByCellId(props.returnData, data, e.target.value);
                else deleteByCellId(props.returnData, data);
              }}
              defaultValue={chosen}
            >
              {/* 고르지 않은 칸은 빈 채로 둔다. 첫 항목을 보이면 고른 것처럼 보이지만 저장된 값은 없다. */}
              {!options.some((option) => String(option.value) === "") && <option value="" />}
              {chosen && !picked && <option value={chosen}>{chosen}</option>}
              {options.map((option) => (
                <option key={option.id} value={option.value}>
                  {option.text}
                </option>
              ))}
            </select>
          </div>
        );
      }
      case "checkbox": {
        const timetableLabel = readByCellKey(props.defaultTimetable, data);
        if (timetableLabel) {
          return (
            <div
              className={style.cell}
              style={{
                textAlign: data.align,
                fontSize: data.fontSize,
                cursor: "pointer",
              }}
              onClick={() => {
                const courseId = readByCellKey(props.idTimetable, data);
                if (props.onClickCourse && courseId) {
                  props.onClickCourse(courseId);
                }
              }}
            >
              {timetableLabel}
            </div>
          );
        }
        const checkedValue = readByCellKey(props.defaultValues, data);
        const cellName = data?.name?.trim(); // 시간표의 「월1」처럼 칸에 정해 둔 이름
        return (
          <div
            className={style.cell}
            style={{ textAlign: data.align, fontSize: data.fontSize }}
          >
            {props.auth !== "edit" && props.type !== "timetable" && (
              // 볼 때와 인쇄할 때도 고른 것이 보여야 한다. 시간표의 빈 시간은 그대로 빈칸이다.
              <input type="checkbox" aria-label={cellName} checked={!!checkedValue} readOnly disabled />
            )}
            {props.auth === "edit" && (
              <input
                type="checkbox"
                aria-label={cellName}
                defaultChecked={checkedValue === true || !!checkedValue}
                disabled={props.strictMode}
                onChange={(e) => {
                  if (e.target.checked) {
                    const payload: Record<string, any> = {
                      label: cellName || data?.id,
                    };
                    if (props.type === "timetable") {
                      Object.assign(payload, {
                        day: dayOf(table[0][colIndex]),
                        start: data?.timeRangeStart ?? row[0]?.timeRangeStart,
                        end: data?.timeRangeEnd ?? row[0]?.timeRangeEnd,
                      });
                    }
                    writeByCellId(props.returnData, data, payload);
                  } else {
                    deleteByCellId(props.returnData, data);
                  }
                }}
              />
            )}
          </div>
        );
      }
      case "file": {
        const editable = props.auth === "edit" && !props.strictMode;
        return (
          <ParsedFileCell
            value={readByCellKey(
              editable ? props.returnData : props.defaultValues,
              data
            )}
            cell={data}
            onChange={
              editable
                ? (items) => {
                    if (items.length) {
                      writeByCellId(props.returnData, data, items);
                    } else {
                      deleteByCellId(props.returnData, data);
                    }
                  }
                : undefined
            }
          />
        );
      }
      case "timeRange":
        return (
          <div className={style.cell} style={{ textAlign: data.align }}>
            {data.timeRangeDisplayText || `${data.timeRangeStart || "00:00"} ~ ${data.timeRangeEnd || "00:00"}`}
          </div>
        );

      default:
        return (
          <div className={style.cell} style={{ textAlign: data.align }}>
            <CellText text={data.data?.text} />
          </div>
        );
    }
  };

  const table: CellData[][] = props.blockData.data.table;
  const renderCell = (cell: CellData, ind: number, { cells, item, copy, rowSpans }: DrawnRow<any>) => {
    const Tag = cell?.isHeader ? "th" : "td";
    return (
      <Tag
        key={ind}
        colSpan={cell?.colSpan}
        rowSpan={rowSpans[ind]}
        style={parsedCellStyle(cell, props.blockData.data)}
      >
        <Cell data={cell} dataRepeat={item} dataRepeatIndex={copy} row={cells} table={table} colIndex={ind} />
      </Tag>
    );
  };

  const rows = drawnRows(table, repeatRow, filteredRepeat);
  const heads = headRows(table, repeatRow);
  const renderRow = (drawn: DrawnRow<any>) => (
    <tr key={drawn.copy === undefined ? drawn.row : `${drawn.row}-${drawn.copy}`} style={{ height: props.blockData.data.rowHeight }}>
      {drawn.cells.map((cell, ind) => (drawn.covered[ind] ? null : renderCell(cell, ind, drawn)))}
    </tr>
  );
  // 반복할 자료가 없어 한 줄도 그리지 않는 표는 빈 자리도 남기지 않는다.
  if (!rows.length) return null;

  return (
    <div
      className={repeatRow === null && rows.length <= WHOLE_ROWS ? `${style.parsed_block} ${style.whole}` : style.parsed_block}
      style={{ width: `${props.blockData.data.width ?? 100}%` }}
    >
      <table
        className={style.table}
        style={parsedTableStyle(props.blockData.data)}
      >
      <SetColumn />
      {heads > 0 && <thead>{rows.slice(0, heads).map(renderRow)}</thead>}
      <tbody>{rows.slice(heads).map(renderRow)}</tbody>
      </table>
    </div>
  );
};

export default ParsedTableBlock;
