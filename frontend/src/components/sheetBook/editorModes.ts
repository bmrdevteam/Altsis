/**
 * 에디터 모드. 새 모드(발표·홈페이지)는 여기와 저장 방식(postSource)에 더한다.
 * 저장 값이라 이름을 바꾸지 않는다.
 */
export const EDITOR_MODES = ["document", "sheet"] as const;
export type TEditorMode = typeof EDITOR_MODES[number];

export const isEditorMode = (value: unknown): value is TEditorMode => EDITOR_MODES.includes(value as TEditorMode);
