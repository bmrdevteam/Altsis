import { planArchiveSave } from "../lib/archiveWrite.js";

// #2677: 「1번째 줄은 시간만 3으로 고치고, 새 줄 하나를 더해」가 1번째 줄을 새 줄 값으로 덮으려 했다.
const counsel = { label: "상담기록", dataType: "array", fields: [{ label: "날짜", type: "input" }, { label: "내용", type: "input" }], authTeacher: "viewAndEditStudents" };
const career = { label: "진로", dataType: "object", fields: [{ label: "희망 직업", type: "input" }], authTeacher: "viewAndEditStudents" };
const row = (id, name, data) => ({ _id: `r${id}`, user: `u${id}`, studentId: `s${id}`, studentName: name, data });
const rows = [row("1", "김하늘", [{ 날짜: "12-16", 내용: "수업에 적극적으로 참여함" }]), row("2", "이바다", [{ 날짜: "12-01", 내용: "가" }, { 날짜: "12-02", 내용: "나" }])];

test("고칠 줄과 새 줄이 섞인 요청: 번호 없는 칸은 새 줄, 번호 없이 섞이면 되묻기, 같은 칸 두 값은 알림", () => {
    // 「1번째 줄은 고치고 새 줄 하나 더해」(#2677): 같은 학생 칸에 줄 번호가 있으면 번호 없는 칸은 새 줄이다(1번째 줄로 짐작하지 않음).
    const mixed = planArchiveSave({ item: counsel, rows, overwrite: true, entries: [{ student: "김하늘", field: "내용", value: "고침", row: 1 }, { student: "김하늘", field: "날짜", value: "12-23" }, { student: "김하늘", field: "내용", value: "새 줄" }] });
    expect(mixed.changes.filter((one) => one.row === 1).map((one) => one.value)).toEqual(["고침"]);
    expect(mixed.changes.filter((one) => !one.row).map((one) => one.value)).toEqual(["12-23", "새 줄"]);
    const mixedMany = planArchiveSave({ item: counsel, rows, overwrite: true, entries: [{ student: "이바다", field: "내용", value: "다", row: 2 }, { student: "이바다", field: "내용", value: "라" }] });
    expect(mixedMany.issues).toEqual([]);
    // 번호 없이 고칠 칸과 새 줄 칸을 섞으면(같은 칸이 두 번) 1번째 줄로 짐작해 새 줄 값으로 덮지 않고 되묻는다.
    const noRows = planArchiveSave({ item: counsel, rows, overwrite: true, entries: [{ student: "김하늘", field: "내용", value: "고침" }, { student: "김하늘", field: "날짜", value: "12-23" }, { student: "김하늘", field: "내용", value: "새 줄" }] });
    expect(noRows.changes).toEqual([]);
    expect(noRows.issues.map((one) => one.code)).toEqual(["MIXED_ROWS"]);
    // 같은 칸에 다른 값이 또 오면 말없이 버리지 않는다.
    const twice = planArchiveSave({ item: career, rows: [row("1", "김하늘", {})], entries: [{ student: "김하늘", field: "희망 직업", value: "의사" }, { student: "김하늘", field: "희망 직업", value: "교사" }] });
    expect(twice.issues.map((one) => one.code)).toEqual(["DUPLICATE_FIELD"]);
});
