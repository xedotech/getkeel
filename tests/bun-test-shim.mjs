import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

export { afterEach, describe, test };

function containsItem(haystack, needle) {
  if (typeof haystack === "string") {
    return haystack.includes(String(needle));
  }
  if (Array.isArray(haystack)) {
    return haystack.includes(needle);
  }
  return false;
}

export function expect(actual) {
  return {
    toBe(expected) {
      assert.strictEqual(actual, expected);
    },
    toBeNull() {
      assert.strictEqual(actual, null);
    },
    toBeUndefined() {
      assert.strictEqual(actual, undefined);
    },
    toBeDefined() {
      assert.notStrictEqual(actual, undefined);
    },
    toBeTruthy() {
      assert.ok(actual);
    },
    toBeFalsy() {
      assert.ok(!actual);
    },
    toEqual(expected) {
      assert.deepStrictEqual(actual, expected);
    },
    toHaveLength(expectedLength) {
      assert.ok(actual != null && typeof actual.length === "number", "Expected value with length");
      assert.strictEqual(actual.length, expectedLength);
    },
    toContain(expected) {
      assert.ok(
        containsItem(actual, expected),
        `Expected ${JSON.stringify(actual)} to contain ${JSON.stringify(expected)}`,
      );
    },
    toMatch(pattern) {
      const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern);
      assert.match(String(actual), regex);
    },
    not: {
      toContain(expected) {
        assert.ok(
          !containsItem(actual, expected),
          `Expected ${JSON.stringify(actual)} not to contain ${JSON.stringify(expected)}`,
        );
      },
      toMatch(pattern) {
        const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern);
        assert.doesNotMatch(String(actual), regex);
      },
    },
    rejects: {
      async toThrow(expected) {
        await assert.rejects(Promise.resolve(actual), expected);
      },
    },
  };
}
