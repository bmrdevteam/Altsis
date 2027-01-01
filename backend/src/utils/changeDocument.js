/**
 * 암호화된 한 덩어리처럼 DB가 한 칸만 바꿀 수 없는 문서를, 겹친 저장을 덮지 않고 고친다.
 * 읽고 고쳐 저장하되, 그사이 다른 저장이 있었으면(모델의 optimisticConcurrency가 VersionError로 알린다)
 * 최신 문서를 다시 읽고 같은 고침을 다시 얹는다. 학생 기록(services/archiveStore.js)과 평가(services/evaluationStore.js)가 쓴다.
 */

const SAVE_ATTEMPTS = 8;
const RETRY_BASE_MS = 15;

const pause = (attempt) =>
  new Promise((resolve) => setTimeout(resolve, RETRY_BASE_MS * (attempt + Math.random())));

/**
 * @param {{ read: () => Promise<object|null>, first?: object, apply: (doc: object) => boolean, busy: () => Error }} args
 *   read: 최신 문서 읽기, first: 이미 읽어 둔 문서(첫 시도에 쓴다)
 *   apply: 문서를 고친다. 겹치면 다시 부르므로 받은 문서만 보고 정해야 한다. false면 저장하지 않는다
 *   busy: 끝내 저장하지 못했을 때 던질 오류
 * @returns {Promise<object|null>} 마지막으로 읽은(저장했으면 저장한) 문서. 문서가 없으면 null
 */
export const changeDocument = async ({ read, first, apply, busy }) => {
  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const doc = attempt === 0 && first ? first : await read();
    if (!doc) return null;
    if (!apply(doc)) return doc;
    try {
      await doc.save();
      return doc;
    } catch (err) {
      if (err?.name !== "VersionError") throw err;
      await pause(attempt);
    }
  }
  throw busy();
};
