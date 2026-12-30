/**
 * 홈페이지 초안의 사진. 서버(aiDrafts/skills/site)는 찾은 그림의 번호만 주고, 파일은 우리 서버에서 받아 문서 안에 담는다(data:).
 * 그림 사이트의 주소는 문서에 남지 않으므로, 읽는 사람의 브라우저가 밖으로 묻는 일이 없다.
 */
import { pictureFile } from "components/deck/picture";
import { imageData } from "components/sitePage/siteImages";
import type { TSiteDraft } from "./siteDraft";
import type { TSiteBlock, TSitePhoto } from "./types";

/** 그림 번호 → 문서에 담을 주소 */
export type TSitePhotos = ReadonlyMap<string, string>;

const photosIn = (block: TSiteBlock): TSitePhoto[] => (block.kind === "story" ? [block] : block.kind === "gallery" ? block.items : []);

/** 초안의 그림을 받아 둔다. 받지 못한 그림의 자리는 사진 자리로 남는다. */
export const draftPhotos = async ({ site, ops = [] }: TSiteDraft, load: (id: string) => Promise<ArrayBuffer>): Promise<TSitePhotos> => {
  const blocks = [...(site?.blocks ?? []), ...ops.flatMap((op) => ("block" in op ? [op.block] : []))];
  const ids = new Set(blocks.flatMap(photosIn).flatMap(({ picture }) => picture ?? []));
  const found = new Map<string, string>();
  await Promise.all(
    Array.from(ids, async (id) => {
      try {
        found.set(id, await imageData(pictureFile(id, await load(id))));
      } catch (error) {
        console.error(error);
      }
    }),
  );
  return found;
};

/** 사진이 서는 칸들. 이야기는 구역 자체, 사진 구역은 칸마다 */
const slotsOf = (section: Element) => (section.matches(".story") ? [section] : Array.from(section.querySelectorAll(".gallery > div")));
const nameOf = (slot: Element) => slot.querySelector("h3")?.textContent?.trim() ?? "";
const photoOf = (slot: Element) => {
  const image = slot.querySelector("img");
  return image?.closest(".photo") ?? image;
};

/**
 * 새로 쓴 구역의 빈 사진 자리에 옛 구역의 사진을 옮긴다. 제목이 같은 칸이 먼저고, 칸 수가 같으면 자리로 맞춘다.
 * 초안이 그림을 넣은 자리는 그 그림을 둔다.
 */
export const keepPhotos = (old: Element, next: Element) => {
  if (old.matches(".story") !== next.matches(".story")) return;
  const [from, to] = [slotsOf(old), slotsOf(next)];
  const twins = to.map((slot) => from.find((one) => nameOf(one) && nameOf(one) === nameOf(slot)));
  const inPlace = (at: number) => (from.length === to.length && !twins.includes(from[at]) ? from[at] : undefined);
  to.map((slot, at) => ({ spot: slot.querySelector("div.photo"), source: twins[at] ?? inPlace(at) })).forEach(({ spot, source }) => {
    const photo = spot && source && photoOf(source);
    if (photo) spot.replaceWith(photo);
  });
};
