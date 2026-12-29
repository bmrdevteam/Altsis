/** 발표의 쪽마다 어울리는 그림을 하나씩 고른다. 찾지 못한 쪽은 그림 없이 간다. */
import { logger } from "../../log/logger.js";
import { searchPictures } from "./pixabay.js";
import { bestFirst } from "./suitable.js";

/** 낱말 가운데 이 학원 사람의 이름을 뺀다. 이름은 밖의 찾기로 나가지 않는다. */
export const withoutNames = (words, names) => String(words).split(/\s+/).filter((word) => word && !names.has(word)).join(" ");

const firstNew = (hits, used) => hits.find(({ id }) => !used.has(id));

/**
 * @param {{ find?: string, orientation?: string }[]} pages
 * @param {{ orientation?: string, names?: Set<string> }} options
 * @returns {Promise<(object|null)[]>} 쪽과 같은 차례
 */
export const pickPictures = async (pages, { orientation = "all", names = new Set() } = {}, search = searchPictures) => {
  const used = new Set();
  const picked = [];
  for (const { find, orientation: own = orientation } of pages) {
    const words = find ? withoutNames(find, names) : "";
    let hit = null;
    try {
      // 낱말을 다 넣어 없으면 첫 낱말로, 그래도 없으면 방향을 가리지 않고 찾는다.
      for (const [q, turned] of words ? [[words, own], [words.split(" ")[0], own], [words, "all"]] : []) {
        hit = firstNew(bestFirst(await search(q, { orientation: turned }), q), used);
        if (hit) break;
      }
    } catch (err) {
      logger.warn?.(`pictures: ${err?.code || "failed"}`);
      return [...picked, ...Array(pages.length - picked.length).fill(null)];
    }
    if (hit) used.add(hit.id);
    picked.push(hit || null);
  }
  return picked;
};
