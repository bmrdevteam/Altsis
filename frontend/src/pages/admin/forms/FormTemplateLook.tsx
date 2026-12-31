/**
 * @file 관리자 양식 템플릿(시간표·강의계획서·출력)의 「양식」 보기(#2813): 글 블록은 글로, 표는 표로 그린다.
 * 템플릿 고르기 창의 미리 보기에 들어간다. 모양만 보여 주는 그림이라 글씨 크기·색 같은 꾸밈은 옮기지 않는다.
 * 테두리를 없앤 칸만 다르다 — 표가 아니라 종이의 글이라(증명서·상장) 자리와 크기까지 옮긴다.
 * 표 칸의 글은 줄 목록과 같은 규칙(formTemplates.ts의 cellText)으로 뽑는다:
 * 직접 쓴 글, 자료 연결이면 연결한 항목 이름, 입력 칸이면 칸 이름.
 * 이름만 있는 칸에는 예시를 채운다(components/template/page/examples). 모르는 이름이면 이름을 옅게 적는다.
 */
import type { CSSProperties } from "react";
import { chosenOf, namedExample } from "components/samples/examples/examples";
import type { TExamples } from "components/samples/examples/types";
import style from "components/template/look.module.scss";
import { cellText, linkedPieces, plainText } from "./formTemplates";

type TCell = { key: string; cell: any; colSpan: number; rowSpan: number };

/** 테두리를 없앤 칸의 모양. 다른 칸은 미리 보기의 표 모양 그대로다 */
export const bareCellStyle = (cell: any): CSSProperties | undefined =>
  cell?.borderStyle === "none"
    ? { border: "none", textAlign: cell.align, fontSize: cell.fontSize, fontWeight: cell.fontWeight, padding: "12px 8px" }
    : undefined;

const spanOf = (value: unknown) => Math.max(1, Math.floor(Number(value)) || 1);

/**
 * 표의 줄마다 그릴 칸. 합친 칸(colSpan·rowSpan)에 가려진 자리의 칸은 뺀다 —
 * 본문에는 가려진 자리에도 빈 칸이 그대로 들어 있다.
 */
export const visibleCells = (table: unknown): TCell[][] => {
  const rows: any[][] = Array.isArray(table)
    ? table.map((row) => (Array.isArray(row) ? row : []))
    : [];
  const covered = new Set<string>();
  return rows.map((row, r) =>
    row.flatMap((cell, c) => {
      if (covered.has(`${r}:${c}`)) return [];
      const colSpan = spanOf(cell?.colSpan);
      const rowSpan = spanOf(cell?.rowSpan);
      for (let dr = 0; dr < rowSpan; dr += 1)
        for (let dc = 0; dc < colSpan; dc += 1)
          if (dr || dc) covered.add(`${r + dr}:${c + dc}`);
      return [{ key: String(cell?.id ?? `${r}:${c}`), cell, colSpan, rowSpan }];
    }),
  );
};

/** 직접 쓴 글이 없는 칸(입력 칸, 자료 연결)의 이름은 옅게 적는다 */
const isNamedCell = (cell: any) => !plainText(cell?.data?.text);

/** 칸에 적을 글과, 예시를 몰라 이름만 적는지 */
const shownCell = (cell: any, examples: TExamples) => {
  const name = cellText(cell);
  if (cell?.type === "timeRange")
    return { text: name || String(cell.timeRangeDisplayText || "") };
  if (!isNamedCell(cell)) return { text: name };
  const pieces = linkedPieces(cell);
  // 「성명: (자료) 성별: (자료)」처럼 글과 자료가 섞인 칸은 조각마다 채운다
  if (pieces.length > 1 && pieces.some(({ isData }) => isData))
    return { text: plainText(pieces.map(({ text, isData }) => (isData ? (namedExample(examples, text) ?? text) : text)).join(" ")) };
  const text = namedExample(examples, name) ?? chosenOf(cell)[0];
  return text === undefined ? { text: name, isName: true } : { text };
};

const FormTemplateLook = ({
  payload,
  examples,
}: {
  payload: any;
  examples: TExamples;
}) => {
  const blocks: any[] = Array.isArray(payload?.data) ? payload.data : [];
  return (
    <div className={style.look}>
      {blocks.map((block, index) => {
        const key = String(block?.id ?? index);
        if (Array.isArray(block?.data?.table))
          return (
            <div key={key} className={style.lookTableWrap}>
              <table className={style.lookTable}>
                <tbody>
                  {visibleCells(block.data.table).map((row, r) => (
                    <tr key={r}>
                      {row.map(({ key: cellKey, cell, colSpan, rowSpan }) => {
                        const Tag = cell?.isHeader ? "th" : "td";
                        const { text, isName } = shownCell(cell, examples);
                        return (
                          <Tag
                            key={cellKey}
                            colSpan={colSpan}
                            rowSpan={rowSpan}
                            className={isName ? style.lookCellName : undefined}
                            style={bareCellStyle(cell)}
                          >
                            {text}
                          </Tag>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        const text = plainText(block?.data?.text);
        return text ? (
          <p key={key} className={style.lookHeading}>
            {text}
          </p>
        ) : null;
      })}
    </div>
  );
};

export default FormTemplateLook;
