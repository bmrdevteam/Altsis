/** 초안에 넣을 그림 찾기. 발표와 홈페이지가 같은 이름 거르기와 고르기(services/pictures/pick.js)를 쓴다. */
import { say } from "../../aiAlterPublic.js";
import { pickPictures } from "../../pictures/pick.js";

/** 낱말에 든 사람 이름을 가려내는 데 쓴다. 읽지 못하면 그림을 찾지 않는다. */
const schoolNames = async (academyId) => {
  const { User } = await import("../../../models/index.js");
  const users = await User(academyId).find({}).select("userName").limit(20000).lean();
  return new Set(users.map(({ userName }) => String(userName || "").trim()).filter(Boolean));
};

/**
 * @param {{ find?: string, orientation?: string }[]} wanted 자리마다 찾을 낱말. 찾지 않을 자리는 {}
 * @param {{ academyId: string, orientation: string, emit: Function }} turn
 * @returns {Promise<(object|null)[]>} 자리와 같은 차례. 찾지 못한 자리는 null
 */
export const findDraftPictures = async (wanted, { academyId, orientation, emit }, deps = {}) => {
  const none = wanted.map(() => null);
  if (!wanted.some(({ find }) => find)) return none;
  emit("step", { message: say("think.deckPictures").text });
  const names = await (deps.schoolNames || schoolNames)(academyId).catch(() => null);
  if (!names) return none;
  const found = await (deps.pickPictures || pickPictures)(wanted, { orientation, names });
  return none.map((_, at) => found[at] ?? null);
};

/** 카드에 적을 그림의 출처. 앞 초안에서 이어 쓴 그림처럼 누구 것인지 모르면 뺀다. */
export const pictureCredits = (pictures) => pictures.filter((picture) => picture?.user !== undefined).map(({ id, user: by, page }) => ({ id, by, page }));
