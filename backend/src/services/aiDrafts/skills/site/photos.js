/** 홈페이지의 사진 자리(이야기의 사진, 사진 구역의 칸마다)에 찾은 그림을 놓는다. AI는 찾을 낱말만 적고, 번호는 서버가 찾은 것만 싣는다. */
import { SITE_LIMITS } from "./contract.js";

/** 구역의 사진 자리마다 change를 거친다. 자리가 없는 구역은 그대로다. */
const mapSlots = (block, change) => {
  if (block.kind === "story") return change(block);
  return block.kind === "gallery" ? { ...block, items: block.items.map(change) } : block;
};
/** 새 홈페이지면 구역마다, 고치는 초안이면 구역이 든 일마다 */
const mapDraft = ({ site, ops }, change) => ({
  site: site && { ...site, blocks: site.blocks.map((block) => mapSlots(block, change)) },
  ops: ops.map((op) => (op.block ? { ...op, block: mapSlots(op.block, change) } : op)),
});

/** 찾을 낱말을 뺀 초안. 그림을 찾지 않는 학교에서는 이대로 쓴다. */
export const withoutFinds = (draft) => mapDraft(draft, ({ find: _find, ...slot }) => slot);

/**
 * @param {{ site: object|null, ops: object[] }} draft
 * @param {(wanted: { find?: string }[]) => Promise<(object|null)[]>} search 자리마다의 낱말로 그림을 찾는다
 * @returns {Promise<{ site: object|null, ops: object[], pictures: object[] }>} 찾지 못한 자리는 낱말도 빠져 사진 자리로 남는다
 */
export const placePhotos = async (draft, search) => {
  const wanted = [];
  mapDraft(draft, (slot) => {
    const room = wanted.filter(({ find }) => find).length < SITE_LIMITS.pictures;
    wanted.push(slot.find && room ? { find: slot.find } : {});
    return slot;
  });
  const found = await search(wanted);
  let at = 0;
  const placed = mapDraft(draft, ({ find, ...slot }) => {
    const picture = found[at++];
    return picture ? { ...slot, find, picture: picture.id } : slot;
  });
  return { ...placed, pictures: found.filter(Boolean) };
};
