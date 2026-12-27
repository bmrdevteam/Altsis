import { useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import Button from "components/button/Button";
import { LossList } from "components/drive/file/fileDialogs";
import { EDITOR_MODES, TEditorMode } from "components/editorModes/editorModes";
import ModeMenu from "components/editorModes/ModeMenu";
import RibbonButton from "components/editorRibbon/RibbonButton";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import Svg from "assets/svg/Svg";
import { SOURCES } from "components/editorModes/sources";
import Popup from "components/popup/Popup";
import { openStart, TDocStart, TOpenedStart } from "./docStart";
import style from "./postMode.module.scss";
import useDocFile from "./useDocFile";

type Args = {
  mode: TEditorMode;
  /** 저장된 문서인가. 저장된 문서는 다른 형태로 바꾸지 않고 새 문서로 연다. */
  saved: boolean;
  /** 지금 내용을 글로. 비었으면 빈 글, 읽지 못하면 null */
  readText: () => Promise<string | null>;
  /** 다른 모드에 쓰던 것이 남아 있어 그대로 돌아갈 수 있는가 */
  canReturn: (mode: TEditorMode) => boolean;
  /** text가 없으면 쓰던 것으로 돌아가고, 있으면 그 글로 새로 시작한다 */
  onSwitch: (mode: TEditorMode, text?: string) => void | Promise<void>;
  /** 지금 문서의 내용을 연 파일의 것으로 바꾼다 */
  onReplace: (opened: TOpenedStart, title: string) => void | Promise<void>;
  /** 연 파일로 새 문서를 시작한다. 없으면 지금 문서에서만 연다. */
  onOpenNew?: (start: TDocStart) => void | Promise<void>;
  /** 문서에 붙일 파일을 고른다 */
  onAttach: () => void;
};

type TAsking = { kind: "switch"; mode: TEditorMode; text: string } | { kind: "file"; start: TDocStart; opened: TOpenedStart };

/**
 * 문서 쓰기 화면이 「파일」 탭에 더하는 도구: 불러오기, 붙이기, 다른 형태로. 쓴 것이 있으면 말없이 덮지 않고 고르게 한다.
 * @returns tools는 탭에, layer는 화면에 그린다. 묻는 창은 탭을 바꾸거나 접어도 남아야 해서 따로 둔다.
 */
const useDocFileTools = ({ mode, saved, readText, canReturn, onSwitch, onReplace, onOpenNew, onAttach }: Args) => {
  const { t } = useTranslation("editor");
  const [asking, setAsking] = useState<TAsking | null>(null);
  const [busy, setBusy] = useState(false);

  const working = async (work: () => void | Promise<void>) => {
    setAsking(null);
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const change = (next: TEditorMode) =>
    working(async () => {
      if (canReturn(next)) return onSwitch(next);
      const text = await readText();
      if (text === null) return undefined;
      if (!text.trim()) return onSwitch(next, "");
      return setAsking({ kind: "switch", mode: next, text });
    });

  const file = useDocFile({
    onStart: async (start) => {
      // 저장된 문서의 형태는 바꾸지 않는다
      if (saved && start.importedMode !== mode && onOpenNew) return onOpenNew(start);
      const opened = await openStart(start);
      if (!opened) return window.alert(t(SOURCES[start.importedMode as keyof typeof SOURCES].unreadable));
      if (!opened.lost.length && (await readText()) === "") return onReplace(opened, start.importedTitle ?? "");
      return setAsking({ kind: "file", start, opened });
    },
  });

  const tools = (
    <>
      <RibbonButton icon="upload" label={t(file.opening ? "mode.opening" : "mode.openFile")} off={busy || file.opening} onClick={file.pick} />
      <ModeMenu className={ribbon.named} label={t("mode.other")} disabled={busy || file.opening} modes={EDITOR_MODES.filter((item) => item !== mode)} onPick={(next) => void change(next)}>
        <Svg type="copy" width="18px" height="18px" />
        {t("mode.other")}
      </ModeMenu>
      <RibbonButton icon="paperclip" label={t("mode.attach")} onClick={onAttach} />
    </>
  );
  const layer = (
    <>
      {file.input}
      {asking?.kind === "switch" && (
        <Popup title={t(`mode.new.${asking.mode}`)} setState={() => setAsking(null)} closeBtn style={{ maxWidth: "360px", width: "100%" }}>
          <div className={style.choices}>
            <Button type="ghost" onClick={() => working(() => onSwitch(asking.mode, asking.text))}>
              {t("mode.withContent")}
            </Button>
            <Button type="ghost" onClick={() => working(() => onSwitch(asking.mode, ""))}>
              {t(`mode.blank.${asking.mode}`)}
            </Button>
          </div>
        </Popup>
      )}
      {asking?.kind === "file" && (
        <Popup title={asking.start.importedTitle} setState={() => setAsking(null)} closeBtn style={{ maxWidth: "400px", width: "100%" }}>
          <div className={style.choices}>
            <>
              {asking.opened.lost.length > 0 && (
                <>
                  <p className={style.lossNote}>{i18n.t("boards:drive.loss.desc")}</p>
                  <LossList parts={asking.opened.lost} />
                </>
              )}
            </>
            <Button type="ghost" onClick={() => working(() => onReplace(asking.opened, asking.start.importedTitle ?? ""))}>
              {t("mode.replace")}
            </Button>
            <>
              {onOpenNew && (
                <Button type="ghost" onClick={() => working(() => onOpenNew(asking.start))}>
                  {t(saved ? "mode.openNew" : "mode.saveAndOpenNew")}
                </Button>
              )}
            </>
          </div>
        </Popup>
      )}
    </>
  );
  return { tools, layer };
};

export default useDocFileTools;
