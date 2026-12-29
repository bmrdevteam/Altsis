import { useMemo } from "react";
import useDatabase from "./useDatabase";
import type { TFrontSlot } from "pages/altsis/frontSite";

/** 자리마다 고른 홈페이지의 주소. open은 지금 열리는가 */
export type TPlatformFront = Record<TFrontSlot, { address: string; open: boolean }>;

/** Altsis 첫 페이지와 도입에 보일 홈페이지(소유자) */
export default function usePlatformFrontAPI() {
  const database = useDatabase();
  return useMemo(
    () => ({
      RPlatformFront: async () => (await database.R({ location: "platform/front" })) as TPlatformFront,
      /** 주소를 비우면 앱에 든 것으로 되돌린다 */
      UPlatformFront: async (slot: TFrontSlot, address: string) => (await database.U({ location: `platform/front/${slot}`, data: { address } })) as TPlatformFront,
    }),
    // 데이터베이스 훅은 그릴 때마다 새로 만든 함수를 주지만 하는 일은 같다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
}
