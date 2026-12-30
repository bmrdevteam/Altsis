import i18n from "i18n";
import { useState } from "react";
import { DECK_LOOK_IDS } from "components/samples/deckLooks";
import { moodsIn, moodsOf, type TMood } from "components/samples/moods";
import { lookMore } from "./LookPrep";
import PrepChoices from "./PrepChoices";
import type { TMore } from "./PrepRows";
import { DECK_MOOD_MAX, type TDeckPrep } from "./useDeckPrep";
import card from "./ToneCard.module.scss";

const nameOf = (mood: TMood) => i18n.t(`editor:site.look.moods.${mood}`);

/** 느낌: 고르거나 직접 쓴다. 쓴 말이 고르는 이름과 같으면 그 칩이 켜진다. */
const MoodPicker = ({ deck: { mood, setMood } }: { deck: TDeckPrep }) => {
  const names = moodsIn(DECK_LOOK_IDS).map(nameOf);
  const [writing, setWriting] = useState(!!mood && !names.includes(mood));
  const pick = (next: string) => {
    setWriting(false);
    setMood(next);
  };
  return (
    <>
      <PrepChoices
        name="deckMood"
        items={[
          { label: i18n.t("alter:look.auto"), on: !writing && !mood, pick: () => pick("") },
          ...names.map((label) => ({ label, on: !writing && mood === label, pick: () => pick(label) })),
          { label: i18n.t("alter:prep.writeOwn"), on: writing, pick: () => { setWriting(true); setMood(""); } },
        ]}
      />
      {writing ? (
        <input className={card.field} autoFocus value={mood} maxLength={DECK_MOOD_MAX} aria-label={i18n.t("alter:deck.mood")} placeholder={i18n.t("alter:deck.moodExample")} onChange={(event) => setMood(event.target.value)} />
      ) : null}
    </>
  );
};

/** 발표의 「더 보기」: 디자인, 느낌, 스타일. 느낌을 고르면 어울리는 스타일만 남는다. */
export const deckMore = (deck: TDeckPrep): TMore[] => {
  const mood = moodsIn(DECK_LOOK_IDS).find((one) => nameOf(one) === deck.mood);
  const styles = mood ? DECK_LOOK_IDS.filter((id) => moodsOf(id).includes(mood) || id === deck.look.choice) : DECK_LOOK_IDS;
  return [
    {
      label: i18n.t("alter:deck.design"),
      said: deck.mode === "free" ? i18n.t("alter:deck.freeShort") : "",
      body: (
        <PrepChoices
          name="deckMode"
          items={[
            { label: i18n.t("alter:deck.layout"), on: deck.mode === "layout", pick: () => deck.setMode("layout") },
            { label: i18n.t("alter:deck.free"), on: deck.mode === "free", pick: () => deck.setMode("free") },
          ]}
        />
      ),
    },
    { label: i18n.t("alter:deck.mood"), said: deck.mood, body: <MoodPicker deck={deck} /> },
    ...(deck.styled ? [lookMore({ look: deck.look, styles, without: "plain" })] : []),
  ];
};
