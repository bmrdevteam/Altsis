/** @file 활동을 계정 없이 내는 링크와 접수증 API(backend services/guest). ShareAPI처럼 훅이 아닌 객체로 내보낸다. */
import axios from "axios";
import type { TActivityOutput, TAltFormField } from "types/altForm";

export type TGuestLink = {
  /** 주소에서 /apply/ 뒤에 오는 글 */
  path: string;
  /** 받는 마지막 날(YYYY-MM-DD) */
  until: string | null;
  /** 개인정보를 모으는 까닭. 내는 사람이 동의 칸에서 읽는다 */
  purpose: string;
  /** 마감 뒤 지울 때까지의 달 수 */
  keepMonths: number;
};
export type TGuestSetup = { link: TGuestLink | null; /** 계정이 있어야 답할 수 있어 밖에는 보이지 않는 문항 */ leftOut: string[] };

export type TGuestField = Pick<TAltFormField, "_id" | "label" | "type" | "required" | "options" | "validation" | "content" | "displayCondition">;
/** 문항 id → 보기 → 남은 자리 */
export type TGuestSeats = Record<string, Record<string, number>>;
export type TGuestAnswers = Record<string, any>;
type THead = { school: { name: string; logo: string | null }; title: string; description: string };
export type TGuestForm = THead & {
  state: "before" | "open" | "closed";
  fields?: TGuestField[];
  seats?: TGuestSeats;
  notice?: { purpose: string; items: string[]; keepMonths: number; /** 남아 있는 마지막 날 */ eraseOn: string };
};
export type TGuestReceipt = THead & {
  no: number;
  submittedAt: string;
  eraseOn: string;
  fields: TGuestField[];
  data: TGuestAnswers;
  output: TActivityOutput | null;
  /** 지금 고칠 수 있으면 답하는 문항 */
  edit: { fields: TGuestField[]; seats: TGuestSeats } | null;
  closed?: undefined;
};
/** 활동을 더 열 수 없을 때(지움, 비공개, 학교가 끔)의 접수증. 거두기만 할 수 있다 */
export type TGuestClosedReceipt = { closed: true; no: number; eraseOn: string };

async function call<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, data?: object): Promise<T> {
  const response = await axios.request<T>({ method, url: `${process.env.REACT_APP_SERVER_URL}/api/guests/${path}`, withCredentials: true, data });
  return response.data;
}
const at = (academyId: string, key: string) => `${encodeURIComponent(academyId)}/${encodeURIComponent(key)}`;

export const GuestAPI = {
  RGuestLink: (form: string) => call<TGuestSetup>("GET", `link/${form}`),
  UGuestLink: (form: string, change: { until?: string; purpose?: string; keepMonths?: number } = {}) => call<TGuestSetup>("PUT", `link/${form}`, change),
  DGuestLink: (form: string) => call<TGuestSetup>("DELETE", `link/${form}`),
  /** 아래는 로그인 없이 연다 */
  RGuestForm: (academyId: string, secret: string) => call<TGuestForm>("GET", `open/${at(academyId, secret)}`),
  CGuestRow: (academyId: string, secret: string, data: TGuestAnswers, agree: boolean) => call<{ receipt: string }>("POST", `open/${at(academyId, secret)}`, { data, agree }),
  RGuestReceipt: (academyId: string, key: string) => call<TGuestReceipt | TGuestClosedReceipt>("GET", `receipt/${at(academyId, key)}`),
  UGuestReceipt: (academyId: string, key: string, data: TGuestAnswers) => call<object>("PUT", `receipt/${at(academyId, key)}`, { data }),
  DGuestReceipt: (academyId: string, key: string) => call<object>("DELETE", `receipt/${at(academyId, key)}`),
};
