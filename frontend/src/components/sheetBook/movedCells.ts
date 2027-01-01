/**
 * 고른 칸의 내용이 자리를 옮기면 수식 줄이 다시 읽게 한다.
 * 엔진은 칸에 값을 적거나 칸을 잘라 붙일 때만 다시 읽어서, 정렬하거나 그것을 되돌린 뒤에는 수식 줄에 옛 값이 남고
 * 그 줄에서 이어 고치면 옛 값이 새 칸에 들어간다.
 */
import type { TEditorBridge } from "@univerjs/preset-sheets-core";

const MOVING = /^sheet\.mutation\.(reorder-range|move-rows|move-columns|insert-row|remove-rows|insert-col|remove-col)$/;

type TCommands = { onCommandExecuted(listener: (command: { id: string }) => void): { dispose(): void } };

/** @param hasCell 그 자리가 시트 안인가. 되돌리면 고른 줄이 없어지기도 한다 */
export const rereadMovedCell = (
  commands: TCommands,
  bridgeOf: () => TEditorBridge,
  hasCell: (row: number, column: number) => boolean,
) =>
  commands.onCommandExecuted(({ id }) => {
    if (!MOVING.test(id)) return;
    // 되돌리기 하나는 여러 일로 이루어진다. 그것이 다 끝난 뒤에 읽는다
    queueMicrotask(() => {
      const bridge = bridgeOf();
      const at = bridge.getEditLocation();
      if (at && !bridge.isVisible().visible && hasCell(at.row, at.column)) bridge.refreshEditCellState();
    });
  });
