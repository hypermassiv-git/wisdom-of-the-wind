import { describe, expect, it } from "vitest";
import { usd } from "@/lib/format";

describe("usd", () => {
  it("uses a true minus sign for negatives", () => {
    expect(usd(-1234)).toBe("−$1,234");
    expect(usd(1234)).toBe("$1,234");
  });

  it("never shows a minus on an amount that rounds to zero", () => {
    expect(usd(-0.2)).toBe("$0");
  });
});
