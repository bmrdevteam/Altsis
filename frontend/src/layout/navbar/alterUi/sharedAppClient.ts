/**
 * Alter 웹 앱 학교 안 링크(backend services/alterSharedApps.js). 같은 학교에 로그인한 사람만 연다.
 */
import axios from "axios";

const root = () => `${process.env.REACT_APP_SERVER_URL}/api/ai/alter/shared-apps`;

export type TSharedApp = {
  _id: string;
  title: string;
  html: string;
  version: number;
  ownerName: string;
  createdAt?: string;
  isOwner: boolean;
  revoked?: boolean;
};

/** 서버가 보낸 한국어 오류 글, 없으면 기본 글. */
export const sharedAppError = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
};

export const sharedAppClient = {
  create: async (data: { school: string; title: string; html: string }) =>
    (await axios.post(root(), data, { withCredentials: true })).data as { _id: string },
  open: async (id: string) => (await axios.get(`${root()}/${id}`, { withCredentials: true })).data.app as TSharedApp,
  revoke: async (id: string) => (await axios.delete(`${root()}/${id}`, { withCredentials: true })).data,
};

/** 학교 안 링크 주소: /학원/학교/alter-apps/링크 */
export const sharedAppUrl = (prefix: string, id: string) => `${window.location.origin}${prefix}/alter-apps/${id}`;
