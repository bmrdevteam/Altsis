import { mergeComposeText } from "./composeRequest";

describe("입력칸 채우기 부탁", () => {
  it("빈 입력칸은 부탁받은 글로 채우고, 쓰던 글이 있으면 줄을 바꿔 붙인다", () => {
    expect(mergeComposeText("", "고칠 점: ")).toBe("고칠 점: ");
    expect(mergeComposeText("  ", "고칠 점: ")).toBe("고칠 점: ");
    expect(mergeComposeText("속도", "고칠 점: ")).toBe("속도\n고칠 점: ");
  });

  it("같은 글을 두 번 붙이지 않는다", () => {
    expect(mergeComposeText("고칠 점: ", "고칠 점: ")).toBe("고칠 점: ");
  });
});
