import { fireEvent, render, screen } from "@testing-library/react";
import ChartPanel from "../layout/sidebar/panels/ChartPanel";
import { createDefaultChartData } from "../functions/chartData";
import { typingProps } from "./typingStep";
import { contentFingerprint } from "./saveActions";
import useEditorStore from "./useEditorStore";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}), ALERT_ERROR: jest.fn() }));
jest.mock("../functions/useDataSourceCatalog", () => ({
  useDataSourceCatalog: () => ({ schools: [], archiveData: [], evaluationData: [] }),
  listDataSources: () => [],
}));

const store = () => useEditorStore.getState();
const chart = () => store().blocks[0].data as any;
const typeIn = (input: HTMLElement, text: string) => {
  for (let n = 1; n <= text.length; n++) fireEvent.change(input, { target: { value: text.slice(0, n) } });
};

const open = () => {
  const blocks = [{ id: "c", type: "chart" as const, data: { ...createDefaultChartData(), title: "" } }];
  const first = contentFingerprint("양식", blocks as any);
  useEditorStore.setState({ title: "양식", blocks: blocks as any, selectedBlockId: "c", history: [first], future: [], savedFingerprint: first, isDirty: false });
  render(
    <div {...typingProps}>
      <ChartPanel />
    </div>
  );
};

const titleInput = () => screen.getAllByRole("textbox")[0];

test("제목을 이어 쓰면 되돌리기 한 번에 모두 돌아가고, 다시 실행하면 모두 돌아온다", () => {
  open();
  typeIn(titleInput(), "학기 성적");
  expect(chart().title).toBe("학기 성적");
  store().undo();
  expect(chart().title).toBe("");
  store().redo();
  expect(chart().title).toBe("학기 성적");
});

test("칸을 떠났다 돌아와 쓴 것과 다른 것을 누른 것은 따로 돌아간다", () => {
  open();
  typeIn(titleInput(), "가나");
  fireEvent.click(screen.getByRole("radio", { name: "꺾은선" }));
  typeIn(titleInput(), "가나다라");
  fireEvent.blur(titleInput());
  fireEvent.change(titleInput(), { target: { value: "가나다라마" } });
  store().undo();
  expect(chart().title).toBe("가나다라");
  store().undo();
  expect(chart()).toMatchObject({ title: "가나", chartType: "line" });
  store().undo();
  expect(chart()).toMatchObject({ title: "가나", chartType: "bar" });
  store().undo();
  expect(chart().title).toBe("");
});

test("되돌린 뒤 같은 칸에 쓰면 새 걸음이고, 다 지우면 걸음이 남지 않는다", () => {
  open();
  typeIn(titleInput(), "가나");
  store().undo();
  typeIn(titleInput(), "다");
  expect(store().future).toHaveLength(0);
  store().undo();
  expect(chart().title).toBe("");
  typeIn(titleInput(), "라");
  fireEvent.change(titleInput(), { target: { value: "" } });
  expect(store().history).toHaveLength(1);
  expect(store().isDirty).toBe(false);
});
