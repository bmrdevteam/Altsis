/** 첫 페이지(home)와 도입(start)에 보일 홈페이지 문서를 읽는다. */
import axios from "axios";
import { altsisFile } from "utils/altsisFile";

export const FRONT_SLOTS = ["home", "start"] as const;
export type TFrontSlot = (typeof FRONT_SLOTS)[number];

/** 앱에 든 문서(altsis-site에서 만든다). 화면 언어의 것을 보인다. 소유자가 내려받아 홈페이지 편집기에서 고칠 수 있다 */
export const builtInSite = (slot: TFrontSlot) => altsisFile(`${slot}.html`);

const readBuiltIn = async (slot: TFrontSlot): Promise<string> => (await axios.get<string>(builtInSite(slot), { responseType: "text" })).data;

/** 소유자가 고른 홈페이지(언어와 상관없이 하나다). 고르지 않았거나 닫혔으면 빈 답이 온다 */
const readChosen = async (slot: TFrontSlot): Promise<string> => {
  const { status, data } = await axios.get<string>(`${process.env.REACT_APP_SERVER_URL}/api/platform/front/${slot}`, { responseType: "text", withCredentials: true });
  return status === 200 ? data : "";
};

/** 서버가 답하지 않아도 첫 페이지는 열린다 */
export const readFrontSite = async (slot: TFrontSlot): Promise<string> => {
  const chosen = await readChosen(slot).catch((err) => {
    console.warn("The chosen site could not be read; showing the built-in one", err);
    return "";
  });
  return chosen || readBuiltIn(slot);
};
