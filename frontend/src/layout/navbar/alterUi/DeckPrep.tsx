import i18n from "i18n";
import { LOOK_IDS } from "components/samples/looks";
import LookPrep from "./LookPrep";
import PrepChoices from "./PrepChoices";
import PrepSection from "./PrepSection";
import { DECK_MOOD_MAX, TDeckPrep } from "./useDeckPrep";
import style from "../Alter.module.scss";

/** 발표 초안의 설정: 디자인, 스타일, 느낌, 그림 찾기 */
const DeckPrep = ({ deck }: { deck: TDeckPrep }) => (
  <>
    <PrepSection label={i18n.t("alter:deck.design")} hint={i18n.t("alter:deck.designHint")} value={i18n.t(deck.mode === "free" ? "alter:deck.free" : "alter:deck.layout")}>
      <PrepChoices
        name="deckMode"
        items={[
          { label: i18n.t("alter:deck.layout"), on: deck.mode === "layout", pick: () => deck.setMode("layout") },
          { label: i18n.t("alter:deck.free"), on: deck.mode === "free", pick: () => deck.setMode("free") },
        ]}
      />
    </PrepSection>
    {deck.styled && <LookPrep look={deck.look} styles={LOOK_IDS} without="plain" />}
    <PrepSection label={i18n.t("alter:deck.mood")} value={deck.mood}>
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
      <PrepSection label={i18n.t("alter:deck.pictures")} value={i18n.t(deck.pictures ? "alter:deck.picturesOn" : "alter:deck.picturesOff")}>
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
