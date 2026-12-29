import i18n from "i18n";
import Loading from "components/loading/Loading";

/** 백업·복구가 도는 동안 */
const Working = ({ text }: { text: string }) => (
  <>
    <Loading text={text} />
    <div style={{ textAlign: "center", marginTop: "12px" }}>{i18n.t("admin:backup.slow")}</div>
  </>
);

export default Working;
