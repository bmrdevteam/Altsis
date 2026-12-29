import { avatarFallback, avatarInitials, avatarTint, profileSrc } from "./avatarFallback";

describe("avatarInitials", () => {
  it("세 글자 한글 이름은 성을 뺀 두 글자", () => {
    expect(avatarInitials("구본길")).toBe("본길");
    expect(avatarInitials("조형일")).toBe("형일");
  });

  it("두 글자 이하 한글 이름은 그대로", () => {
    expect(avatarInitials("나래")).toBe("나래");
  });

  it("네 글자 한글 이름은 뒤 두 글자", () => {
    expect(avatarInitials("남궁민수")).toBe("민수");
  });

  it("영문은 두 낱말의 첫 글자, 한 낱말은 앞 두 글자", () => {
    expect(avatarInitials("jane doe")).toBe("JD");
    expect(avatarInitials("admin")).toBe("Ad");
  });

  it("이름이 없으면 물음표", () => {
    expect(avatarInitials("  ")).toBe("?");
    expect(avatarInitials(undefined)).toBe("?");
  });
});

describe("avatarFallback", () => {
  it("같은 사람은 늘 같은 색", () => {
    expect(avatarTint("user-1")).toEqual(avatarTint("user-1"));
  });

  it("이름 두 글자를 담은 SVG 주소를 만든다", () => {
    const src = avatarFallback("구본길", "user-1");
    expect(src.startsWith("data:image/svg+xml")).toBe(true);
    expect(decodeURIComponent(src)).toContain(">본길</text>");
  });

  it("글자 속 꺾쇠는 이스케이프한다", () => {
    expect(decodeURIComponent(avatarFallback("<b> x"))).toContain("&lt;X");
  });

  it("올린 사진이 있으면 사진을 쓴다", () => {
    expect(profileSrc("https://x/p.png", "구본길")).toBe("https://x/p.png");
    expect(profileSrc("", "구본길")).toBe(avatarFallback("구본길"));
  });
});
