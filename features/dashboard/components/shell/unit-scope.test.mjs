import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveUnitScope } from "./unit-scope.mjs";

const faith = { id: 7, name: "Faith Mediplex Campus" };
const legacy = { id: 9, name: "Legacy Campus" };
test("one assigned unit is selected", () => assert.equal(resolveUnitScope([faith], null, null)?.id, 7));
test("multiple assigned units honor a verified selection", () => assert.equal(resolveUnitScope([faith, legacy], "9", "unit:7")?.id, 9));
test("stale URL and stored IDs fall back to an assigned unit", () => assert.equal(resolveUnitScope([faith, legacy], "100", "unit:88")?.id, 7));
test("empty assignment has no selected unit", () => assert.equal(resolveUnitScope([], "7", "unit:7"), null));
test("a failed dashboard request cannot produce a scope", () => assert.equal(resolveUnitScope([], null, null), null));
