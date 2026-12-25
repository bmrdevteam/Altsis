/**
 * @file 꾸러미 맞추기(#2808): 꾸러미에 박힌 학기·학년·교과 이름마다 「이 학교의 이름」을 고른다.
 * 미리 보기(PackPreview)가 서버에서 맞출 이름을 받았을 때만 그린다. 비워 두면 그 이름은 그대로 적용된다.
 */
import { useTranslation } from "react-i18next";
import { TPackMatch, TPackMatchGroup } from "types/template";
import style from "./template.module.scss";

type Props = {
  /** 서버가 알려 준 종류마다의 이름과 고를 수 있는 이름 */
  groups: TPackMatchGroup[];
  /** 지금까지 고른 짝. 고르지 않은 이름은 서버의 기본값(같은 이름이 있으면 그 이름)을 보인다 */
  match: TPackMatch | undefined;
  onChange: (next: TPackMatch) => void;
};

const PackMatch = ({ groups, match, onChange }: Props) => {
  const { t } = useTranslation("common");
  return (
    <section
      className={style.packMatch}
      aria-label={t("template.pack.match.title")}
    >
      {groups.map((group) => {
        const kindLabel = t(`template.pack.match.kind.${group.kind}`);
        return (
          <div
            key={group.kind}
            className={style.packMatchGroup}
            role="group"
            aria-label={kindLabel}
          >
            <div className={style.fieldLabel}>{kindLabel}</div>
            {group.names.map(({ from, to }) => (
              <label key={from} className={style.packMatchRow}>
                <span className={style.rowLabel}>{from}</span>
                <span className={style.rowMeta} aria-hidden="true">
                  →
                </span>
                <select
                  className={style.search}
                  value={match?.[group.kind]?.[from] ?? to}
                  onChange={(e) =>
                    onChange({
                      ...match,
                      [group.kind]: {
                        ...match?.[group.kind],
                        [from]: e.target.value,
                      },
                    })
                  }
                >
                  <option value="">{t("template.pack.match.keep")}</option>
                  {group.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        );
      })}
    </section>
  );
};

export default PackMatch;
