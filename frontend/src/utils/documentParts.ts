/**
 * 문서에만 있는 것(용지·쪽 나누기·목차)을 빼고 각주는 괄호로 푼 글. 문서를 시트·발표·홈페이지로 바꿀 때 쓴다.
 * 저장되는 모양은 components/markdown/extensions의 pageNodes·tableOfContents·footnote가 정한다.
 */
export const withoutDocumentParts = (markdown: string): string =>
  markdown
    .replace(/<div data-(?:page-setup|page-break|toc)\b[^>]*><\/div>/g, "")
    .replace(/<sup data-footnote="([^"]*)"><\/sup>/g, (_all, text: string) => ` (${text})`);
