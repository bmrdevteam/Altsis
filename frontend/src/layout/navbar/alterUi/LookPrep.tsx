import i18n from "i18n";
import type { TStyleId } from "components/samples/drawSample";
import PrepChoices from "./PrepChoices";
import PrepSection from "./PrepSection";
import type { TLookChoice, TLookPrep } from "./useLookPrep";
import style from "../Alter.module.scss";

type Props = { look: TLookPrep; styles: readonly TStyleId[]; /** 스타일 없이 글만 쓸 수 있는가 */ plain?: boolean };

const labelOf = (choice: TLookChoice) => {
  if (choice === "auto") return i18n.t("alter:look.auto");
  if (choice === "none") return i18n.t("alter:look.none");
  return i18n.t(`boards:sample.look.${choice}`);
};

/** 초안의 설정: 스타일 */
const LookPrep = ({ look: { choice, setChoice }, styles, plain }: Props) => (
  <PrepSection label={i18n.t("alter:look.title")}>
    <div className={style.refListScroll}>
      <PrepChoices
        name="look"
        items={(["auto", ...(plain ? (["none"] as const) : []), ...styles] as TLookChoice[]).map((id) => ({
          label: labelOf(id),
          on: choice === id,
          pick: () => setChoice(id),
        }))}
      />
    </div>
  </PrepSection>
);

export default LookPrep;
