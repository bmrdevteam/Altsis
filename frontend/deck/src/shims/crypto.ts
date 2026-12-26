/** node:crypto 대신. 엔진은 파일이 바뀌었는지 보는 표시와 새 이름표에만 쓴다. */
export const randomUUID = () => crypto.randomUUID();

export const createHash = () => {
  let hash = 0x811c9dc5;
  let size = 0;
  const self = {
    update(bytes: Uint8Array) {
      for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i]!, 0x01000193);
      size += bytes.length;
      return self;
    },
    digest: () => `${(hash >>> 0).toString(16)}-${size}`,
  };
  return self;
};
