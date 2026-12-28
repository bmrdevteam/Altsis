/**
 * 공개 웹사이트 파일을 쓰고 지우는 한 길. 올리기·편집·ZIP 가져오기가 모두 writeSiteFiles를 쓴다.
 *
 * 사이트 파일은 경로가 곧 저장소 키라서, 같은 이름으로 올리면 지금 보이는 파일 위에 바로 쓰인다.
 * 그래서 한도를 다 확인한 뒤에만 쓴다. 쓴 다음 확인하고 지우면 원래 있던 파일까지 사라진다.
 * 학원 용량은 새로 늘어난 만큼만 넣고, 줄거나 지운 만큼 돌려준다.
 */
import { assertAndIncrementStorage, incrementStorageUsage } from "./academyStorage.js";
import { normalizePlans } from "./entitlement.js";
import { deleteSitePath, putSiteObject, siteFileSizes } from "./siteFiles.js";
import { MAX_FILE_COUNT, MAX_TOTAL_BYTES, contentTypeForPath } from "./sitePath.js";

const totalOf = (sizes) => [...sizes.values()].reduce((sum, size) => sum + size, 0);
const limitError = (code) => Object.assign(new Error(code), { code });

/** 학원에 용량 한도가 없으면 사이트만의 한도를 본다. 이미 넘은 사이트도 줄이거나 그대로 바꾸는 것은 된다. */
function assertSiteLimits(before, after) {
  if (after.size > MAX_FILE_COUNT && after.size > before.size) throw limitError("SITE_FILE_LIMIT");
  if (totalOf(after) > MAX_TOTAL_BYTES && totalOf(after) > totalOf(before)) throw limitError("SITE_SIZE_LIMIT");
}

/**
 * 한도를 확인하고 쓴다. 한도를 넘으면 아무것도 쓰지 않고 오류를 던진다.
 * @param {Object} academy
 * @param {{ path: string, body: Buffer }[]} files 정리된 경로(normalizeSitePath). 같은 경로는 뒤의 것이 남는다.
 */
export async function writeSiteFiles(academy, files) {
  const { academyId } = academy;
  const bodies = new Map(files.map(({ path, body }) => [path, body]));
  const before = await siteFileSizes(academyId);
  const after = new Map(before);
  for (const [path, body] of bodies) after.set(path, body.length);

  if (normalizePlans(academy).shift.storageLimitBytes == null) assertSiteLimits(before, after);
  const charged = Math.max(0, totalOf(after) - totalOf(before));
  if (charged) await assertAndIncrementStorage(academyId, charged);

  let written = 0;
  try {
    for (const [path, body] of bodies) {
      await putSiteObject(academyId, path, body, contentTypeForPath(path));
      written += body.length - (before.get(path) || 0);
    }
  } finally {
    // 줄어든 만큼, 또는 중간에 실패해 쓰지 못한 만큼 맞춘다.
    await incrementStorageUsage(academyId, written - charged);
  }
}

/** 파일이나 폴더를 지우고 용량을 돌려준다. */
export async function removeSitePath(academyId, path, options) {
  const { deleted, bytes } = await deleteSitePath(academyId, path, options);
  await incrementStorageUsage(academyId, -bytes);
  return { deleted };
}
