/** 라이브러리의 칩·배지와, 올리기·수정이 함께 쓰는 유형·공개 범위·적용 스킬 고르기. */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TAiLibraryItem, TAiLibraryKind, TAiLibraryVisibility, TAlterSkillId } from "types/schools";
import {
  ALL_SKILLS_TONE,
  LIBRARY_SKILL_LABELS,
  TLibraryChipTone,
  kindLabel,
  kindTone,
  orderedSkillTags,
  skillLabel,
  skillTone,
  visibilityLabel,
  visibilityTone,
} from "./libraryFilters";
import { hasNoText } from "./libraryFiles";
import style from "./alterLibrary.module.scss";

export const toneClass = (tone: TLibraryChipTone) => `${style.tone} ${style[`tone${tone}`]}`;

export const Badge = ({ tone, children }: { tone: TLibraryChipTone; children: string }) => (
  <span className={`${style.badge} ${toneClass(tone)}`}>{children}</span>
);

export const Chip = (props: { tone: TLibraryChipTone; label: string; icon?: string; active: boolean; radio?: boolean; onClick: () => void }) => (
  <button
    type="button"
    className={`${style.chip} ${toneClass(props.tone)}`}
    {...(props.radio ? { role: "radio", "aria-checked": props.active } : { "aria-pressed": props.active })}
    onClick={props.onClick}
  >
    {props.icon ? <Svg type={props.icon} width="13px" height="13px" /> : null}
    {props.label}
  </button>
);

export const SkillBadges = ({ item }: { item: TAiLibraryItem }) => (
  <>
    {item.skillTags?.length ? (
      orderedSkillTags(item.skillTags).map((id) => (
        <Badge key={id} tone={skillTone(id)}>
          {skillLabel(id)}
        </Badge>
      ))
    ) : (
      <Badge tone={ALL_SKILLS_TONE}>{i18n.t("pages:alterLibrary.allSkills")}</Badge>
    )}
  </>
);

export const KindBadges = ({ item }: { item: TAiLibraryItem }) => (
  <>
    <Badge tone={kindTone(item.kind)}>{kindLabel(item.kind)}</Badge>
    <Badge tone={visibilityTone(item)}>{visibilityLabel(item)}</Badge>
    {hasNoText(item) ? <Badge tone="Pending">{i18n.t("pages:alterLibrary.noText")}</Badge> : null}
  </>
);

export type TLibraryFields = { kind: TAiLibraryKind; visibility: TAiLibraryVisibility; skillTags: TAlterSkillId[] };

/** 지침과 학교 공식은 학교 관리자만 고른다. */
export const LibraryFields = ({ value, isStaff, onChange }: { value: TLibraryFields; isStaff: boolean; onChange: (patch: Partial<TLibraryFields>) => void }) => {
  const toggleSkill = (id: TAlterSkillId) =>
    onChange({ skillTags: value.skillTags.includes(id) ? value.skillTags.filter((tag) => tag !== id) : [...value.skillTags, id] });
  const scope = (visibility: TAiLibraryVisibility, label: string, icon: string, tone: TLibraryChipTone) => (
    <Chip radio icon={icon} tone={tone} label={label} active={value.visibility === visibility} onClick={() => onChange({ visibility })} />
  );
  const kind = (next: TAiLibraryKind, icon: string) => (
    <Chip radio icon={icon} tone={kindTone(next)} label={kindLabel(next)} active={value.kind === next} onClick={() => value.kind !== next && onChange({ kind: next })} />
  );
  return (
    <>
      {isStaff ? (
        <div className={style.field}>
          <span className={style.label}>{i18n.t("pages:alterLibrary.type")}</span>
          <div className={style.chips} role="radiogroup" aria-label={i18n.t("pages:alterLibrary.type")}>
            {kind("instruction", "edit")}
            {kind("learning", "file")}
          </div>
        </div>
      ) : null}
      <div className={style.field}>
        <span className={style.label}>{i18n.t("pages:alterLibrary.scope")}</span>
        <div className={style.chips} role="radiogroup" aria-label={i18n.t("pages:alterLibrary.scope")}>
          {isStaff ? scope("school", i18n.t("pages:alterLibrary.vis.official"), "school", "Submitted") : null}
          {scope("shared", i18n.t("pages:alterLibrary.vis.shared"), "link", "Scheduled")}
          {scope("personal", i18n.t("pages:alterLibrary.vis.personal"), "settings", "Direct")}
        </div>
      </div>
      <div className={style.field}>
        <span className={style.label}>{i18n.t("pages:alterLibrary.skills")}</span>
        <div className={style.chips} role="group" aria-label={i18n.t("pages:alterLibrary.skills")}>
          <Chip tone={ALL_SKILLS_TONE} label={i18n.t("pages:alterLibrary.allSkills")} active={!value.skillTags.length} onClick={() => onChange({ skillTags: [] })} />
          {LIBRARY_SKILL_LABELS.map((skill) => (
            <Chip key={skill.id} tone={skill.tone} label={i18n.t(skill.labelKey)} active={value.skillTags.includes(skill.id)} onClick={() => toggleSkill(skill.id)} />
          ))}
        </div>
      </div>
    </>
  );
};
