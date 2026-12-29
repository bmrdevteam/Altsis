import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { selectedTextOf } from "./extensions/selectionShare";
import style from "./editorTools.module.scss";

type Props = { editor: Editor };

const selectedLength = (editor: Editor): number =>
  Array.from(selectedTextOf(editor).replace(/\n/g, "")).length;

/**
 * 고른 글자 수. 고른 글은 Alter에 함께 넘어가므로(extensions/selectionShare.ts) 무엇이 넘어가는지 알 수 있게 보인다.
 * 문서 줄의 다른 것과 달리 커서 이동에 반응해야 해서 따로 둔다.
 */
const SelectionCount = ({ editor }: Props) => {
  const [count, setCount] = useState(() => selectedLength(editor));

  useEffect(() => {
    const refresh = () => setCount(selectedLength(editor));
    refresh();
    editor.on("selectionUpdate", refresh);
    return () => {
      editor.off("selectionUpdate", refresh);
    };
  }, [editor]);

  if (count === 0) return null;
  return (
    <span className={style.selectionCount}>
      {i18n.t(count === 1 ? "editor:doc.selectedOne" : "editor:doc.selectedMany", { n: count.toLocaleString(intlLocale()) })}
    </span>
  );
};

export default SelectionCount;
