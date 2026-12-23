/**
 * 학교 맥락(#878) 요청. 학교 관리자가 쓰고, 그 학교 사용자가 읽는다. 권한은 서버가 판정한다.
 */
import i18n from "i18n";
import { messageFromBody } from "hooks/_message";

const base = () => `${process.env.REACT_APP_SERVER_URL}/api/ai/alter/school-memories`;

export type TSchoolMemory = {
  _id: string;
  content: string;
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string;
};

export type TSchoolMemoryList = { memories: TSchoolMemory[]; canWrite: boolean; limit: number };

const call = async (path: string, schoolId: string, init: RequestInit = {}) => {
  const res = await fetch(`${base()}${path}?school=${encodeURIComponent(schoolId)}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(messageFromBody(data, i18n.t("settings:schoolMemory.requestFailed"), res.status));
  return data;
};

export const listSchoolMemories = async (schoolId: string): Promise<TSchoolMemoryList> => {
  const data = await call("", schoolId);
  return {
    memories: Array.isArray(data?.memories) ? data.memories : [],
    canWrite: data?.canWrite === true,
    limit: Number(data?.limits?.perSchool) || 30,
  };
};

export const createSchoolMemory = (schoolId: string, content: string) =>
  call("", schoolId, { method: "POST", body: JSON.stringify({ content }) });

export const updateSchoolMemory = (schoolId: string, id: string, content: string) =>
  call(`/${encodeURIComponent(id)}`, schoolId, { method: "PUT", body: JSON.stringify({ content }) });

export const deleteSchoolMemory = (schoolId: string, id: string) =>
  call(`/${encodeURIComponent(id)}`, schoolId, { method: "DELETE" });
