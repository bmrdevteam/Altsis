import { TCurrentRegistration, TCurrentSeason } from "types/auth";

/**
 * 지금 학기를 어디까지 읽었는지. 등록은 로그인할 때 바로 오고 학기는 그 뒤에 따로 온다(authContext).
 * 그래서 currentSeason이 비어 있는 것만으로는 「아직 읽는 중」과 「등록한 학기가 없음」을 가를 수 없다.
 * 학기를 바꾸는 동안에는 전 학기가 남아 있으므로 등록이 가리키는 학기인지도 본다.
 */
export type TSeasonStatus = "none" | "loading" | "ready";

export const seasonStatus = (
  registration: Pick<TCurrentRegistration, "season"> | null | undefined,
  season: Pick<TCurrentSeason, "_id"> | null | undefined
): TSeasonStatus => {
  if (!registration) return "none";
  return season && String(season._id) === String(registration.season) ? "ready" : "loading";
};
