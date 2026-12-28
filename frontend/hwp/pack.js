/** 여러 파일을 하나로 묶고 푼다: [머리 길이 4바이트][{ 이름, 크기 } 목록 JSON][내용…] */
const pack = (files) => {
  const list = [...files].map(([name, bytes]) => ({ name, size: bytes.length }));
  const head = Buffer.from(JSON.stringify(list));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([size, head, ...files.values()]);
};
const unpack = (bytes) => {
  const start = 4 + bytes.readUInt32LE(0);
  let at = start;
  return new Map(
    JSON.parse(bytes.subarray(4, start).toString()).map(({ name, size }) => {
      at += size;
      return [name, bytes.subarray(at - size, at)];
    }),
  );
};
module.exports = { pack, unpack };
