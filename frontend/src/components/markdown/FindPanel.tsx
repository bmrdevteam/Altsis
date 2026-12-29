import { useState } from "react";
import type { Editor } from "@tiptap/react";
import FindBox from "components/editorRibbon/FindBox";
import { getFindState } from "./extensions/findReplace";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";

type Props = { editor: Editor };

/**
 * 문서의 찾기·바꾸기 창. 상태는 편집기 플러그인(extensions/findReplace.ts)이 갖고 여기서는 읽어 그린다.
 * Ctrl/⌘+F나 문서 줄의 「찾기」로 열고 Esc로 닫는다.
 */
const FindPanel = ({ editor }: Props) => {
  useEditorChromeTick(editor);
  const find = getFindState(editor);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");

  // 열릴 때 고른 글을 찾는 말로 넣는다.
  const [opened, setOpened] = useState(false);
  if (opened !== find.open) {
    setOpened(find.open);
    if (find.open) setQuery(find.query);
  }

  if (!find.open) return null;

  return (
    <FindBox
      query={query}
      to={replacement}
      total={find.matches.length}
      at={find.index}
      onQuery={(next) => {
        setQuery(next);
        editor.chain().setFindQuery(next).revealFind().run();
      }}
      onTo={setReplacement}
      onStep={(step) => (step < 0 ? editor.commands.findPrevious() : editor.commands.findNext())}
      onReplace={() => editor.chain().replaceMatch(replacement).revealFind().run()}
      onAll={() => editor.commands.replaceAllMatches(replacement)}
      onClose={() => {
        setReplacement("");
        editor.chain().closeFind().focus().run();
      }}
    />
  );
};

export default FindPanel;
