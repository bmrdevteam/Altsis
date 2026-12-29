/** 서식 없는 글의 바이트를 글로. UTF-8이 아니면 예전 윈도우의 한글(EUC-KR — 엑셀이 저장한 CSV 등)로 읽는다. */
export const decodeText = (bytes: ArrayBuffer): string => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
};
