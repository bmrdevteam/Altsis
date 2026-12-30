import { appTrial } from "../appTrial.js";

const page = (code, body = "") => `<!DOCTYPE html><html><body>${body}<script>${code}</script></body></html>`;

test("여는 순간, 그리는 중, 첫 단추를 누른 뒤의 오류를 줄과 함께 알린다", async () => {
  expect(await appTrial(page("let b;\nb[0].x;"))).toContain("오류가 난 줄: b[0].x;");
  expect(await appTrial(page("requestAnimationFrame(() => {\n  none();\n});"))).toContain("첫 화면을 그리는 중");
  expect(await appTrial(page('document.getElementById("go").onclick = () => none();', '<button id="go">시작</button>'))).toContain("「go」 단추");
});

test("가려진 단추는 누르지 않는다", async () => {
  const code = 'document.getElementById("next").onclick = () => none();';
  expect(await appTrial(page(code, '<div class="card hidden"><p>끝<br></p><button id="next">다음</button></div>'))).toBe("");
});

test("목록·저장소·라이브러리·아이디 이름을 쓰는 멀쩡한 앱은 지나간다", async () => {
  const select = 'const B = [["창", 50]]; const s = document.getElementById("s"); B.forEach((b, i) => { const o = document.createElement("option"); o.value = i; s.appendChild(o); }); B[s.value][1].toFixed();';
  expect(await appTrial(page(select, '<select id="s"></select>'))).toBe("");
  expect(await appTrial(page('const s = document.getElementById("s"); s.innerHTML = `<option value="a">가</option>`; ({ a: [1] })[s.value].map(String);', '<select id="s"></select>'))).toBe("");
  expect(await appTrial(page('localStorage.setItem("a", 1); new Chart(document.getElementById("c").getContext("2d"), {}); go.textContent = localStorage.getItem("a");', '<b id="go"></b>'))).toBe("");
  expect(await appTrial("<p>글</p>")).toBe("");
});

test("실행기가 바쁘거나 오래 걸리면 막지 않는다", async () => {
  expect(await appTrial(page("none();"), async () => ({ output: "", error: "BUSY" }))).toBe("");
});
