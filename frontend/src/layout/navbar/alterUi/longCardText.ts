const isRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);

/** 카드에 보일 긴 글: 마크다운이 한 줄로 붙이는 줄바꿈을 살리고, 표 앞뒤에 빈 줄을 두어 표로 그려지게 한다. */
export const longCardText = (value: string) => {
  const lines = String(value || "").split("\n");
  return lines
    .map((line, i) => {
      const next = lines[i + 1];
      if (next === undefined) return line;
      if (isRow(line) !== isRow(next)) return `${line}\n`;
      return isRow(line) || !line.trim() ? line : `${line}  `;
    })
    .join("\n");
};
