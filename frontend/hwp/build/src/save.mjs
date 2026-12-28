/**
 * 저장할 파일을 만든다. 엔진이 .hwp에서 빠뜨리는 바탕쪽·메모, 새 탭의 폭, 필드의 종류, 미리보기를 이음오피스와 같은 차례로 되살린다.
 * 이음오피스는 이 일을 데스크톱의 메인 프로세스에서 한다. 같은 코드를 브라우저에서 돌리도록 shims가 Node의 것을 대신한다.
 */
import { fieldKindsOf } from "@ieum/main/field-kinds";
import { sectionTailsOf } from "@ieum/main/section-tails";
import { newTabsOf } from "@ieum/main/tab-widths";
import { applySaveFixes } from "@ieum/main/save-fixes";

const quietly = (work, otherwise) => {
  try {
    return work();
  } catch (error) {
    console.warn("HWP_SAVE", error);
    return otherwise;
  }
};
const bytesOfBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** 연 파일에서 저장할 때까지 들고 있을 것 */
export const keepOf = (opened, format) => {
  if (format !== "hwp") return {};
  return {
    tails: quietly(() => sectionTailsOf(opened), null) ?? undefined,
    kinds: quietly(() => fieldKindsOf(opened), null) ?? undefined,
  };
};

/** 엔진이 쓴 파일을 엔진이 다시 읽어 쪽수와 글이 같은지 본다. 이음오피스의 save-readback.mjs와 같은 판정이다. */
const checkWhole = (studio, ieum) => {
  const { recovered, pageCountBefore, pageCountAfter } = JSON.parse(studio.verifyHwp());
  if (pageCountAfter > 0 && pageCountBefore === pageCountAfter && recovered) return;
  if (pageCountAfter > 0 && ieum.savedCopiesAgree() === true) return;
  throw new Error("HWP_VERIFY");
};

const measured = (bytes, format, ieum) =>
  quietly(() => {
    const spots = newTabsOf(bytes, format);
    if (!spots.length) return [];
    const { tabs } = ieum.measureTabs(spots);
    return spots.flatMap((spot, at) => (tabs[at] ? [{ ...spot, ...tabs[at] }] : []));
  }, []);

const previewOf = (ieum) =>
  quietly(() => {
    const { text, png } = ieum.savePreview();
    return { text, image: png === null ? null : bytesOfBase64(png) };
  }, { text: "", image: null });

export const savedBytes = ({ studio, ieum, format, keep }) => {
  studio.settle();
  if (format === "hwp") checkWhole(studio, ieum);
  const written = format === "hwp" ? studio.exportHwp() : studio.exportHwpx();
  const { bytes, tailsSkipped } = applySaveFixes(written, format, measured(written, format, ieum), keep, previewOf(ieum));
  if (tailsSkipped) console.warn("HWP_TAILS", tailsSkipped);
  return new Uint8Array(bytes);
};
