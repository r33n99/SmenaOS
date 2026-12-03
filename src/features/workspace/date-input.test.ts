import {expect,it} from "vitest";
import {dateToText,textToDate,addDays} from "./date-input";
it("accepts real calendar dates and rejects overflow",()=>{expect(textToDate("29.02.2024")).toBe("2024-02-29");expect(textToDate("29.02.2025")).toBe("");expect(textToDate("31.04.2026")).toBe("");expect(textToDate("22/10/2026")).toBe("");expect(dateToText("2026-10-22")).toBe("22.10.2026");});
it("moves calendar days across month and year boundaries",()=>{expect(addDays("2026-01-01",-1)).toBe("2025-12-31");expect(addDays("2024-02-28",1)).toBe("2024-02-29");});
