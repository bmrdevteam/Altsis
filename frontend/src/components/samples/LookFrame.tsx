/** 고치는 칸 옆에 「스타일」 판을 놓는 틀. 입혀 보는 동안에는 칸 아래에 무엇을 보고 있는지 알린다. 휴대폰에서는 판이 아래로 간다 */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TDeckLookId } from "./deckLooks";
import style from "./lookFrame.module.scss";

type Props = { panel: ReactNode; trying: TDeckLookId | null; children: ReactNode };

const LookFrame = ({ panel, trying, children }: Props) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  return (
    <div className={style.frame}>
      <div className={style.pane}>
        {children}
        {trying && (
          <p className={style.trying} role="status">
            {t("site.look.trying", { name: nameOf(`sample.look.${trying}`) })}
          </p>
        )}
      </div>
      {panel}
    </div>
  );
};

export default LookFrame;
