import i18n from "i18n";
import PrepChoices from "./PrepChoices";
import PrepSection from "./PrepSection";
import { DECK_MOOD_MAX, TDeckPrep } from "./useDeckPrep";
import style from "../Alter.module.scss";

/** 발표 초안의 설정: 디자인, 느낌, 그림 찾기 */
const DeckPrep = ({ deck }: { deck: TDeckPrep }) => (
  <>
    <PrepSection label={i18n.t("alter:deck.design")} hint={i18n.t("alter:deck.designHint")}>
      <PrepChoices
        name="deckMode"
        items={[
          { label: i18n.t("alter:deck.layout"), on: deck.mode === "layout", pick: () => deck.setMode("layout") },
          { label: i18n.t("alter:deck.free"), on: deck.mode === "free", pick: () => deck.setMode("free") },
        ]}
      />
    </PrepSection>
    <PrepSection label={i18n.t("alter:deck.mood")}>
      <input
        className={style.deckMood}
        value={deck.mood}
        maxLength={DECK_MOOD_MAX}
        aria-label={i18n.t("alter:deck.mood")}
        placeholder={i18n.t("alter:deck.moodExample")}
        onChange={(event) => deck.setMood(event.target.value)}
      />
    </PrepSection>
    {deck.canFind && (
      <PrepSection label={i18n.t("alter:deck.pictures")}>
        <PrepChoices
          name="deckPictures"
          items={[
            { label: i18n.t("alter:deck.picturesOn"), on: deck.pictures, pick: () => deck.setPictures(true) },
            { label: i18n.t("alter:deck.picturesOff"), on: !deck.pictures, pick: () => deck.setPictures(false) },
          ]}
        />
      </PrepSection>
    )}
  </>
);

export default DeckPrep;
