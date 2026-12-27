import i18n from "i18n";
import type { TStyleId } from "components/samples/drawSample";
import PrepChoices from "./PrepChoices";
import PrepSection from "./PrepSection";
import type { TLookChoice, TLookPrep } from "./useLookPrep";
import style from "../Alter.module.scss";

type Props = { look: TLookPrep; styles: readonly TStyleId[]; /** 입히지 않는 것도 고를 수 있으면 그 이름 */ without?: "none" | "plain" };

const labelOf = (choice: TLookChoice) => {
  if (choice === "auto") return i18n.t("alter:look.auto");
  if (choice === "none" || choice === "plain") return i18n.t(`alter:look.${choice}`);
  return i18n.t(`boards:sample.look.${choice}`);
};

/** 초안의 설정: 스타일 */
const LookPrep = ({ look: { choice, setChoice }, styles, without }: Props) => (
  <PrepSection label={i18n.t("alter:look.title")}>
    <div className={style.refListScroll}>
      <PrepChoices
        name="look"
        items={(["auto", ...(without ? [without] : []), ...styles] as TLookChoice[]).map((id) => ({
          label: labelOf(id),
          on: choice === id,
          pick: () => setChoice(id),
        }))}
      />
    </div>
  </PrepSection>
);

export default LookPrep;
