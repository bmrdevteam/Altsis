/** 고르거나 끌어다 놓은 것에서 파일과 그 폴더 길을 읽는다. */
export type TPicked = { file: File; /** 올리는 폴더 안의 길. 파일만 골랐으면 빈 배열 */ path: string[] };

/** 컴퓨터가 폴더마다 남기는 파일. 폴더째 올릴 때만 뺀다. */
const JUNK = /^(\.DS_Store|Thumbs\.db|desktop\.ini|~\$.*|\._.*)$/i;
const isJunk = ({ file, path }: TPicked) => path.length > 0 && JUNK.test(file.name);

const entriesIn = async (folder: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> => {
  const reader = folder.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    // 한 번에 100개씩만 준다. 빈 답이 올 때까지 부른다.
    const some = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (!some.length) return all;
    all.push(...some);
  }
};

/** max를 넘으면 더 읽지 않는다. 드라이브 전체를 놓아도 브라우저가 멈추지 않는다. */
const walk = async (entry: FileSystemEntry, path: string[], into: TPicked[], max: number): Promise<void> => {
  if (into.length > max) return;
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      (entry as FileSystemFileEntry).file(resolve, reject);
    });
    if (!isJunk({ file, path })) into.push({ file, path });
    return;
  }
  for (const child of await entriesIn(entry as FileSystemDirectoryEntry)) await walk(child, [...path, entry.name], into, max);
};

/** 놓은 순간에만 읽을 수 있어, 부르자마자 항목을 모두 꺼낸 다음 기다린다. */
export const droppedFiles = async (data: DataTransfer, max: number): Promise<TPicked[]> => {
  const items = Array.from(data.items ?? []).filter(({ kind }) => kind === "file");
  const entries = items.map((item) => item.webkitGetAsEntry?.() ?? null);
  if (!entries.some((entry) => entry?.isDirectory)) return Array.from(data.files).map((file) => ({ file, path: [] }));
  const picked: TPicked[] = [];
  for (const entry of entries) if (entry) await walk(entry, [], picked, max);
  return picked;
};

/** 「폴더 업로드」로 고른 것. 길은 「폴더/안/파일」로 온다. */
export const folderFiles = (files: File[]): TPicked[] =>
  files.map((file) => ({ file, path: file.webkitRelativePath.split("/").slice(0, -1) })).filter((picked) => !isJunk(picked));
