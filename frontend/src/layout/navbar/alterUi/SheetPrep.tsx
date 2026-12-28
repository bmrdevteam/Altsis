import i18n from "i18n";
import { LOOK_IDS } from "components/samples/looks";
import LookPrep from "./LookPrep";
import PrepChoices from "./PrepChoices";
import PrepSection from "./PrepSection";
import type { TSheetPrep } from "./useSheetPrep";

export type { TSheetPrep };

/** 시트 초안의 설정: 넣을 자리, 스타일 */
const SheetPrep = ({ sheet: { place, setPlace, look } }: { sheet: TSheetPrep }) => (
  <>
    <PrepSection label={i18n.t("alter:sheet.place")} value={i18n.t(place === "new" ? "alter:sheet.new" : "alter:sheet.here")}>
      <PrepChoices
        name="sheetPlace"
        items={[
          { label: i18n.t("alter:sheet.here"), on: place === "here", pick: () => setPlace("here") },
          { label: i18n.t("alter:sheet.new"), on: place === "new", pick: () => setPlace("new") },
        ]}
      />
    </PrepSection>
    <LookPrep look={look} styles={LOOK_IDS} without="plain" />
  </>
);

export default SheetPrep;
