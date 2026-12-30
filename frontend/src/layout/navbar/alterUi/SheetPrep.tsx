import i18n from "i18n";
import { LOOK_IDS } from "components/samples/looks";
import { lookMore } from "./LookPrep";
import { oneOf, type TMore } from "./PrepRows";
import type { TSheetPlace, TSheetPrep } from "./useSheetPrep";

/** 시트의 「더 보기」: 넣을 자리, 스타일 */
export const sheetMore = ({ place, setPlace, look }: TSheetPrep): TMore[] => [
  {
    label: i18n.t("alter:sheet.place"),
    said: place === "new" ? i18n.t("alter:sheet.new") : "",
    body: oneOf("sheetPlace", [{ id: "here", label: i18n.t("alter:sheet.here") }, { id: "new", label: i18n.t("alter:sheet.new") }], place, (id) => setPlace(id as TSheetPlace)),
  },
  lookMore({ look, styles: LOOK_IDS, without: "plain" }),
];
