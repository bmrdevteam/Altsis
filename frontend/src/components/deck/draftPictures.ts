import type { TDeckDraft } from "./deckBundle";
import type { TPicture } from "./picture";

/** 초안이 쓰는 찾은 그림들. 이 발표에 있던 그림(item:…)은 발표가 안다. */
const picturesOf = ({ pages, edits }: TDeckDraft) =>
  [...pages, ...(edits?.ops ?? [])].flatMap(({ picture }) => (picture && !picture.startsWith("item:") ? [picture] : []));

/** 초안의 그림을 받아 둔다. 받지 못한 그림이 있어도 글은 넣는다(그 쪽은 그림 없이 만든다). */
const draftPictures = async (draft: TDeckDraft, load: (id: string) => Promise<TPicture>) => {
  const found = new Map<string, TPicture>();
  await Promise.all(
    picturesOf(draft).map(async (id) => {
      try {
        found.set(id, await load(id));
      } catch (error) {
        console.error(error);
      }
    })
  );
  return found;
};

export default draftPictures;
