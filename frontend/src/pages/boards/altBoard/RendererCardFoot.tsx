import { ReactNode } from "react";
import { TAltForm } from "types/altForm";
import AiUseNote from "./AiUseTag";
import boardStyle from "./altBoard.module.scss";
import style from "./importResponse.module.scss";

type Props = {
  form: Pick<TAltForm, "title" | "description" | "settings">;
  /** 설명과 같은 줄의 오른쪽에 둘 단추(작성 화면의 「불러오기」) */
  children?: ReactNode;
};

/**
 * 작성 화면 제목 카드의 아랫줄: 양식 설명과, 그 오른쪽의 단추.
 * 설명이 제목과 같으면 되풀이하지 않는다. 설명도 단추도 없으면 줄 자체가 없다.
 */
const RendererCardFoot = ({ form, children }: Props) => {
  const text = form.description?.trim();
  const description = text && text !== form.title?.trim() ? text : null;
  return (
    <>
      <div className={style.cardFoot}>
        {description && <p className={boardStyle.rendererDesc}>{description}</p>}
        {children}
      </div>
      <AiUseNote use={form.settings?.aiUse} />
    </>
  );
};

export default RendererCardFoot;
