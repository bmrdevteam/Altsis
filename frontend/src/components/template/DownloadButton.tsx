/**
 * @file 「내려받기」(#2804): 템플릿 하나를 파일(JSON)로 받는다. 볼 수 있는 템플릿이면 받을 수 있다.
 * 파일에는 종류·언어·버전·이름·설명·본문만 담긴다(만든 학원·사람은 서버가 담지 않는다).
 * 템플릿 고르기 창과 소유자의 「공개 템플릿」이 함께 쓴다.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { saveTemplateFile } from "./templateFiles";
import style from "./template.module.scss";

const DownloadButton = ({
  templateId,
  disabled = false,
  icon = false,
}: {
  templateId: string;
  disabled?: boolean;
  /** 글 대신 그림으로(줄이 많은 목록) */
  icon?: boolean;
}) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { file } = await TemplateAPI.RTemplateFile({
        params: { _id: templateId },
      });
      saveTemplateFile(file);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`${style.textBtn} ${icon ? style.iconBtn : ""}`}
      disabled={busy || disabled}
      aria-label={icon ? t("template.download") : undefined}
      title={icon ? t("template.download") : undefined}
      onClick={download}
    >
      {icon ? (
        <Svg type="download" width="20px" height="20px" />
      ) : (
        t("template.download")
      )}
    </button>
  );
};

export default DownloadButton;
