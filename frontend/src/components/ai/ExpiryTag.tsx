import { useTranslation } from "react-i18next";
import { formatDateWith } from "i18n/format";

/** 보관 기간이 지나 곧 지워질 AI 대화의 날짜. 서버가 30일 안에 지울 대화에만 at을 보낸다. */
const ExpiryTag = ({ at }: { at?: string }) => {
  const { t } = useTranslation("alter");
  if (!at) return null;
  return (
    <span style={{ color: "var(--status-error-text)", fontWeight: 600 }}>
      {t("history.expires", { date: formatDateWith(at, { month: "long", day: "numeric" }) })}
    </span>
  );
};

export default ExpiryTag;
