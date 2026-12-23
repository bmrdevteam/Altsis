import i18n from "i18n";
import Button from "components/button/Button";

type Props = {
  isCreating?: boolean;
  onCreate: () => void | Promise<unknown>;
};

/**
 * 수업에 보드가 없을 때 생성 CTA
 */
const SyllabusBoardCreatePanel = ({ isCreating, onCreate }: Props) => {
  return (
    <div
      style={{
        textAlign: "center",
        padding: "40px 20px",
      }}
    >
      <p
        style={{
          color: "var(--text-color-2)",
          fontSize: "14px",
          marginBottom: "16px",
          lineHeight: 1.6,
        }}
      >
        {i18n.t("courses:boardPanel.none")}
        <br />
        {i18n.t("courses:boardPanel.hint")}
      </p>
      <Button type="ghost" onClick={onCreate} disabled={isCreating}>
        {isCreating ? i18n.t("courses:boardPanel.creating") : i18n.t("courses:boardPanel.create")}
      </Button>
    </div>
  );
};

export default SyllabusBoardCreatePanel;
