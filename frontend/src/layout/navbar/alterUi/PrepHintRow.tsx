import i18n from "i18n";
import PrepHint from "./PrepHint";
import style from "../Alter.module.scss";

const PrepHintRow = ({ text }: { text: string }) => (
  <div className={style.prepHintRow}>
    <PrepHint text={text} />
    <span className={style.prepHintRowLabel}>{i18n.t("alter:prep.usageGuide")}</span>
  </div>
);

export default PrepHintRow;
