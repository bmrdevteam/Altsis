import { openInNewTab } from "./openInNewTab";

describe("openInNewTab", () => {
  const original = window.open;
  afterEach(() => {
    window.open = original;
  });

  it("opens a blank tab at once and moves it when the address arrives", async () => {
    const tab = { location: { href: "" }, close: jest.fn() };
    const open = jest.fn().mockReturnValue(tab);
    window.open = open as unknown as typeof window.open;
    let resolve: (url: string) => void = () => undefined;
    const done = openInNewTab(() => new Promise<string>((r) => (resolve = r)));
    expect(open).toHaveBeenCalledWith("", "_blank");
    resolve("https://files.example/a.pdf");
    await done;
    expect(tab.location.href).toBe("https://files.example/a.pdf");
    expect(tab.close).not.toHaveBeenCalled();
  });

  it("closes the blank tab and rethrows when the address is refused", async () => {
    const tab = { location: { href: "" }, close: jest.fn() };
    window.open = jest
      .fn()
      .mockReturnValue(tab) as unknown as typeof window.open;
    await expect(
      openInNewTab(() => Promise.reject(new Error("PERMISSION_DENIED"))),
    ).rejects.toThrow("PERMISSION_DENIED");
    expect(tab.close).toHaveBeenCalled();
  });

  it("falls back to opening the address when the blank tab was blocked", async () => {
    const open = jest.fn().mockReturnValue(null);
    window.open = open as unknown as typeof window.open;
    await openInNewTab(async () => "https://files.example/a.pdf");
    expect(open).toHaveBeenLastCalledWith(
      "https://files.example/a.pdf",
      "_blank",
    );
  });
});
