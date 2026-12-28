import i18n from "i18n";
import { applyLabelForDraft, isApplyDisabled } from "./draftUi";
import { TAlterDraftResult } from "./types";
import card from "./ToneCard.module.scss";

type Props = {
  draft: TAlterDraftResult;
  applied: boolean;
  onClick: () => void;
  visible?: boolean;
  label?: string;
};

/** 초안 종류가 정한 넣기 단추. 카드의 주된 일이므로 주된 단추 모양을 쓴다. */
const ApplyDraftButton = ({
  draft,
  applied,
  onClick,
  visible = true,
  label,
}: Props) => {
  if (!visible) return null;
  const full = label || applyLabelForDraft(draft, applied);
  // 카드 머리는 좁다. 이 화면에 넣는 일이면 「넣기」만 보이고, 어디에 넣는지는 읽어 주는 이름과 말풍선 도움말에 둔다.
  const short = !label && !applied ? i18n.t("alter:apply.put") : full;
  return (
    <button type="button" className={card.primary} disabled={isApplyDisabled(draft, applied)} aria-label={full} title={full} onClick={onClick}>
      {short}
    </button>
  );
};

export default ApplyDraftButton;
