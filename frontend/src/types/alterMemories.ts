/** Alter 기억. 본인 것만 보고 고치고 지운다. */
export type TAlterMemoryKind = "preference" | "context";

export type TAlterMemory = {
  _id: string;
  kind: TAlterMemoryKind;
  content: string;
  source: "user" | "confirmed";
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string;
};
