import i18n from "i18n";
import type { TStyleId } from "components/samples/drawSample";
import LookCover from "components/samples/LookCover";
import PrepChoices from "./PrepChoices";
import type { TMore } from "./PrepRows";
import type { TLookChoice, TLookPrep } from "./useLookPrep";
import card from "./ToneCard.module.scss";

type Props = {
  look: TLookPrep;
  styles: readonly TStyleId[];
  /** 입히지 않는 것도 고를 수 있으면 그 이름 */
  without?: "none" | "plain";
};

export const lookName = (choice: TLookChoice) => {
  if (choice === "auto") return i18n.t("alter:look.auto");
  if (choice === "none" || choice === "plain") return i18n.t(`alter:look.${choice}`);
  return i18n.t(`boards:sample.look.${choice}`);
};

/** 스타일 고르기: 알아서와 스타일 없이는 칩, 스타일은 작은 표지. 속은 하나의 라디오 묶음이다. */
const LookPicker = ({ look: { choice, setChoice }, styles, without }: Props) => (
  <>
    <PrepChoices name="look" items={(["auto", ...(without ? [without] : [])] as TLookChoice[]).map((id) => ({ key: id, label: lookName(id), on: choice === id, pick: () => setChoice(id) }))} />
    <div className={card.covers}>
      {styles.map((id) => (
        <label key={id} className={card.cover}>
          <input type="radio" name="look" checked={choice === id} onChange={() => setChoice(id)} />
          <LookCover id={id} />
          <span>{lookName(id)}</span>
        </label>
      ))}
    </div>
  </>
);

/** 「더 보기」의 스타일 */
export const lookMore = (props: Props): TMore => ({
  label: i18n.t("alter:look.title"),
  said: props.look.choice === "auto" ? "" : lookName(props.look.choice),
  body: <LookPicker {...props} />,
});

export default LookPicker;
