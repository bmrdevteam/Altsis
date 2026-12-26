import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import EditorModeTabs from "components/editorModes/EditorModeTabs";
import type { TEditorMode } from "components/editorModes/editorModes";
import { useWideScreen } from "../altBoard/recordSheet/useWideScreen";
import style from "./postMode.module.scss";

type Props = {
  mode: TEditorMode;
  /** 지금 내용을 글로. 비었으면 빈 글, 읽지 못하면 null */
  readText: () => Promise<string | null>;
  /** 다른 모드에 쓰던 것이 남아 있어 그대로 돌아갈 수 있는가 */
  canReturn: (mode: TEditorMode) => boolean;
  /** text가 없으면 쓰던 것으로 돌아가고, 있으면 그 글로 새로 시작한다 */
  onSwitch: (mode: TEditorMode, text?: string) => void | Promise<void>;
};

/** 문서 쓰기 화면의 모드 탭. 쓴 것이 있으면 그 내용을 옮길지 빈 것으로 시작할지 고르게 한다. */
const PostModeTabs = ({ mode, readText, canReturn, onSwitch }: Props) => {
  const { t } = useTranslation("editor");
  const wide = useWideScreen();
  const [asking, setAsking] = useState<{ mode: TEditorMode; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const change = async (next: TEditorMode) => {
    if (canReturn(next)) return onSwitch(next);
    setBusy(true);
    try {
      const text = await readText();
      if (text === null) return;
      if (text.trim()) setAsking({ mode: next, text });
      else await onSwitch(next, "");
    } finally {
      setBusy(false);
    }
  };
  const choose = async (text: string) => {
    if (!asking) return;
    setAsking(null);
    setBusy(true);
    try {
      await onSwitch(asking.mode, text);
    } finally {
      setBusy(false);
    }
  };

  // 시트는 넓은 화면에서만 고친다. 글만 쓸 수 있는 화면에는 탭을 두지 않는다.
  if (!wide) return null;
  return (
    <div className={style.modeRow}>
      <EditorModeTabs mode={mode} onChange={change} disabled={busy} />
      {asking && (
        <Popup title={t(`mode.new.${asking.mode}`)} setState={() => setAsking(null)} closeBtn style={{ maxWidth: "360px", width: "100%" }}>
          <div className={style.choices}>
            <Button type="ghost" onClick={() => choose(asking.text)}>
              {t("mode.withContent")}
            </Button>
            <Button type="ghost" onClick={() => choose("")}>
              {t(`mode.blank.${asking.mode}`)}
            </Button>
          </div>
        </Popup>
      )}
    </div>
  );
};

export default PostModeTabs;
