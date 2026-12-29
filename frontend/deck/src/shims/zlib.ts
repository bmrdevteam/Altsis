/** node:zlib 대신. 소리·영상 자리에 놓는 작은 그림을 만들 때만 쓰므로 줄이지 않고 담는다(stored block). */
export const deflateSync = (raw: Uint8Array): Uint8Array => {
  const parts: number[] = [0x78, 0x01];
  for (let at = 0; at === 0 || at < raw.length; at += 0xffff) {
    const block = raw.subarray(at, at + 0xffff);
    const { length } = block;
    parts.push(at + 0xffff >= raw.length ? 1 : 0, length & 255, length >> 8, ~length & 255, (~length >> 8) & 255);
    for (let i = 0; i < length; i++) parts.push(block[i]!);
  }
  let a = 1;
  let b = 0;
  for (let i = 0; i < raw.length; i++) {
    a = (a + raw[i]!) % 65521;
    b = (b + a) % 65521;
  }
  return Uint8Array.from([...parts, b >> 8, b & 255, a >> 8, a & 255]);
};
