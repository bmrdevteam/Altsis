/** 글 본문의 S3 서명 주소를 만료되지 않는 파일 보기 주소로 바꾼다 */
export const lastingFileUrls = (content: string): string =>
  content.replace(
    /https?:\/\/[^/\s)]*\.s3\.[^/\s)]*\.amazonaws\.com\/([^?\s)]+\/posts\/[^?\s)]+)\?[^\s)]*/g,
    (_match, key: string) => `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(key)}`,
  );
