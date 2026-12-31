import { useMemo } from "react";
import useDatabase from "./useDatabase";
import type { TPlatformSettings } from "types/academies";

/** 여기서 바꾸는 키 */
export type TKeyService = "google" | "pixabay" | "ai";
/** ok: 들어가진다 · bad: 키를 거절했다 · off: 키가 없다 · unknown: 답을 듣지 못했다 */
export type TKeyState = "ok" | "bad" | "off" | "unknown";
export type TKeyField = { name: string; secret: boolean; saved: boolean; value?: string };
type TDated = { on: boolean; changeOn: string | null; due: "due" | "soon" | null };
export type TPlatformKeys = {
  services: {
    google: TDated & { fields: TKeyField[] };
    pixabay: TDated & { fields: TKeyField[] };
    ai: TDated & { provider: TPlatformSettings["ai"]["provider"] };
  };
  googleRedirectUri: string;
  awsRotatesItself: boolean;
};
export type TKeyStates = Partial<Record<TKeyService | "aws" | "mongodb" | "redis", TKeyState>>;

/** 외부 서비스 키(소유자) */
export default function usePlatformKeysAPI() {
  const database = useDatabase();
  return useMemo(
    () => ({
      RPlatformKeys: async () => (await database.R({ location: "platform/keys" })) as TPlatformKeys,
      CPlatformKeysCheck: async () => ((await database.C({ location: "platform/keys/check", data: {} })) as { states: TKeyStates }).states,
      /** 새 값은 secret 칸에 담는다. 서버가 그 칸을 요청 기록에서 가린다 */
      UPlatformKeys: async (service: "google" | "pixabay", secret: Record<string, string>) =>
        (await database.U({ location: `platform/keys/${service}`, data: { secret } })) as TPlatformKeys & { state: TKeyState },
      UPlatformKeyDay: async (service: TKeyService, changeOn: string | null) =>
        (await database.U({ location: `platform/keys/${service}/date`, data: { changeOn } })) as TPlatformKeys,
      UPlatformAiKey: async (apiKey: string) => {
        await database.U({ location: "platform/ai", data: { apiKey } });
      },
    }),
    // 데이터베이스 훅은 그릴 때마다 새로 만든 함수를 주지만 하는 일은 같다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
}
