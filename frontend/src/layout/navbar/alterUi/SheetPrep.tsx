import i18n from "i18n";
import PrepChoices from "./PrepChoices";
import PrepSection from "./PrepSection";
import type { TSheetPrep } from "./useSheetPrep";

export type { TSheetPrep };

/** 시트 초안의 설정: 넣을 자리 */
const SheetPrep = ({ sheet: { place, setPlace } }: { sheet: TSheetPrep }) => (
  <PrepSection label={i18n.t("alter:sheet.place")}>
    <PrepChoices
      name="sheetPlace"
      items={[
        { label: i18n.t("alter:sheet.here"), on: place === "here", pick: () => setPlace("here") },
        { label: i18n.t("alter:sheet.new"), on: place === "new", pick: () => setPlace("new") },
      ]}
    />
  </PrepSection>
);

export default SheetPrep;
