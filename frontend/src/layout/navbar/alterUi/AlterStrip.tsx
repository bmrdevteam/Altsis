import i18n from "i18n";
import type { ReactNode } from "react";
import AiUsageBar from "components/ai/AiUsageBar";
import type { TAlterSkillId } from "contexts/alterContext";
import { formatAlt } from "pages/admin/schools/tab/dashboardFormat";
import type { TMyAiUsage } from "types/dashboard";
import { getUsageMeter, remainingPercent } from "utils/aiUsageMeter";
import { skillLook } from "./cardTone";
import { skillChipHint, skillName } from "./draftLabels";
import ModeChip from "./ModeChip";
import StripMenu from "./StripMenu";
import { ToneIcon, toneClass } from "./ToneCard";
import tone from "./ToneCard.module.scss";
import menu from "./AiTask.module.scss";
import style from "./AlterStrip.module.scss";

type TCustomSkill = { _id: string; name: string };

export type TSkillPick = {
  /** 이 화면에서 고를 수 있는 스킬(챗봇·에이전트는 뺀 것) */
  skills: TAlterSkillId[];
  /** 지금 켠 스킬. 대화 중이면 없다. */
  active: TAlterSkillId | null;
  onPick: (skill: TAlterSkillId) => void;
  custom: TCustomSkill[];
  activeCustom: string;
  onPickCustom: (id: string) => void;
  onOpen?: () => void;
  disabled?: boolean;
};

type Props = TSkillPick & {
  modes: TAlterSkillId[];
  mode: TAlterSkillId;
  onMode: (mode: TAlterSkillId) => void;
  usage: TMyAiUsage | null;
  /** 그 밖의 칩(전체 데이터, AI 작업 요청) */
  children?: ReactNode;
};

const chip = (on: boolean, look?: string) => `${tone.chip} ${style.chip} ${tone.toned} ${look || toneClass("agent")} ${on ? style.on : ""}`;

const SkillMenu = ({ skills, active, onPick, custom, activeCustom, onPickCustom, onOpen, disabled }: TSkillPick) => {
  if (!skills.length && !custom.length) return null;
  const mine = custom.find((row) => row._id === activeCustom);
  const on = !!mine || !!active;
  const look = mine ? toneClass("custom") : toneClass(skillLook(active).tone);
  return (
    <StripMenu label={mine?.name || (active ? skillName(active) : i18n.t("alter:strip.skills"))} className={chip(on, look)} pressed={on} ariaLabel={i18n.t("alter:strip.skills")} disabled={disabled} onOpen={onOpen}>
      {(close) => (
        <>
          {skills.map((skill) => (
            <button key={skill} type="button" role="menuitemradio" aria-checked={skill === active} className={`${menu.menuItem} ${style.item}`} title={skillChipHint(skill)} onClick={() => { close(); onPick(skill); }}>
              <ToneIcon {...skillLook(skill)} small />
              <span>{skillName(skill)}</span>
            </button>
          ))}
          {custom.map((row) => (
            <button key={row._id} type="button" role="menuitemradio" aria-checked={row._id === activeCustom} className={`${menu.menuItem} ${style.item}`} onClick={() => { close(); onPickCustom(row._id === activeCustom ? "" : row._id); }}>
              <ToneIcon tone="custom" icon="bolt" small />
              <span>{row.name}</span>
            </button>
          ))}
        </>
      )}
    </StripMenu>
  );
};

const UsageChip = ({ usage }: { usage: TMyAiUsage | null }) => {
  if (!usage) return null;
  const meter = getUsageMeter(usage);
  const remain = remainingPercent(meter);
  return (
    <span className={style.usage}>
      <StripMenu
        end
        popup="dialog"
        label={<span className={meter.exceeded || meter.warn ? tone.need : undefined}>{remain != null ? i18n.t("common:ui.ai.remain", { n: remain }) : `${formatAlt(meter.used)} Alt`}</span>}
        className={`${style.quiet} ${tone.toned} ${toneClass("agent")}`}
        ariaLabel={i18n.t("common:ui.ai.aria")}
      >
        {() => (
          <div className={style.usageBox}>
            <AiUsageBar usage={usage} />
          </div>
        )}
      </StripMenu>
    </span>
  );
};

/**
 * 입력창 바로 위의 띠 한 줄: 대화 모드 · 스킬 · 그 밖의 칩 · 남은 양. 무엇으로 보낼지는 쓰는 자리 곁에서 고른다
 * (2026-12-28 선생님). 스킬을 다 펼치지 않고 목록 하나로 묶어 휴대폰에서도 한 줄이다.
 */
const AlterStrip = ({ modes, mode, onMode, usage, children, ...skills }: Props) => {
  const talking = !skills.active && !skills.activeCustom;
  return (
    <div className={style.strip}>
      <ModeChip modes={modes} mode={mode} pressed={talking} label={skillName} chipClass={(_, on) => chip(on)} onPick={onMode} disabled={skills.disabled} />
      <SkillMenu {...skills} />
      {children}
      <UsageChip usage={usage} />
    </div>
  );
};

/** 빈 대화에 보이는 스킬 목록: 띠의 목록과 같은 것을 펼쳐 둔다. */
export const SkillStarters = ({ skills, onPick, disabled }: Pick<TSkillPick, "skills" | "onPick" | "disabled">) =>
  skills.length ? (
    <div className={style.starters}>
      {skills.map((skill) => (
        <button key={skill} type="button" className={`${style.starter} ${tone.toned} ${toneClass(skillLook(skill).tone)}`} disabled={disabled} onClick={() => onPick(skill)}>
          <ToneIcon {...skillLook(skill)} small />
          {skillName(skill)}
        </button>
      ))}
    </div>
  ) : null;

export default AlterStrip;
