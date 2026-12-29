import { useTranslation } from "react-i18next";
import { EDITOR_MODES } from "components/editorModes/editorModes";
import ModeIcon from "components/editorModes/ModeIcon";
import style from "./postMode.module.scss";

/** 파일을 끌어 올렸을 때와 읽는 동안 문서 목록을 덮는 안내 */
const DocDropCover = ({ opening }: { opening: boolean }) => {
  const { t } = useTranslation("editor");
  return (
    <div className={style.cover} role="status">
      <strong>{t(opening ? "mode.opening" : "mode.dropHere")}</strong>
      {!opening && (
        <div className={style.coverKinds}>
          {EDITOR_MODES.map((mode) => (
            <span key={mode}>
              <ModeIcon mode={mode} />
              {/* 확장자를 모르는 사람도 알아보는 프로그램 이름 */}
              {t(`mode.files.${mode}`)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export default DocDropCover;
