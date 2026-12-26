import style from "./archiveTable.module.scss";

/** 지금 그 칸을 고치는 다른 사람 */
export type CellEditor = { name: string; tone: number };

const TONES = 4;
/** 사람을 가르는 색. 테마 색에서 만들어 어느 테마에서나 읽힌다 */
export const toneClass = (tone: number) => style[`tone${tone % TONES}`];

const EditorTag = ({ editor }: { editor: CellEditor }) => <span className={style.tag}>{editor.name}</span>;

export default EditorTag;
