/**
 * @file 꾸러미 계획·결과의 한 줄(#2791): 이름과, 줄 끝의 상태(「넣기」 「건너뜀 · 이미 있음」 「실패」).
 * 미리 보기(PackPreview)와 적용 결과(PackResult)가 함께 쓴다.
 */
import { useTranslation } from "react-i18next";
import { TPackPlanItem } from "types/template";
import { isSeasonAssign, packItemNote, packItemState } from "./packTemplates";
import style from "./template.module.scss";

const STATE_CLASS: Record<string, string> = {
  add: style.packNoteAdd,
  done: style.packNoteAdd,
  failed: style.packNoteFailed,
};

const PackItemRow = ({ item }: { item: TPackPlanItem }) => {
  const { t } = useTranslation("common");
  return (
    <li className={style.row}>
      <span className={style.rowLabel}>
        {isSeasonAssign(item)
          ? t("template.pack.assign", { name: item.name })
          : item.name}
      </span>
      <span
        className={`${style.rowMeta} ${STATE_CLASS[packItemState(item)] ?? ""}`}
      >
        {packItemNote(item)}
      </span>
    </li>
  );
};

export default PackItemRow;
