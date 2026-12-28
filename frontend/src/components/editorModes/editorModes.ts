/**
 * 에디터 모드. 새 모드는 여기와 원본 종류(sources.ts), 서버(postSource.js)에 더한다.
 * 저장 값이라 이름을 바꾸지 않는다.
 */
export const EDITOR_MODES = ["document", "sheet", "slides", "hwp", "site"] as const;
export type TEditorMode = (typeof EDITOR_MODES)[number];
/** 원본이 파일인 모드. 문서는 본문(마크다운)이 원본이다. */
export type TSourceMode = Exclude<TEditorMode, "document">;
export const SOURCE_MODES: readonly TSourceMode[] = ["sheet", "slides", "hwp", "site"];

export const isSourceMode = (value: unknown): value is TSourceMode => SOURCE_MODES.includes(value as TSourceMode);

/** Alter가 초안을 넣을 수 있는 모드. 한글에 넣는 초안은 없다. */
export type TDraftMode = Exclude<TSourceMode, "hwp">;
export const takesDraft = (mode: TSourceMode): mode is TDraftMode => mode !== "hwp";
