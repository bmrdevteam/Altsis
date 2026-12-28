import i18n from "i18n";
import type { ReactNode } from "react";
import AiUsageBar from "components/ai/AiUsageBar";
import type { TAlterSkillId } from "contexts/alterContext";
import { formatAlt } from "pages/admin/schools/tab/dashboardFormat";
import type { TMyAiUsage } from "types/dashboard";
import { getUsageMeter, remainingPercent } from "utils/aiUsageMeter";
import AnswerIcon from "./answerIcons";
import { skillLook, type TCardLook } from "./cardTone";
import { skillChipHint, skillName } from "./draftLabels";
import ModeIcon from "./ModeIcon";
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

type TRow = { key: string; name: string; hint?: string; icon: ReactNode; on: boolean; pick: () => void };

/** 스킬의 그림: 카드와 같은 그림과 색을 배경 없이 작게 */
const SkillGlyph = ({ tone: name, icon }: TCardLook) => (
  <span className={`${style.glyph} ${tone.toned} ${toneClass(name)}`}>
    <AnswerIcon name={icon} size={18} />
  </span>
);

/** 누구에게 맡길지 고르는 단추 하나: 챗봇 · 에이전트 · 스킬. 지금 고른 것의 그림과 이름만 보인다. */
const WhoMenu = ({ modes, mode, onMode, skills, active, onPick, custom, activeCustom, onPickCustom, onOpen, disabled }: Omit<Props, "usage" | "children">) => {
  const talking = !active && !activeCustom;
  const talk: TRow[] = modes.map((one) => ({
    key: one,
    name: skillName(one),
    icon: <ModeIcon mode={one} />,
    on: talking && one === mode,
    pick: () => {
      if (activeCustom) onPickCustom("");
      onMode(one);
    },
  }));
  const work: TRow[] = [
    ...skills.map((one) => ({ key: one, name: skillName(one), hint: skillChipHint(one), icon: <SkillGlyph {...skillLook(one)} />, on: one === active, pick: () => onPick(one) })),
    ...custom.map((row) => ({ key: row._id, name: row.name, icon: <SkillGlyph tone="custom" icon="bolt" />, on: row._id === activeCustom, pick: () => onPickCustom(row._id === activeCustom ? "" : row._id) })),
  ];
  const rows = [...talk, ...work];
  const now = rows.find((row) => row.on) || rows[0];
  if (!now) return null;
  const label = (
    <>
      {now.icon}
      <span className={style.name}>{now.name}</span>
    </>
  );
  if (rows.length === 1) return <span className={style.who}>{label}</span>;
  return (
    <StripMenu label={label} className={style.who} ariaLabel={i18n.t("alter:strip.who")} disabled={disabled} onOpen={onOpen}>
      {(close) =>
        rows.map((row, at) => (
          <button
            key={row.key}
            type="button"
            role="menuitemradio"
            aria-checked={row.on}
            title={row.hint}
            className={`${menu.menuItem} ${style.item} ${at && at === talk.length ? style.first : ""}`}
            onClick={() => {
              close();
              row.pick();
            }}
          >
            {row.icon}
            <span>{row.name}</span>
          </button>
        ))
      }
    </StripMenu>
  );
};

/** 남은 양: 고리와 숫자만. 누르면 쓴 양과 하루 한도가 나온다. */
const UsageChip = ({ usage }: { usage: TMyAiUsage | null }) => {
  if (!usage) return null;
  const meter = getUsageMeter(usage);
  const remain = remainingPercent(meter);
  if (remain == null) return <span className={style.usage}>{formatAlt(meter.used)} Alt</span>;
  const shown = `${remain}%`;
  return (
    <span className={style.usage}>
      <StripMenu
        end
        popup="dialog"
        className={`${style.quiet} ${tone.toned} ${toneClass("agent")} ${meter.exceeded || meter.warn ? tone.need : ""}`}
        buttonLabel={i18n.t("common:ui.ai.remain", { n: remain })}
        ariaLabel={i18n.t("common:ui.ai.aria")}
        label={
          <>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden focusable="false" className={style.ring}>
              <circle cx="8" cy="8" r="6.5" pathLength="100" />
              <circle cx="8" cy="8" r="6.5" pathLength="100" strokeDasharray={`${remain} 100`} />
            </svg>
            {shown}
          </>
        }
      >
        {() => (
          <div className={style.usageBox}>
            <AiUsageBar usage={usage} brief />
          </div>
        )}
      </StripMenu>
    </span>
  );
};

/**
 * 입력 상자 안 아랫줄의 단추들(ChatInputBar의 toolSlot): 누구에게 맡길지 · 그 밖의 칩 · 남은 양.
 * 줄을 따로 두지 않고 클로드처럼 상자 하나에 모은다(2026-12-28 선생님이 고른 「한 상자」).
 */
const AlterStrip = ({ usage, children, ...who }: Props) => (
  <div className={style.strip}>
    <WhoMenu {...who} />
    {children}
    <UsageChip usage={usage} />
  </div>
);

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
