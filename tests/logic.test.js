"use strict";

var assert = require("assert");
var L = require("../assets/logic.js");

var checks = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  checks++;
}
function eq(a, b, msg) {
  assert.deepStrictEqual(a, b, msg);
  checks++;
}

// --- typeOf ---
eq(L.typeOf(null), "null", "null type");
eq(L.typeOf([]), "array", "array type");
eq(L.typeOf({}), "object", "object type");
eq(L.typeOf("x"), "string", "string type");
eq(L.typeOf(1), "number", "number type");
eq(L.typeOf(true), "boolean", "boolean type");

// --- splitExamples ---
var blocks = L.splitExamples('{"a":1}\n---\n{"a":2}');
eq(blocks.length, 2, "split into two blocks");
eq(blocks[0], '{"a":1}', "first block trimmed");

// --- parseExamples ---
var parsed = L.parseExamples('{"a":1}\n---\n{"a":2}');
eq(parsed.length, 2, "parsed two examples");
assert.throws(function () { L.parseExamples("not json"); }, /not valid JSON/i, "bad JSON throws");
checks++;

// --- inferContract: required vs optional ---
var contract = L.inferContract([
  { id: 1, name: "a", tags: ["x"], profile: { age: 3, bio: null } },
  { id: 2, tags: [], profile: { age: 4, bio: "hi" } },
  { id: 3, name: null, tags: ["y"], profile: { age: 5, bio: null } }
]);
eq(contract.version, 1, "contract version");
eq(contract.exampleCount, 3, "example count");
ok(contract.root.fields.id.required === true, "id required");
ok(contract.root.fields.name.required === false, "name optional");
ok(contract.root.fields.name.nullable === true, "name nullable");
ok(contract.root.fields.name.presenceConfidence === 0.67, "name presence confidence");
ok(contract.root.fields.tags.required === true, "tags required");
eq(contract.root.fields.tags.kind, "array", "tags is array");
eq(contract.root.fields.tags.items.types, ["string"], "tags items string");
ok(contract.root.fields.profile.fields.age.required === true, "nested age required");
ok(contract.root.fields.profile.fields.bio.nullable === true, "nested bio nullable");
eq(contract.root.fields.profile.fields.bio.types, ["null", "string"], "bio types sorted");

// --- inferContract: type union ---
var unionContract = L.inferContract([{ v: 1 }, { v: "s" }]);
eq(unionContract.root.fields.v.types, ["number", "string"], "union types sorted");
ok(unionContract.root.fields.v.required === true, "union field required");

// --- validateContract ---
eq(L.validateContract(contract), null, "valid contract passes");
ok(typeof L.validateContract({}) === "string", "empty object rejected");
ok(typeof L.validateContract({ version: 99, root: { types: [] } }) === "string", "bad version rejected");

// --- checkValue: clean ---
var clean = L.checkValue(contract, { id: 9, name: "z", tags: ["q"], profile: { age: 1, bio: null } });
eq(clean, [], "clean response has no violations");

// --- checkValue: missing required ---
var missing = L.checkValue(contract, { name: "z", tags: [], profile: { age: 1, bio: null } });
ok(missing.indexOf("missing-required $.id") !== -1, "missing required id reported");

// --- checkValue: type change ---
var typeChange = L.checkValue(contract, { id: "9", tags: [], profile: { age: 1, bio: null } });
ok(typeChange.indexOf("type-change $.id: expected number, got string") !== -1, "type change reported");

// --- checkValue: unexpected key ---
var extra = L.checkValue(contract, { id: 1, tags: [], profile: { age: 1, bio: null }, extra: true });
ok(extra.indexOf("unexpected-key $.extra") !== -1, "unexpected key reported");

// --- checkValue: nested + array item violations ---
var nested = L.checkValue(contract, {
  id: 1,
  tags: ["ok", 5],
  profile: { age: "old", bio: null }
});
ok(nested.indexOf("type-change $.tags[1]: expected string, got number") !== -1, "array item type change reported");
ok(nested.indexOf("type-change $.profile.age: expected number, got string") !== -1, "nested type change reported");

// --- checkValue: nullability ---
var nullOk = L.checkValue(contract, { id: 1, name: null, tags: [], profile: { age: 1, bio: null } });
eq(nullOk, [], "null allowed where observed");

// --- round-trip export/import ---
var roundTrip = JSON.parse(JSON.stringify(contract));
eq(L.validateContract(roundTrip), null, "round-tripped contract valid");
var rtViolations = L.checkValue(roundTrip, { id: 1, tags: [], profile: { age: 1, bio: null } });
eq(rtViolations, [], "round-tripped contract still checks");

console.log("ok - " + checks + " checks passed");
