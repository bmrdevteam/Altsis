import { createRunView } from "./runView";

const snapshot = (conversationId: string | null = "c1") => ({
  conversationId,
  title: "3d 테트리스 만들어줘",
  messages: ["질문"],
  steps: ["설정 확인 중"],
  skill: "agent",
  previewUrls: [] as string[],
});

describe("runView", () => {
  test("붙어 있으면 화면에 바로 쓴다", () => {
    const view = createRunView<string, string, string>();
    let shown = ["질문"];
    view.messages(
      (prev) => [...prev, "답"],
      (u) => (shown = u(shown)),
    );
    expect(shown).toEqual(["질문", "답"]);
    expect(view.isDetached()).toBe(false);
  });

  test("다른 대화를 열면 화면 대신 보관함에 쌓고, 돌아오면 되돌린다", () => {
    const view = createRunView<string, string, string>();
    let shown = ["다른 대화"];
    view.detach(snapshot());
    view.steps(
      (prev) => [...prev, "코드 작성 중"],
      () => {
        throw new Error("화면에 쓰면 안 된다");
      },
    );
    view.messages(
      (prev) => [...prev, "답"],
      (u) => (shown = u(shown)),
    );
    expect(shown).toEqual(["다른 대화"]);
    expect(view.owns("c1")).toBe(true);
    expect(view.owns("c2")).toBe(false);
    const back = view.reattach();
    expect(back?.messages).toEqual(["질문", "답"]);
    expect(back?.steps).toEqual(["설정 확인 중", "코드 작성 중"]);
    expect(view.isDetached()).toBe(false);
  });

  test("새 대화로 시작한 턴은 서버가 알려 준 id로 찾는다", () => {
    const view = createRunView<string, string, string>();
    view.detach(snapshot(null));
    expect(view.owns("c9")).toBe(false);
    const applied = view.conversation("c9", () => {
      throw new Error("떨어져 있으면 화면 대화 id를 바꾸지 않는다");
    });
    expect(applied).toBe(false);
    expect(view.owns("c9")).toBe(true);
  });

  test("이미 떨어져 있으면 두 번째 detach가 보관함을 덮지 않는다", () => {
    const view = createRunView<string, string, string>();
    view.detach(snapshot("c1"));
    view.detach(snapshot("c2"));
    expect(view.owns("c1")).toBe(true);
  });

  test("떨어진 채 끝나면 보관함을 돌려주고 비운다", () => {
    const view = createRunView<string, string, string>();
    expect(view.end()).toBeNull();
    view.detach(snapshot());
    expect(view.end()?.conversationId).toBe("c1");
    expect(view.isDetached()).toBe(false);
    expect(view.owns("")).toBe(false);
  });
});
