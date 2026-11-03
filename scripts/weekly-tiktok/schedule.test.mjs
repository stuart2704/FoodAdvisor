import test from "node:test";
import assert from "node:assert/strict";
import { scheduledRunDue, weeklyEdition } from "./schedule.mjs";

test("one weekly run at 9am UK time across daylight saving", () => {
  for (const d of ["2026-11-09T09:07:00Z", "2027-06-07T08:35:00Z"])
    assert.equal(scheduledRunDue(new Date(d)), true, d);
  for (const d of ["2026-11-09T08:07:00Z", "2027-06-07T09:07:00Z", "2026-11-10T09:00:00Z"])
    assert.equal(scheduledRunDue(new Date(d)), false, d);
});

test("all dates in a UK week have the same edition including year boundaries", () => {
  assert.equal(weeklyEdition(new Date("2026-11-03T12:00:00Z")), "2026-11-02");
  assert.equal(weeklyEdition(new Date("2027-01-01T12:00:00Z")), "2026-12-28");
  assert.equal(weeklyEdition(new Date("2027-06-06T23:30:00Z")), "2027-06-07");
});
