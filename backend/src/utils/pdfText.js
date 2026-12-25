/**
 * PDF에서 글을 꺼낸다. 글자 조각의 자리로 줄을 맞추고, 같은 줄에서 벌어진 조각 사이는 탭으로 나눈다.
 * 그냥 이어 붙이면(pdf-parse 기본) 표의 칸이 「가온8492」처럼 붙어 점수표·시간표를 읽을 수 없었다(#2830).
 */

/** @param {{ items: Array<{ str: string, width: number, transform: number[] }> }} content pdf.js 글자 조각 */
export const pageText = ({ items = [] } = {}) => {
  const lines = [];
  for (const item of items) {
    const text = String(item?.str || "");
    if (!text.trim()) continue;
    const [, , skew = 0, scale = 0, x = 0, y = 0] = item.transform || [];
    const size = Math.hypot(skew, scale) || 10;
    // 바로 앞 몇 줄에서 높이가 맞는 줄을 찾는다(표는 칸마다 조각이 따로 온다).
    const line = lines.slice(-4).find((one) => Math.abs(one.y - y) < Math.min(one.size, size) * 0.5);
    const piece = { text, x, end: x + (Number(item.width) || 0), size };
    if (line) line.pieces.push(piece);
    else lines.push({ y, size, pieces: [piece] });
  }
  return lines
    .map(({ pieces }) => {
      let out = "";
      let end = null;
      for (const piece of pieces.sort((a, b) => a.x - b.x)) {
        const gap = end === null ? 0 : piece.x - end;
        if (gap > piece.size) out = `${out.trimEnd()}\t`;
        else if (gap > piece.size * 0.15 && !out.endsWith(" ")) out += " ";
        out += out.endsWith("\t") ? piece.text.trimStart() : piece.text;
        end = piece.end;
      }
      return out.trimEnd();
    })
    .join("\n");
};

export const pdfText = async (buffer) => {
  const parse = (await import("pdf-parse/lib/pdf-parse.js")).default;
  // 작은 Buffer는 노드의 공용 메모리 조각이라 pdf.js가 앞뒤의 남의 자리까지 읽고 「bad XRef entry」로 실패한다. 사본을 준다.
  const { text } = await parse(new Uint8Array(buffer), { pagerender: async (page) => pageText(await page.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false })) });
  return text.trim();
};
