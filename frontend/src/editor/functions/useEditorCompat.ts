/**
 * Compatibility bridge: provides the old useEditor() interface
 * backed by the new Zustand store.
 *
 * Use this ONLY for legacy components (DataConnPopup)
 * that haven't been migrated yet. New code should use useEditorStore directly.
 */
import useEditorStore from "../store/useEditorStore";

export function useEditorCompat() {
  const getCurrentBlock = (): { id: string; type: string; data: any } | undefined => {
    return useEditorStore.getState().getSelectedBlock() as any;
  };

  const getCurrentCell = () => {
    return useEditorStore.getState().getSelectedCell();
  };

  const getCurrentCellIndex = () => {
    const { selectedBlockId, selectedCellPosition } = useEditorStore.getState();
    return {
      id: selectedBlockId,
      row: selectedCellPosition?.row ?? 0,
      column: selectedCellPosition?.col ?? 0,
    };
  };

  return {
    getCurrentBlock,
    getCurrentCell,
    getCurrentCellIndex,
  };
}
