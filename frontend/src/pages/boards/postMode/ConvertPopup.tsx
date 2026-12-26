import { useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import Button from "components/button/Button";
import { EDITOR_MODES, isSourceMode, TEditorMode } from "components/editorModes/editorModes";
import { docIcon, draftFor, sourceDraft, SOURCES } from "components/editorModes/sources";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import type { TPost } from "types/post";
import type { TDocStart } from "./docStart";
import style from "./postMode.module.scss";

type Props = {
  post: Pick<TPost, "_id" | "title" | "docSource">;
  /** 원본이 글인 문서의 본문 */
  content: string;
  onStart: (start: TDocStart) => void;
  onClose: () => void;
};

/** 저장된 문서를 두고, 그 내용으로 다른 모드의 새 문서를 연다 */
const ConvertPopup = ({ post, content, onStart, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { RPostSource } = useSourceFileAPI();
  const [busy, setBusy] = useState(false);
  const from: TEditorMode = isSourceMode(post.docSource?.mode) ? post.docSource!.mode : "document";

  const start = async (mode: TEditorMode) => {
    setBusy(true);
    try {
      const text = isSourceMode(from) ? await sourceDraft(from, await SOURCES[from].fromBytes(await RPostSource(post._id))) : content;
      onStart({ importedMode: mode, importedMarkdown: await draftFor(mode, text), importedTitle: post.title });
    } catch (error) {
      ALERT_ERROR(error);
      setBusy(false);
    }
  };

  return (
    <Popup title={t("mode.convert")} setState={onClose} closeBtn style={{ maxWidth: "360px", width: "100%" }}>
      <div className={style.choices}>
        {EDITOR_MODES.filter((mode) => mode !== from).map((mode) => (
          <Button key={mode} type="ghost" disabled={busy} onClick={() => start(mode)}>
            <span className={style.choice}>
              <Svg type={docIcon(mode) as any} width="18px" height="18px" />
              {t(`mode.${mode}`)}
            </span>
          </Button>
        ))}
      </div>
    </Popup>
  );
};

export default ConvertPopup;
