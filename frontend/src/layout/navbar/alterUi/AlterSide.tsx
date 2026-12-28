import i18n from "i18n";
import { useEffect, useState, type ReactNode } from "react";
import AnswerIcon, { type TAnswerIcon } from "./answerIcons";
import { draftLook, skillLook } from "./cardTone";
import type { ChatMessage } from "./chatMessage";
import { draftParts } from "./draftParts";
import { skillName } from "./draftLabels";
import { normalizeClientGuideLinks } from "./normalizeGuideLinks";
import { stepLineText } from "./stepView";
import { compactSteps } from "./ThinkingLine";
import type { TThinkingStep } from "./thinkingSteps";
import tone from "./ToneCard.module.scss";
import style from "./AlterSide.module.scss";

/** 옆 칸을 둘 수 있는 폭. 이보다 좁으면 결과는 화면 전체에 열린다. */
const WIDE = "(min-width: 1100px)";
const query = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(WIDE) : null);

const useWide = () => {
  const [wide, setWide] = useState(() => !!query()?.matches);
  useEffect(() => {
    const media = query();
    if (!media?.addEventListener) return undefined;
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return wide;
};

/** 대화에서 만든 결과들의 이름과 그림(같은 이름은 마지막 것만) */
export const resultsOf = (messages: ChatMessage[]) => {
  const found = new Map<string, TAnswerIcon>();
  for (const msg of messages.flatMap(draftParts)) {
    if (msg.review) found.set(i18n.t("alter:result.reviewReport"), skillLook("document-review").icon);
    if (!msg.draft) continue;
    const named = (msg.draft as { title?: string }).title;
    found.set(named || (msg.skill ? skillName(msg.skill as Parameters<typeof skillName>[0]) : i18n.t("alter:draft.resultFile")), draftLook(msg.draft).icon);
  }
  return Array.from(found, ([name, icon]) => ({ name, icon }));
};

const Group = ({ title, children }: { title: string; children: ReactNode[] }) =>
  children.length ? (
    <section>
      <h3>{title}</h3>
      <ul>{children}</ul>
    </section>
  ) : null;

type Props = {
  messages: ChatMessage[];
  /** 지금 일하는 중이면 그 단계들. 아니면 빈 목록이고 마지막 답의 한 일을 보인다. */
  live: TThinkingStep[];
  /** 결과의 내용이 열려 있는가(sideView.ts). 열려 있으면 칸이 넓어지고 내용만 보인다. */
  busy: boolean;
  hostRef: (el: HTMLElement | null) => void;
};

/** 전체 화면 Alter의 오른쪽 칸: 진행 상황 · 결과 · 참고한 자료. 결과 카드를 누르면 그 내용이 이 자리에 열린다. */
const AlterSide = ({ messages, live, busy, hostRef }: Props) => {
  const wide = useWide();
  if (!wide) return null;
  const last = [...messages].reverse().find((msg) => msg.role === "assistant");
  const views = live.length ? live : last?.stepViews || [];
  const steps = compactSteps(live.length ? live.map((one) => one.text) : last?.thinking || []);
  const viewOf = new Map(views.map((one) => [String(one.text || "").trim(), one.view]));
  const lines = steps.map((text) => stepLineText(text, viewOf.get(text))).filter(Boolean);
  const results = resultsOf(messages);
  const sources = normalizeClientGuideLinks(messages.flatMap((msg) => (msg.links || []).filter((link) => link.kind === "web")).slice(-5));
  const empty = !lines.length && !results.length && !sources.length;
  return (
    <aside className={`${style.side} ${tone.toned} ${busy ? style.open : ""}`} hidden={empty && !busy}>
      <div ref={hostRef} className={style.host} />
      {busy ? null : (
        <div className={style.list}>
          <Group title={i18n.t("alter:side.progress")}>
            {lines.map((line, at) => (
              <li key={`${at}-${line}`}>
                <AnswerIcon name={live.length && at === lines.length - 1 ? "replay" : "check"} size={16} />
                <span>{line}</span>
              </li>
            ))}
          </Group>
          <Group title={i18n.t("alter:side.results")}>
            {results.map(({ name, icon }) => (
              <li key={name}>
                <AnswerIcon name={icon} size={16} />
                <span>{name}</span>
              </li>
            ))}
          </Group>
          <Group title={i18n.t("alter:side.sources")}>
            {sources.map((link) => (
              <li key={link.path}>
                <AnswerIcon name="link" size={16} />
                <a href={link.path} target="_blank" rel="noopener noreferrer">
                  {link.title}
                </a>
              </li>
            ))}
          </Group>
        </div>
      )}
    </aside>
  );
};

export default AlterSide;
