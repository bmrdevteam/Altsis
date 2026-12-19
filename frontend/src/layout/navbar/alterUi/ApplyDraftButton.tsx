import { applyLabelForDraft, isApplyDisabled } from "./draftUi";
import { TAlterDraftResult } from "./types";
import dc from "./DraftCard.module.scss";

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
  return (
    <button
      type="button"
      className={dc.primary}
      disabled={isApplyDisabled(draft, applied)}
      onClick={onClick}
    >
      {label || applyLabelForDraft(draft, applied)}
    </button>
  );
};

export default ApplyDraftButton;
