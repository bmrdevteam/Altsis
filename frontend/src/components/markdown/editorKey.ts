import type ko from "i18n/locales/ko/editor.json";

type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

/** 에디터 사전(editor)의 문구 키. 이름표 표에는 키만 두고 그릴 때 `i18n.t`로 찾는다. */
export type EditorKey = `editor:${Leaves<typeof ko>}`;
