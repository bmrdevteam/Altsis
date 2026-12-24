/**
 * 화면 언어에 맞는 안내 문서. 문서의 키(주소·목차·문서 사이 링크)는 언어와 무관하게 한국어 문서의 키 하나다.
 * 그 언어판이 있는 문서만 그 판으로 바꾸고, 없는 문서는 한국어 문서 그대로 보인다(물러섰다는 표시는 두지 않는다).
 * 묶음은 frontend/scripts/guideDocsBundle.js가 만든다(다른 언어판의 자리: documentation/<언어>/<같은 경로>).
 */
export type GuideDocs = Record<string, string>;

export function guideDocsFor(
  locale: string | undefined,
  docs: GuideDocs,
  localized: Record<string, GuideDocs> = {}
): GuideDocs {
  const own = locale ? localized[locale] : undefined;
  if (!own) return docs;
  const out: GuideDocs = {};
  for (const key of Object.keys(docs)) out[key] = own[key] ?? docs[key];
  return out;
}
