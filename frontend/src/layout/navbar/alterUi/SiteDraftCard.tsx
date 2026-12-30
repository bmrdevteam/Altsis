import i18n from "i18n";
import type { TSiteOp } from "components/samples/siteDraft";
import type { TSiteBlock } from "components/samples/types";
import ApplyDraftButton from "./ApplyDraftButton";
import { draftLook } from "./cardTone";
import DraftPreviewShell from "./DraftPreviewShell";
import { draftChecks } from "./draftChecks";
import type { TAlterSiteDraftResult } from "./types";
import style from "../Alter.module.scss";

type Props = {
  draft: TAlterSiteDraftResult;
  applied: boolean;
  /** 이 화면에 열린 홈페이지가 있는가 */
  canApply: boolean;
  onApply: () => void;
};

type TLine = { head: string; detail: string };

/** 글이 아닌 것: 구역의 종류와 찾은 그림 */
const NOT_TEXT = new Set(["kind", "find", "picture"]);
/** 구역의 글을 읽는 차례대로 */
const textsOf = (value: unknown): string[] => {
  if (typeof value === "string") return value ? [value] : [];
  if (Array.isArray(value)) return value.every((one) => typeof one === "string") ? [value.join(" · ")] : value.flatMap(textsOf);
  return value && typeof value === "object" ? Object.entries(value).flatMap(([key, one]) => (NOT_TEXT.has(key) ? [] : textsOf(one))) : [];
};
const blockText = (block: TSiteBlock) => textsOf(block).join("\n");
const blockName = ({ kind }: TSiteBlock) => i18n.t(`alter:site.block.${kind}`);

const opLine = (op: TSiteOp): TLine => {
  const head = [i18n.t(`alter:site.op.${op.op}`), "n" in op ? i18n.t("alter:site.section", { n: op.n }) : "", "block" in op ? blockName(op.block) : ""];
  const detail = "block" in op ? blockText(op.block) : op.op === "text" ? `${op.from} → ${op.to}` : "text" in op ? op.text : "";
  return { head: head.filter(Boolean).join(" "), detail };
};

/** 홈페이지 초안 카드: 확인할 것과 구역마다의 글. 모양은 넣은 뒤 홈페이지에서 본다. */
const SiteDraftCard = ({ draft, applied, canApply, onApply }: Props) => {
  const { title, look, site, ops = [], pictures = [] } = draft;
  const lines = site ? site.blocks.map((block) => ({ head: blockName(block), detail: blockText(block) })) : ops.map(opLine);
  return (
    <DraftPreviewShell
      title={title || i18n.t("alter:skill.site-draft")}
      look={draftLook(draft)}
      meta={[look && i18n.t(`boards:sample.look.${look}`), pictures.length > 0 && i18n.t("alter:deck.fromPixabay", { n: pictures.length })]}
      rows={lines.map(({ head, detail }, at) => ({ id: String(at), name: head, text: detail }))}
      checks={draftChecks(draft)}
      source={<pre>{lines.map(({ head, detail }) => [head, detail].filter(Boolean).join("\n")).join("\n\n")}</pre>}
      actions={<ApplyDraftButton draft={draft} applied={applied} visible={canApply} onClick={onApply} />}
    >
      <div className={style.draftPreviewList}>
        {lines.map(({ head, detail }, at) => (
          <div key={at} className={style.draftFieldBlock}>
            <p className={style.draftFieldLabel}>{head}</p>
            {detail && detail.split("\n").map((line, i) => (
              <p key={i} className={style.draftFieldValue}>
                {line}
              </p>
            ))}
          </div>
        ))}
      </div>
    </DraftPreviewShell>
  );
};

export default SiteDraftCard;
