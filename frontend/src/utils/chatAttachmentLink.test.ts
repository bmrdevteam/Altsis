import { openChatAttachment } from "./chatAttachmentLink";

const open = jest.fn();

beforeEach(() => {
  open.mockClear();
  jest.spyOn(window, "open").mockImplementation(open);
});

afterEach(() => jest.restoreAllMocks());

test.each(["https://files.example.com/a.pdf?X-Amz-Signature=1", "http://localhost:9000/a.pdf"])("웹 주소는 새 탭으로 연다(%s)", (url) => {
  openChatAttachment(url);
  expect(open).toHaveBeenCalledWith(url, "_blank", "noopener,noreferrer");
});

test.each([undefined, "", "javascript:void(0)", " javascript:void(0)", "JavaScript:void(0)", "java\nscript:void(0)", "data:text/html,x", "blob:https://a/1", "/api/x"])(
  "웹 주소가 아니면 열지 않는다(%s)",
  (url) => {
    openChatAttachment(url);
    expect(open).not.toHaveBeenCalled();
  }
);
