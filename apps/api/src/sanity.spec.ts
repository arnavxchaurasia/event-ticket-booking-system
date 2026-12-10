import { describe, it, expect } from "vitest";

describe("unit harness", () => {
  it("runs unit tests without a database", () => {
    expect(1 + 1).toBe(2);
  });
});
