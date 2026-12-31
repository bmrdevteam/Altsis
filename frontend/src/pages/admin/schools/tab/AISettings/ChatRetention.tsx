/** 학교 AI 설정의 「대화 보관」: Alter 대화와 활동 챗봇 대화를 얼마나 둘지. 「계속」이면 지우지 않는다. */
import { useTranslation } from "react-i18next";
import Panel, { PanelRow, Segmented } from "components/panel/Panel";
import { PlanHint } from "pages/owner/academies/tab/Plans/Index";
import { TAiChatKind, TAiRetentionInfo, TSchoolAiConfig } from "types/schools";

const KINDS: TAiChatKind[] = ["alter", "formChat"];
const MONTHS = ["6", "12", "36", "0"] as const;
type Months = (typeof MONTHS)[number];

type Props = {
  retention: TSchoolAiConfig["retention"];
  info?: TAiRetentionInfo;
  onSave: (kind: TAiChatKind, months: number) => void;
};

const ChatRetention = ({ retention, info, onSave }: Props) => {
  const { t } = useTranslation("admin");
  const options = MONTHS.map((value) => ({ value, label: t(`ai.keep.m${value}`) }));
  const pick = (kind: TAiChatKind, value: Months) => {
    const kept = retention?.[kind]?.months;
    const shorter = value !== "0" && (!kept || Number(value) < kept);
    if (shorter && !window.confirm(t("ai.keep.confirm", { name: t(`ai.keep.${kind}`), term: t(`ai.keep.m${value}`) }))) return;
    onSave(kind, Number(value));
  };
  return (
    <Panel title={t("ai.keep.title")} actions={<PlanHint align="left" label={t("ai.keep.title")} text={t("ai.keep.desc")} />}>
      {KINDS.map((kind) => {
        const months = retention?.[kind]?.months;
        const soon = info?.soon[kind] ?? 0;
        return (
          <PanelRow
            key={kind}
            wide
            label={t(`ai.keep.${kind}`)}
            hint={!months || !info ? undefined : !info.deletes ? t("ai.keep.notHere") : soon > 0 ? t(soon === 1 ? "ai.keep.soonOne" : "ai.keep.soonMany", { n: soon }) : undefined}
          >
            <Segmented label={t(`ai.keep.${kind}`)} value={(months ? String(months) : "0") as Months} options={options} onChange={(value) => pick(kind, value)} />
          </PanelRow>
        );
      })}
    </Panel>
  );
};

export default ChatRetention;
