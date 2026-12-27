import { ChangeEvent, DragEvent, useRef, useState } from "react";
import { EDIT_LIMIT_BYTES } from "components/drive/driveKinds";
import { EDITOR_MODES, TEditorMode } from "components/editorModes/editorModes";
import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import { acceptOf, modeOfFile, readDocStart, TDocStart } from "./docStart";

type Args = {
  onStart: (start: TDocStart) => void | Promise<void>;
  /** 열 수 있는 모드. 없으면 모두 */
  modes?: readonly TEditorMode[];
};

/** 파일을 골라(pick) 또는 받아(open) 그 내용으로 시작한다. input은 화면 어딘가에 그려 둔다. */
const useDocFile = ({ onStart, modes = EDITOR_MODES }: Args) => {
  const [opening, setOpening] = useState(false);
  const chooser = useRef<HTMLInputElement>(null);

  const open = async (file?: File) => {
    if (!file || opening) return;
    const mode = modeOfFile(file);
    if (!mode || !modes.includes(mode)) {
      window.alert(i18n.t("editor:mode.cannotOpen", { kinds: acceptOf(modes).split(",").join(" ") }));
      return;
    }
    if (file.size > EDIT_LIMIT_BYTES) {
      window.alert(i18n.t("boards:compose.fileTooLarge", { name: file.name }));
      return;
    }
    setOpening(true);
    try {
      await onStart(await readDocStart(file));
    } catch (error) {
      console.error(error);
      window.alert(messageFromResponse(error));
    } finally {
      setOpening(false);
    }
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    void open(file);
  };

  return {
    /** 읽는 중. 워드·한글은 서버를 거쳐 몇 초 걸린다. */
    opening,
    open,
    pick: () => chooser.current?.click(),
    input: <input ref={chooser} type="file" accept={acceptOf(modes)} hidden aria-hidden tabIndex={-1} data-testid="doc-file" onChange={onChange} />,
  };
};

const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes("Files");

/** 파일을 끌어다 놓는 자리. props를 감싸는 요소에 편다. */
export const useFileDrop = (enabled: boolean, onFile: (file: File) => void) => {
  /** 안쪽 요소를 드나들 때마다 오가므로 들어온 수를 센다 */
  const depth = useRef(0);
  const [over, setOver] = useState(false);
  const leave = () => {
    depth.current = 0;
    setOver(false);
  };
  const props = {
    onDragEnter: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth.current += 1;
      setOver(true);
    },
    onDragOver: (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    },
    onDragLeave: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth.current -= 1;
      if (depth.current <= 0) leave();
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      leave();
      const file = event.dataTransfer.files[0];
      if (file) onFile(file);
    },
  };
  return { over: enabled && over, props: enabled ? props : {} };
};

export default useDocFile;
