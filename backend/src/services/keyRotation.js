/**
 * 보안 키를 바꾼 뒤, 옛 키로 잠긴 글을 뒤에서 조금씩 새 키로 옮긴다. 학교는 그동안 그대로 쓴다(utils/encryptedFields.js가 두 키로 읽는다).
 *
 * 서버에 옛 키(_OLD)가 놓여 있을 때만 일한다. 스케줄러가 매분 깨우고, 한 번에 정한 시간만큼만 한다.
 * 잠긴 값(_ct·_ac)만 바꾸므로 고친 때나 다른 칸은 그대로다. 옮기는 사이 사람이 저장한 글은 건드리지 않는다(이미 새 키로 저장됐다).
 * 한 바퀴를 돌아 옛 키로 잠긴 것이 하나도 없어야 끝난 것이다. 그때 로그에 남기고, 그 뒤에 _OLD를 지운다.
 */
import { logger } from "../log/logger.js";

const BATCH = 100;
/** 한 번 깨웠을 때 일하는 시간과, 묶음 사이에 다른 요청에 자리를 내주는 시간 */
const SLICE_MS = 20 * 1000;
const REST_MS = 50;

const rest = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {{
 *   listPlaces: () => Promise<{ name: string, model: any }[]>, 잠근 칸이 있는 모델들(학원마다)
 *   claim: () => Promise<boolean>, 이번 분에 이 서버가 맡는가
 *   now?: () => number, pause?: (ms: number) => Promise<void>,
 * }} deps
 */
export const createKeyRotation = ({ listPlaces, claim, now = Date.now, pause = rest }) => {
  let round = null;
  let running = false;
  let finished = false;

  const startRound = async () => ({ places: await listPlaces(), at: 0, lastId: null, moved: 0, unreadable: 0, missed: 0 });

  /** 묶음 하나를 옮긴다. 그 모델을 다 보았으면 다음 모델로 넘어간다. */
  const moveBatch = async () => {
    const { model, name } = round.places[round.at];
    const rows = await model.collection
      .find({ _ct: { $exists: true }, ...(round.lastId ? { _id: { $gt: round.lastId } } : {}) }, { projection: { _ct: 1, _ac: 1 } })
      .sort({ _id: 1 })
      .limit(BATCH)
      .toArray();
    for (const row of rows) {
      const result = await model.rewrapWithCurrentKey(row);
      if (result.state === "moved") {
        const { matchedCount } = await model.collection.updateOne({ _id: row._id, _ct: row._ct }, { $set: result.set });
        if (matchedCount) round.moved += 1;
        else round.missed += 1;
      } else if (result.state === "unreadable") {
        round.unreadable += 1;
        logger.error(`key rotation: ${name} ${row._id} 새 키로도 옛 키로도 풀리지 않습니다`);
      }
    }
    if (rows.length < BATCH) {
      round.at += 1;
      round.lastId = null;
    } else {
      round.lastId = rows[rows.length - 1]._id;
    }
  };

  const closeRound = () => {
    const { moved, missed, unreadable } = round;
    finished = moved + missed === 0;
    logger.info(
      finished
        ? `key rotation: 옛 키로 잠긴 것이 0건입니다. 옛 키를 지워도 됩니다${unreadable ? `(풀리지 않는 것 ${unreadable}건은 확인이 필요합니다)` : ""}`
        : `key rotation: ${moved}건을 새 키로 옮겼습니다. 한 번 더 확인합니다`
    );
    round = null;
  };

  return {
    isFinished: () => finished,
    /** 매분 부른다. 앞의 일이 남아 있거나 다 끝났으면 아무것도 하지 않는다. */
    tick: async () => {
      if (finished || running) return;
      running = true;
      try {
        if (!(await claim())) return;
        const until = now() + SLICE_MS;
        round ??= await startRound();
        while (round.at < round.places.length && now() < until) {
          await moveBatch();
          await pause(REST_MS);
        }
        if (round.at >= round.places.length) closeRound();
      } catch (err) {
        logger.error(`key rotation: ${err.message}`);
      } finally {
        running = false;
      }
    },
  };
};
