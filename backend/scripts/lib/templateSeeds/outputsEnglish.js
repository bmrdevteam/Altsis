/** 영어 활동 템플릿의 출력 양식. 규칙은 outputs.js와 같다. */
import { gap, heading, rows, sign, stamps, titled, whole } from "./outputParts.js";

const FAMILY = [gap, sign("Parent or guardian: {Parent or guardian name} {Parent or guardian signature}"), sign("Date: {@submittedAt}")];
const school = (title) => [titled(title), rows(["School", "{@school}", "Date", "{@submittedAt}"])];

export const ENGLISH_OUTPUTS = Object.freeze({
  "activity-en-absence.json": [
    ...school("Absence Note"),
    rows(["Student", undefined, "Grade", "{Student@class}"], ["Type", "{Type[]}"], ["Date of absence", "{Date}", "Time"], ["Pick-up person", "{Who will pick up the student}"], ["Reason", "{Reason[]}"], "Details", ["Attached", "{Doctor's note or document}"], ["Office use", "{Attendance code[]}"]),
    ...FAMILY,
  ],
  "activity-en-field-trip.json": [
    ...school("Field Trip Permission"),
    heading("Trip details"),
    whole("Trip details"),
    heading("Student"),
    rows(["Student", undefined, "Grade", "{Student@class}"], ["Permission", "{Permission[]}"], ["Emergency", "{Emergency contact name and phone}"], ["Health needs", "{Allergies, medication or health needs}"], ["Medical care", "{Staff may get emergency medical care if I cannot be reached}", "Chaperone", "{Can you chaperone}"]),
    ...FAMILY,
  ],
  "activity-en-health.json": [
    ...school("Health and Emergency Information"),
    rows(["Student", undefined, "Grade", "{Student@class}"], ["First contact", "{First contact (name, relationship, phone)}"], ["Second contact", "{Second contact (name, relationship, phone)}"], ["Pick-up", "{People allowed to pick up the student}"]),
    heading("Health"),
    rows(["Condition", "{Any health condition or allergy[]}"], ["What to do", "{Condition, signs to watch for and what to do}"], ["Medication", "{Medication taken at school}"], ["Doctor", "{Doctor and phone}"]),
    ...FAMILY,
  ],
  "activity-en-media-technology.json": [
    ...school("Media and Technology Agreement"),
    rows(["Student", undefined, "Grade", "{Student@class}"], ["Photos, videos", "{Photos and videos on school channels[]}"]),
    heading("Device rules"),
    whole("Device rules"),
    rows(["Read together", "{We have read the device rules together}"]),
    gap,
    sign("Student: {Student signature}"),
    ...FAMILY.slice(1),
  ],
  "activity-en-medication.json": [
    ...school("Medication Authorization"),
    rows(["Student", undefined, "Grade", "{Student@class}"], "Medication", ["Dose", "{Dose and how it is given}"], ["When", "{When to give it[]}"], ["Signs", "{Signs that it is needed}"], ["Dates", "{First and last day}"], ["Side effects", "{Side effects and allergies}"], ["Attached", "{Prescription label or doctor's order}"]),
    heading("Health office"),
    rows(["Review", "{Nurse review[]}"], "Log"),
    ...FAMILY,
  ],
  "activity-en-incident.json": [
    stamps("Review"),
    titled("Incident Report"),
    rows(["School", "{@school}", "Reported by", "{@submitter}"], ["Date", undefined, "Time"], ["Location", undefined, "Witnesses"], ["Type", "{Type[]}"], ["People", "{People involved}"], ["What happened", "{What happened, in order}"], ["Injury", "{Injury and body part}"], ["First response", "{First response[]}"], ["Family", "{Family contacted[]}"], ["Attached", "{Photos}"], "Follow-up"),
    gap,
    sign("Reported by: {@submitter}"),
    sign("Date: {@submittedAt}"),
  ],
  "activity-en-reimbursement.json": [
    stamps("Approval"),
    titled("Expense Reimbursement"),
    rows(["School", "{@school}", "Requested by", "{@submitter}"], "Purpose", ["Purchased", "{Purchase date}", "Vendor"], ["Category", undefined, "Total", "${Total ($)}"], ["Pre-approved", "{Approved before purchase[]}"], ["Reason", "{Why it could not wait}"], ["Attached", "{Receipts}"], ["Payment", "{Payment[]}"]),
    gap,
    sign("Signed: {@submitter}"),
    sign("Date: {@submittedAt}"),
  ],
  "activity-en-staff-leave.json": [
    stamps("Approval"),
    titled("Staff Leave Request"),
    rows(["School", "{@school}", "Requested by", "{@submitter}"], ["Leave type", "{Leave type[]}"], "Dates", ["Length", undefined, "Substitute", "{Substitute needed}"], ["Classes", "{Classes to cover and where plans are}"], "Notes", ["Attached", "{Documents}"], ["Covered by", "{Substitute}"]),
    gap,
    sign("Signed: {@submitter}"),
    sign("Date: {@submittedAt}"),
  ],
  "activity-en-support-referral.json": [
    stamps("Review"),
    titled("Student Support Referral"),
    rows(["Student", undefined, "Grade", "{Student@class}"], ["Referred by", "{@submitter}"], ["Concern", "{Area of concern[]}"], ["Observed", "{What you have seen, with dates}"], ["Strengths", "{Student strengths}"], ["Tried so far", "{What you have tried and what happened}"], ["Family", "{Family contacted[]}"], ["Status", "{Status[]}"], "Next steps"),
    gap,
    sign("Signed: {@submitter}"),
    sign("Date: {@submittedAt}"),
  ],
});
