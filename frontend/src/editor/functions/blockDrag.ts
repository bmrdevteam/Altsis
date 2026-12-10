/** dataTransfer type for a dragged editor block (never text, so a drop
 *  on a text block cannot paste anything into it). */
export const BLOCK_DRAG_TYPE = "application/x-altsis-editor-block";

export type DropPosition = "before" | "after";

/**
 * Which side of a block the pointer is on. Full-width blocks stack, so the
 * vertical half decides; narrower blocks can sit side by side, so the
 * horizontal half decides.
 */
export function dropPositionFor(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
  sideBySide: boolean
): DropPosition {
  if (sideBySide) {
    return clientX < rect.left + rect.width / 2 ? "before" : "after";
  }
  return clientY < rect.top + rect.height / 2 ? "before" : "after";
}

/**
 * Index to pass to moveBlock(from, to) when dropping the block at `from`
 * before/after the block at `target`. Returns null when it would not move.
 */
export function dropIndexFor(
  from: number,
  target: number,
  position: DropPosition
): number | null {
  let to = position === "before" ? target : target + 1;
  // Removing the dragged block first shifts everything after it up by one.
  if (from < to) to -= 1;
  return to === from ? null : to;
}
