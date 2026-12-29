import { searchResultLinks } from "../../src/services/alterSearchLinks.js";

const id = "6b1dcd3a1d00a5b4e41ed198";

describe("검색 결과 바로가기(#1189)", () => {
  it("보드 표에서 id 열을 골랐으면 보드 주소를 붙인다", () => {
    expect(
      searchResultLinks({ sql: "SELECT id, name, post_count FROM boards", columns: [{ key: "id" }, { key: "name" }, { key: "post_count" }], rows: [{ id, name: "Altsis 개발팀", post_count: 27 }] })
    ).toEqual([{ kind: "page", title: "「Altsis 개발팀」 열기", path: `/boards/${id}` }]);
  });

  it("관리자 양식은 /admin/forms/<id>", () => {
    expect(searchResultLinks({ tables: ["admin_forms"], columns: ["id", "title"], rows: [{ id, title: "신청 양식" }] })[0].path).toBe(
      `/admin/forms/${id}`
    );
  });

  it("id 열이 없거나, 화면 있는 표가 둘이거나, id 모양이 아니면 붙이지 않는다", () => {
    expect(searchResultLinks({ tables: ["boards"], columns: ["name"], rows: [{ name: "a" }] })).toEqual([]);
    expect(searchResultLinks({ tables: ["boards", "admin_forms"], columns: ["id"], rows: [{ id }] })).toEqual([]);
    expect(searchResultLinks({ tables: ["posts", "boards"], columns: ["id", "name"], rows: [{ id: "x1", name: "a" }] })).toEqual([]);
  });
});
