import { Schema } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import {
  collectInlineImageSrcs,
  dataUrlToFile,
  isInlineImageSrc,
  pastedImageFiles,
  resetInlineImageUploadCache,
  uploadInlineImages,
} from "./inlineImageUpload";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "inline*" },
    text: { group: "inline" },
    image: {
      group: "inline",
      inline: true,
      attrs: { src: { default: "" }, width: { default: null } },
    },
  },
});

const docWith = (...srcs: string[]) =>
  schema.node("doc", null, [
    schema.node(
      "paragraph",
      null,
      srcs.map((src) => schema.node("image", { src, width: 120 }))
    ),
  ]);

/** 실제 TipTap Editor 대신 state/view.dispatch 만 흉내 */
const fakeEditor = (doc: ReturnType<typeof docWith>) => {
  const ed = {
    isDestroyed: false,
    state: EditorState.create({ schema, doc }),
    view: {
      dispatch: (tr: any) => {
        ed.state = ed.state.apply(tr);
      },
    },
  };
  return ed;
};

const srcsOf = (doc: any): string[] => {
  const out: string[] = [];
  doc.descendants((n: any) => {
    if (n.type.name === "image") out.push(n.attrs.src);
  });
  return out;
};

const clipboard = (types: Record<string, string>, files: File[]) =>
  ({
    files,
    getData: (t: string) => types[t] || "",
  }) as unknown as DataTransfer;

describe("inlineImageUpload", () => {
  beforeEach(() => resetInlineImageUploadCache());

  test("base64 src만 골라 중복 없이 모은다", () => {
    expect(isInlineImageSrc(PNG)).toBe(true);
    expect(isInlineImageSrc("https://x/a.png")).toBe(false);
    expect(collectInlineImageSrcs(docWith(PNG, "https://x/a.png", PNG))).toEqual([PNG]);
  });

  test("dataUrlToFile: png는 파일로, svg·깨진 값은 null", () => {
    const file = dataUrlToFile(PNG)!;
    expect(file.type).toBe("image/png");
    expect(file.name).toBe("pasted-image.png");
    expect(file.size).toBe(70);
    expect(dataUrlToFile("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(dataUrlToFile("data:image/png;base64,")).toBeNull();
  });

  test("이미지 파일만 있는 클립보드만 업로드 대상", () => {
    const img = new File(["x"], "a.png", { type: "image/png" });
    expect(pastedImageFiles(clipboard({}, [img]))).toEqual([img]);
    expect(pastedImageFiles(clipboard({ "text/html": "<img>" }, [img]))).toEqual([]);
    expect(pastedImageFiles(clipboard({ "text/plain": "글" }, [img]))).toEqual([]);
    expect(pastedImageFiles(clipboard({}, [new File(["x"], "a.pdf", { type: "application/pdf" })]))).toEqual([]);
    expect(pastedImageFiles(null)).toEqual([]);
  });

  test("업로드 후 같은 이미지를 모두 URL로 바꾸고 다른 속성은 유지", async () => {
    const ed = fakeEditor(docWith(PNG, "https://x/a.png", PNG));
    const upload = jest.fn(async () => "https://h/api/posts/file/view?key=k");
    expect(await uploadInlineImages(ed, upload)).toBe(1);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(srcsOf(ed.state.doc)).toEqual([
      "https://h/api/posts/file/view?key=k",
      "https://x/a.png",
      "https://h/api/posts/file/view?key=k",
    ]);
    ed.state.doc.descendants((n: any) => {
      if (n.type.name === "image") expect(n.attrs.width).toBe(120);
    });
    expect(collectInlineImageSrcs(ed.state.doc)).toEqual([]);
  });

  test("문서 안에 담는 곳에서는 줄인 그림으로 한 번만 바꾸고, 그대로면 두 번 넣지 않는다", async () => {
    const small = `${PNG}AA`;
    const ed = fakeEditor(docWith(PNG));
    const shrink = jest.fn(async () => small);
    await uploadInlineImages(ed, shrink);
    await uploadInlineImages(ed, shrink);
    expect(shrink).toHaveBeenCalledTimes(1);
    expect(srcsOf(ed.state.doc)).toEqual([small]);
    expect(await uploadInlineImages(fakeEditor(docWith(`${PNG}BB`)), async () => `${PNG}BB`)).toBe(0);
  });

  test("같은 이미지는 다른 편집기에서도 다시 올리지 않고, 실패도 재시도하지 않는다", async () => {
    const upload = jest.fn(async () => "https://h/u");
    await uploadInlineImages(fakeEditor(docWith(PNG)), upload);
    const second = fakeEditor(docWith(PNG));
    await uploadInlineImages(second, upload);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(srcsOf(second.state.doc)).toEqual(["https://h/u"]);

    resetInlineImageUploadCache();
    const failing = jest.fn(async () => null);
    const ed = fakeEditor(docWith(PNG));
    await uploadInlineImages(ed, failing);
    await uploadInlineImages(ed, failing);
    expect(failing).toHaveBeenCalledTimes(1);
    expect(srcsOf(ed.state.doc)).toEqual([PNG]);
  });
});
