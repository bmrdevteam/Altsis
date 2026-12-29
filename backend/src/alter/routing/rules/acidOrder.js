/**
 * 산을 묽힐 때의 순서를 거꾸로 적은 문장을 바로잡는다. 물에 산을 붓는 것이 맞고, 산에 물을 부으면 끓어 튄다.
 * 순서를 바르게 적은 글에 「물에 진한 황산을 붓지 않습니다」가 함께 들어가, 옳은 방법을 금지하는 안전 안내가 나갔다
 * (2026-12-28 시험판 ch-19c 두 번, 12-29에는 「진한 황산은 물에 붓지 않습니다」). 뜻이 하나뿐인 꼴(금지, 「부으면 튄다」)만 고친다. 묽히는 글이 아니면 손대지 않는다(「흐르는 물에 산을 붓지 마세요」).
 */
const DILUTES = ["묽", "희석", "진한 황산"];
const FORBIDS =
  /(?<![\p{L}\p{N}] ?)(?:((?:차가운 |찬 )?물)에 ((?:(?:진한|묽은) )?(?:황산|염산|질산|산))을|((?:(?:진한|묽은) )?(?:황산|염산|질산|산))[은을] ((?:차가운 |찬 )?물)에) (붓|넣|섞)지(?= ?(?:마|말(?!고 폐)|않(?:습니다|아요|는다|도록)))/gu;
const HARM = "(?=[^.\\n]{0,40}(?:튀|튈|튑|끓))(?![^.\\n]{0,60}(?:적|않|없|덜|줄))";
const ACID = "(?:(?:진한|묽은) )?(?:황산|염산|질산|산)";
const POUR = "(부으면|넣으면|섞으면)";
const WARNS = new RegExp(`(?<![\\p{L}\\p{N}])(?:(${ACID})을 물에|물에 (${ACID})을) ${POUR}${HARM}`, "gu");

/** seen: 묽히는 글인지 볼 이번 말과 앞 대화 */
export const withAcidOrder = (text, seen = "") => {
  if (typeof text !== "string" || !DILUTES.some((word) => text.includes(word) || String(seen).includes(word))) return text;
  return text.replace(FORBIDS, (_, water, acid, acidFirst, waterThen, verb) => `${acid || acidFirst}에 ${water || waterThen}을 ${verb}지`).replace(WARNS, (_, one, two, pour) => `${one || two}에 물을 ${pour}`);
};
