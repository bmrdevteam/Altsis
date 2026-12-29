/**
 * @file 꾸러미를 적용한 결과(#2798): 한 줄 요약(들어간 것 · 건너뛴 것 · 실패 · 남은 것)과 갈래마다의 줄.
 * 학원을 추가하며 적용한 결과를 보여 줄 때 쓴다. 양식 관리 화면은 미리 보기 자리(PackPreview)에 같은 줄을 그린다.
 */
import { useTranslation } from "react-i18next";
import { PACK_PARTS, TPackPlan } from "types/template";
import PackItemRow from "./PackItemRow";
import { packGroupOf, packSummary } from "./packTemplates";
import style from "./template.module.scss";

const PackResult = ({ result }: { result: TPackPlan }) => {
  const { t } = useTranslation("common");
  const failed = result.complete === false;
  return (
    <div className={style.packPane}>
      <div
        className={`${style.packSummary} ${failed ? style.packSummaryFailed : ""}`}
        role={failed ? "alert" : "status"}
      >
        {packSummary(result)}
      </div>
      {PACK_PARTS.map((part) => {
        const items = result.items.filter((item) => packGroupOf(item) === part);
        if (items.length === 0) return null;
        const label = t(`template.pack.part.${part}`);
        return (
          <section key={part} className={style.packGroup} aria-label={label}>
            <div className={`${style.packGroupHead} ${style.packGroupStatic}`}>
              <span className={style.packGroupName}>{label}</span>
              <span className={style.rowMeta}>{items.length}</span>
            </div>
            <ul className={style.packItems}>
              {items.map((item) => (
                <PackItemRow key={`${item.part}-${item.name}`} item={item} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

export default PackResult;
