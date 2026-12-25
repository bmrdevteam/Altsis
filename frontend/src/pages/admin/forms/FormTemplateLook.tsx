/**
 * @file 관리자 양식 템플릿(시간표·강의계획서·출력)의 「양식」 보기(#2813): 글 블록은 글로, 표는 표로 그린다.
 * 템플릿 고르기 창의 미리 보기에 들어간다. 모양만 보여 주는 그림이라 글씨 크기·색 같은 꾸밈은 옮기지 않는다.
 * 표 칸의 글은 줄 목록과 같은 규칙(formTemplates.ts의 cellText)으로 뽑는다:
 * 직접 쓴 글, 자료 연결이면 연결한 항목 이름, 입력 칸이면 칸 이름.
 */
import style from "components/template/showcase.module.scss";
import { cellText, plainText } from "./formTemplates";

type TCell = { key: string; cell: any; colSpan: number; rowSpan: number };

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

const FormTemplateLook = ({ payload }: { payload: any }) => {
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
                        return (
                          <Tag
                            key={cellKey}
                            colSpan={colSpan}
                            rowSpan={rowSpan}
                            className={
                              isNamedCell(cell) ? style.lookCellName : undefined
                            }
                          >
                            {cellText(cell)}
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
