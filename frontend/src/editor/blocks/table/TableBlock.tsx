import React, { useEffect, useMemo } from "react";
import style from "../../editor.module.scss";
import useEditorStore from "../../store/useEditorStore";
import { cellImageOf } from "../../functions/blockLook";
import { coveredCells } from "../../functions/tableGrid";
import { CellData, CellRange, TableBlockData } from "../../types";
import CheckBoxCell from "./CheckBoxCell";
import DataCell from "./DataCell";
import FileCell from "./FileCell";
import InputCell from "./InputCell";
import ParagraphCell from "./ParagraphCell";
import SelectCell from "./SelectCell";
import TimeCell from "./TimeCell";
import TimeRangeCell from "./TimeRangeCell";
import { caretEdges, editableRootOf } from "../../richText/caretEdges";

type Props = { blockId: string; index: number };

/** 줄 안에서 칸을 알아보는 이름. 자리 번호로 알아보면 줄이나 칸을 넣고 뺄 때 옆 칸의 입력기가 남의 글을 물려받는다. */
const cellKeys = (row: (CellData | null | undefined)[]) =>
  row.map((cell, i) => (cell?.id && row.findIndex((one) => one?.id === cell.id) === i ? cell.id : i));

/** 방향키로 제 값을 바꾸는 칸(시간, 선택) */
const usesArrows = (target: EventTarget) => target instanceof Element && target.matches('select, input:not([type="checkbox"])');

const TableBlock = (props: Props) => {
  const block = useEditorStore((s) => s.blocks[props.index]);
  const selectCell = useEditorStore((s) => s.selectCell);
  const selectedCellPos = useEditorStore((s) => s.selectedCellPosition);
  const selectedBlockId = useEditorStore((s) => s.selectedBlockId);
  const selectedCellRange = useEditorStore((s) => s.selectedCellRange);
  const startCellDrag = useEditorStore((s) => s.startCellDrag);
  const updateCellDrag = useEditorStore((s) => s.updateCellDrag);
  const endCellDrag = useEditorStore((s) => s.endCellDrag);
  const mode = useEditorStore((s) => s.mode);

  const data = block ? (block.data as TableBlockData) : null;

  // 가려진 칸과, 키보드로 옮겨 다닐 보이는 칸
  const { covered, visibleCells } = useMemo(() => {
    const hidden = coveredCells(data?.table ?? []);
    return {
      covered: hidden,
      visibleCells: hidden.flatMap((row, r) => row.flatMap((isHidden, c) => (isHidden ? [] : [{ row: r, col: c }]))),
    };
  }, [data?.table]);

  useEffect(() => {
    const handleMouseUp = () => {
      const state = useEditorStore.getState();
      if (!state.isDraggingCells) return;
      if (state.selectedBlockId !== props.blockId) return;

      const range = state.selectedCellRange;
      const isSingleClick =
        range &&
        range.start.row === range.end.row &&
        range.start.col === range.end.col;

      endCellDrag();

      // Focus cell content after single click
      if (isSingleClick && data?.table) {
        const cell = data.table[range.start.row]?.[range.start.col];
        if (cell?.id) {
          setTimeout(() => {
            const el = document.getElementById(cell.id);
            if (el) {
              const editable = el.querySelector(
                '[contenteditable="true"]'
              ) as HTMLElement;
              if (editable) {
                editable.focus();
              } else {
                el.focus();
              }
            }
          }, 0);
        }
      }
    };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, [endCellDrag, data?.table, props.blockId]);

  if (!block || !data) return null;

  const renderColumns = () => {
    const columns = data?.columns;
    if (columns && Array.isArray(columns)) {
      const columnsSum = columns.reduce((a: number, b: any) => a + Number(b), 0);
      const result = [];
      for (let i = 0; i < columns.length; i++) {
        result.push(
          <col width={`${(100 / columnsSum) * Number(columns[i])}%`} key={i} />
        );
      }
      return <colgroup>{result}</colgroup>;
    }
    return <colgroup></colgroup>;
  };

  const renderCell = (type: string, col: number, row: number) => {
    const cellProps = {
      column: col,
      row: row,
      blockIndex: props.index,
      blockId: props.blockId,
    };

    switch (type) {
      case "paragraph":
        return <ParagraphCell {...cellProps} />;
      case "data":
        return <DataCell {...cellProps} />;
      case "time":
        return <TimeCell {...cellProps} />;
      case "timeRange":
        return <TimeRangeCell {...cellProps} />;
      case "input":
        return <InputCell {...cellProps} />;
      case "select":
        return <SelectCell {...cellProps} />;
      case "checkbox":
        return <CheckBoxCell {...cellProps} />;
      case "file":
        return <FileCell {...cellProps} />;
      default:
        return <ParagraphCell {...cellProps} />;
    }
  };

  const isCellInRange = (row: number, col: number, range: CellRange | null): boolean => {
    if (!range) return false;
    const minRow = Math.min(range.start.row, range.end.row);
    const maxRow = Math.max(range.start.row, range.end.row);
    const minCol = Math.min(range.start.col, range.end.col);
    const maxCol = Math.max(range.start.col, range.end.col);
    return row >= minRow && row <= maxRow && col >= minCol && col <= maxCol;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Don't intercept keys during IME composition (e.g., Korean input)
    if (e.nativeEvent.isComposing) return;

    const pos = selectedCellPos;
    if (!pos || selectedBlockId !== props.blockId) return;

    if (e.key.startsWith("Arrow") && usesArrows(e.target)) return;

    const { row, col } = pos;
    const currentIdx = visibleCells.findIndex((v) => v.row === row && v.col === col);
    if (currentIdx === -1) return;

    let nextPos: { row: number; col: number } | null = null;

    // 글 칸에서는 커서가 글의 가장자리에 있을 때만 방향키로 칸을 옮긴다.
    // 범위를 골랐으면(edges가 null) 칸을 옮기지 않고 브라우저가 고른 것을 풀게 둔다.
    const textField = editableRootOf(e.target);
    const inTextField = !!textField;
    const edges = textField
      ? caretEdges(textField, window.getSelection())
      : null;

    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) {
        if (currentIdx > 0) {
          nextPos = visibleCells[currentIdx - 1];
        }
      } else {
        if (currentIdx < visibleCells.length - 1) {
          nextPos = visibleCells[currentIdx + 1];
        }
      }
    } else if (e.key === "ArrowRight") {
      if (edges ? !edges.atEnd : inTextField) return;
      for (let i = currentIdx + 1; i < visibleCells.length; i++) {
        if (visibleCells[i].row === row) {
          nextPos = visibleCells[i];
          break;
        }
      }
    } else if (e.key === "ArrowLeft") {
      if (edges ? !edges.atStart : inTextField) return;
      for (let i = currentIdx - 1; i >= 0; i--) {
        if (visibleCells[i].row === row) {
          nextPos = visibleCells[i];
          break;
        }
      }
    } else if (e.key === "ArrowDown") {
      // 여러 줄 칸에서는 마지막 줄에서만 아래 칸으로 넘어간다.
      if (edges ? !edges.onLastLine : inTextField) return;
      e.preventDefault();
      for (let i = currentIdx + 1; i < visibleCells.length; i++) {
        if (visibleCells[i].row > row) {
          nextPos = visibleCells[i];
          // Try to find one at the same column
          for (let j = i; j < visibleCells.length && visibleCells[j].row === visibleCells[i].row; j++) {
            if (visibleCells[j].col >= col) {
              nextPos = visibleCells[j];
              break;
            }
          }
          break;
        }
      }
    } else if (e.key === "ArrowUp") {
      if (edges ? !edges.onFirstLine : inTextField) return;
      e.preventDefault();
      const prevRows = visibleCells.filter((v) => v.row < row);
      if (prevRows.length > 0) {
        const targetRow = prevRows[prevRows.length - 1].row;
        const rowCells = prevRows.filter((v) => v.row === targetRow);
        nextPos = rowCells.find((v) => v.col >= col) ?? rowCells[rowCells.length - 1];
      }
    }

    if (nextPos) {
      selectCell(nextPos);
      // Focus the cell content for continued editing
      const cellData = data.table[nextPos.row]?.[nextPos.col];
      if (cellData?.id) {
        setTimeout(() => {
          const el = document.getElementById(cellData.id);
          if (el) {
            const editableChild = el.querySelector('[contenteditable="true"]') as HTMLElement;
            if (editableChild) {
              editableChild.focus();
            } else {
              el.focus();
            }
          }
        }, 0);
      }
    }
  };

  return (
    <div
      className={style.block}
      tabIndex={mode === "edit" ? 0 : undefined}
      onKeyDown={mode === "edit" ? handleKeyDown : undefined}
    >
      <table
        className={style.table}
        style={{
          fontSize: data.fontSize,
          fontFamily: data.fontFamily,
          fontWeight: data.fontWeight,
          borderWidth: data.borderWidth,
          borderColor: data.borderColor,
          borderStyle: data.borderStyle,
          borderRadius: data.borderRadius,
          backgroundColor: data.backgroundColor,
        }}
      >
        {renderColumns()}
        <tbody>
          {data.table !== undefined &&
            data.table.map((value: any, index: number) => {
              const keys = cellKeys(value);
              return (
                <tr key={index} style={{ height: data.rowHeight }}>
                  {value.map((val: any, ind: number) => {
                    if (covered[index]?.[ind]) {
                      return null;
                    }

                    const isThisBlock = selectedBlockId === props.blockId;
                    const isSingleSelected =
                      isThisBlock &&
                      selectedCellPos?.row === index &&
                      selectedCellPos?.col === ind &&
                      !selectedCellRange;
                    const isInRange =
                      isThisBlock &&
                      isCellInRange(index, ind, selectedCellRange);
                    const isSelected = isSingleSelected || isInRange;

                    const image = cellImageOf(val, data);
                    const cellStyle: React.CSSProperties = {
                      fontSize: val?.fontSize,
                      fontFamily: val?.fontFamily,
                      fontWeight: val?.fontWeight,
                      borderWidth: val?.borderWidth,
                      borderColor: val?.borderColor,
                      borderStyle: val?.borderStyle,
                      borderRadius: val?.borderRadius,
                      backgroundColor: val?.backgroundColor,
                      backgroundImage: image ? `url(${image})` : undefined,
                      backgroundSize: val?.backgroundSize || "cover",
                      backgroundPosition: val?.backgroundPosition || "center",
                    };

                    const Tag = val.isHeader ? "th" : "td";
                    const isEditMode = mode === "edit";
                    return (
                      <Tag
                        key={keys[ind]}
                        id={val.id}
                        onClick={!isEditMode ? () => selectCell({ row: index, col: ind }, props.blockId) : undefined}
                        onMouseDown={isEditMode ? (e: React.MouseEvent) => {
                          startCellDrag({ row: index, col: ind }, props.blockId);
                        } : undefined}
                        onMouseEnter={isEditMode ? (e: React.MouseEvent) => {
                          if (useEditorStore.getState().isDraggingCells) {
                            e.preventDefault();
                            updateCellDrag({ row: index, col: ind }, props.blockId);
                          }
                        } : undefined}
                        colSpan={val?.colSpan}
                        rowSpan={val?.rowSpan}
                        style={cellStyle}
                        className={
                          isSelected
                            ? isInRange && !isSingleSelected
                              ? style.selected_cell_range
                              : style.selected_cell
                            : undefined
                        }
                      >
                        {renderCell(val.type, ind, index)}
                      </Tag>
                    );
                  })}
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  );
};

export default React.memo(TableBlock);
