/**
 * 작업 전에 고르는 「내 AI에 맡기기」(2026-12-19 사용자: 「작업 전에 고르게 바꿔」).
 *
 * 무엇을 만들지 정해지는 순간에 고른다. 입력란 칩 줄과, Alter가 무엇을 만들지 묻는 보기 카드에 같은 칩이 있고 둘은
 * 한 값(AlterPanel의 맡길 종류)을 같이 쓴다. 켠 채로 보내는 말(직접 적은 말이든 보기를 누른 답이든)은 서버가 어느 길로도
 * 보내기 전에 갈라 요청함 요청만 만든다(services/alterInboxDirect.js). Alter는 초안을 쓰지 않는다.
 * 학원이 요청함을 켰고 학생이 아닐 때만 보인다. 내 요청함이 꺼져 있으면 켜는 곳을 알린다.
 */
import { useEffect, useState } from "react";
import style from "../Alter.module.scss";
import useInboxAPI from "hooks/useInboxAPI";
import type { THandoffKind } from "./handoff";

export const HANDOFF_KIND_LABEL: Record<THandoffKind, string> = { document: "문서", activity: "보드 활동" };

type TAvail = { academyOn: boolean; enabled: boolean };
const CACHE_MS = 60_000;
let cached: { key: string; at: number; value: Promise<TAvail> } | null = null;

/** 시험용: 캐시를 비운다. */
export const resetHandoffAvailability = () => {
  cached = null;
};

const useAvailability = (seasonId: string | undefined, skip: boolean) => {
  const { RInbox } = useInboxAPI();
  const [avail, setAvail] = useState<TAvail | null>(null);
  useEffect(() => {
    if (skip) return;
    let alive = true;
    const key = seasonId || "";
    if (!cached || cached.key !== key || Date.now() - cached.at > CACHE_MS) {
      const value = RInbox(seasonId)
        .then((row) => ({ academyOn: row?.academyOn === true, enabled: row?.setting?.enabled === true }))
        .catch(() => ({ academyOn: false, enabled: false }));
      cached = { key, at: Date.now(), value };
    }
    cached.value.then((row) => alive && setAvail(row));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonId, skip]);
  return avail;
};

type Props = {
  value: THandoffKind | null;
  onChange: (kind: THandoffKind | null) => void;
  seasonId?: string;
  /** 지금 보드를 연 화면인가(보드 활동은 그 보드에만 맡긴다). */
  boardOpen: boolean;
  student?: boolean;
  disabled?: boolean;
  /** 보기 카드 안에 놓였는가(켜졌을 때 한 줄 안내를 붙인다). */
  inAsk?: boolean;
};

const HandoffChoice = ({ value, onChange, seasonId, boardOpen, student, disabled, inAsk }: Props) => {
  const avail = useAvailability(seasonId, !!student);
  const [menu, setMenu] = useState(false);
  if (student || !avail?.academyOn) return null;

  if (value) {
    return (
      <>
        <button
          type="button"
          className={`${style.skillChip} ${style.active}`}
          aria-pressed
          disabled={disabled}
          title="다음에 보내는 말은 Alter가 초안을 쓰지 않고 개인 AI에 맡길 요청이 돼요. 누르면 끕니다."
          onClick={() => onChange(null)}
        >
          내 AI에 맡기기 · {HANDOFF_KIND_LABEL[value]} ✕
        </button>
        {inAsk ? <div className={style.inlineNote}>고르거나 적어 보내면 Alter 대신 개인 AI에 맡길 요청을 만들어요.</div> : null}
      </>
    );
  }
  if (!menu) {
    return (
      <button
        type="button"
        className={style.skillChip}
        aria-pressed={false}
        disabled={disabled}
        title="Alter가 초안을 쓰지 않고, 연결한 개인 AI에 맡겨요."
        onClick={() => setMenu(true)}
      >
        내 AI에 맡기기
      </button>
    );
  }
  const pick = (kind: THandoffKind) => {
    setMenu(false);
    onChange(kind);
  };
  return (
    <>
      {avail.enabled ? (
        <>
          <button type="button" className={style.skillChip} disabled={disabled} onClick={() => pick("document")}>
            문서로 맡기기
          </button>
          {boardOpen ? (
            <button type="button" className={style.skillChip} disabled={disabled} onClick={() => pick("activity")}>
              보드 활동으로 맡기기
            </button>
          ) : null}
        </>
      ) : (
        <span className={style.inlineNote}>설정의 외부 AI 연결에서 요청함을 켜면 쓸 수 있어요.</span>
      )}
      <button type="button" className={style.skillChip} onClick={() => setMenu(false)}>
        닫기
      </button>
    </>
  );
};

export default HandoffChoice;
