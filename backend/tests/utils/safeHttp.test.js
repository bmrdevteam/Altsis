import { checkPublicHttpsUrl, isPublicAddress, publicLookup, safeHttpsPost } from "../../src/utils/safeHttp.js";

describe("safeHttp", () => {
  test("공개 주소만 통과한다", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) expect(isPublicAddress(ip)).toBe(true);
    for (const ip of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "192.168.0.10",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "::1",
      "::",
      "fc00::1",
      "fd12::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
      "::7f00:1",
      "::127.0.0.1",
      "2002:7f00:1::1",
      "2001:0:4136:e378::1",
      "not-an-ip",
    ]) {
      expect(isPublicAddress(ip)).toBe(false);
    }
  });

  test("https 공개 주소만 저장한다", () => {
    expect(checkPublicHttpsUrl("https://mcp.example.com/mcp").url.toString()).toBe("https://mcp.example.com/mcp");
    expect(checkPublicHttpsUrl("http://mcp.example.com/mcp").error).toContain("https");
    expect(checkPublicHttpsUrl("https://user:pw@mcp.example.com").error).toContain("계정");
    expect(checkPublicHttpsUrl("https://127.0.0.1/mcp").error).toContain("내부망");
    expect(checkPublicHttpsUrl("https://[::1]/mcp").error).toContain("내부망");
    expect(checkPublicHttpsUrl("https://localhost/mcp").error).toContain("내부망");
    expect(checkPublicHttpsUrl("https://db.internal/mcp").error).toContain("내부망");
    expect(checkPublicHttpsUrl("nope").error).toBeTruthy();
  });

  test("DNS가 내부 주소를 주면 연결하지 않는다(여러 주소 중 하나라도)", (done) => {
    const resolve = (host, opts, cb) =>
      cb(null, [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ]);
    publicLookup(resolve)("x.example.com", {}, (err) => {
      expect(err.code).toBe("BLOCKED_ADDRESS");
      done();
    });
  });

  test("공개 주소면 첫 주소로 연결한다", (done) => {
    const resolve = (host, opts, cb) => cb(null, [{ address: "93.184.216.34", family: 4 }]);
    publicLookup(resolve)("x.example.com", {}, (err, address, family) => {
      expect(err).toBeNull();
      expect(address).toBe("93.184.216.34");
      expect(family).toBe(4);
      done();
    });
  });

  test("내부 주소로 가는 요청은 보내기 전에 막는다", async () => {
    await expect(safeHttpsPost("https://127.0.0.1/x", { body: "{}" })).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
    const resolve = (host, opts, cb) => cb(null, [{ address: "127.0.0.1", family: 4 }]);
    await expect(safeHttpsPost("https://rebind.example.com/x", { body: "{}", resolve })).rejects.toMatchObject({
      code: "BLOCKED_ADDRESS",
    });
  });
});
