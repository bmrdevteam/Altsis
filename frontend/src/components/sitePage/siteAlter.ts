import type { TAlterSourcePage } from "contexts/alterSourcePage";
import { readSite } from "./readSite";
import type { TSiteEditorHandle } from "./SiteEditor";
import { siteWords } from "./sitePage";

type TEditor = () => Partial<Pick<TSiteEditorHandle, "html" | "rewrite">> | null;

/**
 * 고치는 홈페이지를 Alter가 읽고 초안을 넣는 길. 글쓰기 화면과 활동 양식의 칸이 함께 쓴다.
 * @param loadPicture 초안이 고른 그림의 파일을 우리 서버에서 받는다(usePictureAPI의 RPicture)
 */
const siteAlter = (editor: TEditor, loadPicture: (id: string) => Promise<ArrayBuffer>): Required<Pick<TAlterSourcePage, "getSiteView" | "applySiteDraft">> => ({
  getSiteView: () => {
    const html = editor()?.html?.();
    return html === undefined ? null : readSite(html, siteWords());
  },
  applySiteDraft: async (draft) => {
    // 그림틀과 그림은 초안을 넣을 때만 받는다. 받는 동안 고친 것도 담기게 그 뒤에 읽는다.
    const [{ drawDraft }, { draftPhotos }] = await Promise.all([import("components/samples/siteDraft"), import("components/samples/sitePhotos")]);
    const photos = await draftPhotos(draft, loadPicture);
    const open = editor();
    const html = open?.html?.();
    const drawn = html === undefined ? null : drawDraft(html, draft, photos);
    const undo = drawn && open?.rewrite?.(drawn.html);
    return drawn && undo ? { count: drawn.count, missed: drawn.missed, undo } : null;
  },
});

export default siteAlter;
