/*
 * Pure structural-contract logic for JSON Contract Inferencer.
 * No DOM, no I/O. Exported for Node and attached to window.ContractLogic.
 */
(function (root) {
  "use strict";

  var CONTRACT_VERSION = 1;

  function typeOf(value) {
    if (value === null) return "null";
    if (Array.isArray(value)) return "array";
    return typeof value; // string, number, boolean, object, undefined
  }

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  // Merge a value's shape into an accumulating node.
  function mergeNode(node, value) {
    var t = typeOf(value);
    if (node.types.indexOf(t) === -1) node.types.push(t);
    node.count += 1;
    if (t === "null") node.nullCount += 1;

    if (t === "object") {
      if (!node.children) node.children = {};
      var keys = Object.keys(value);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!node.children[k]) {
          node.children[k] = { types: [], count: 0, nullCount: 0, present: 0, children: null, items: null };
        }
        node.children[k].present += 1;
        mergeNode(node.children[k], value[k]);
      }
    } else if (t === "array") {
      if (!node.items) node.items = { types: [], count: 0, nullCount: 0, present: 0, children: null, items: null };
      for (var j = 0; j < value.length; j++) {
        mergeNode(node.items, value[j]);
      }
    }
    return node;
  }

  function newNode() {
    return { types: [], count: 0, nullCount: 0, present: 0, children: null, items: null };
  }

  // Build a contract from an array of parsed example values.
  function inferContract(examples) {
    if (!Array.isArray(examples) || examples.length === 0) {
      throw new Error("At least one example is required");
    }
    var rootNode = newNode();
    for (var i = 0; i < examples.length; i++) {
      mergeNode(rootNode, examples[i]);
    }
    return {
      version: CONTRACT_VERSION,
      exampleCount: examples.length,
      root: finalizeNode(rootNode, examples.length)
    };
  }

  function finalizeNode(node, total) {
    var out = {
      types: node.types.slice().sort(),
      nullable: node.nullCount > 0,
      confidence: total > 0 ? round2(node.count / total) : 0
    };
    if (node.children) {
      out.kind = "object";
      out.fields = {};
      var keys = Object.keys(node.children).sort();
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var child = node.children[k];
        var f = finalizeNode(child, total);
        f.required = child.present === total;
        f.presentCount = child.present;
        f.presenceConfidence = total > 0 ? round2(child.present / total) : 0;
        out.fields[k] = f;
      }
    } else if (node.items) {
      out.kind = "array";
      out.items = finalizeNode(node.items, node.items.count);
    } else {
      out.kind = "scalar";
    }
    return out;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  // Validate a contract object's basic shape (for import).
  function validateContract(contract) {
    if (!isPlainObject(contract)) return "Contract must be a JSON object";
    if (contract.version !== CONTRACT_VERSION) return "Unsupported contract version: " + contract.version;
    if (!isPlainObject(contract.root)) return "Contract is missing root";
    if (!Array.isArray(contract.root.types)) return "Contract root is missing types";
    return null;
  }

  // Check a candidate value against a contract; returns flat array of violation strings.
  function checkValue(contract, candidate) {
    var violations = [];
    if (!contract || !contract.root) {
      violations.push("Contract is invalid");
      return violations;
    }
    walk(contract.root, candidate, "$", violations);
    return violations;
  }

  function walk(node, value, path, violations) {
    var t = typeOf(value);
    var allowed = node.types || [];
    var typeOk = allowed.indexOf(t) !== -1;
    if (!typeOk) {
      violations.push("type-change " + path + ": expected " + allowed.join("|") + ", got " + t);
      return;
    }
    if (t === "object") {
      var fields = node.fields || {};
      var keys = Object.keys(value);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!fields[k]) {
          violations.push("unexpected-key " + path + "." + k);
        }
      }
      var fieldNames = Object.keys(fields);
      for (var j = 0; j < fieldNames.length; j++) {
        var name = fieldNames[j];
        var f = fields[name];
        var childPath = path + "." + name;
        if (!Object.prototype.hasOwnProperty.call(value, name)) {
          if (f.required) {
            violations.push("missing-required " + childPath);
          }
          continue;
        }
        walk(f, value[name], childPath, violations);
      }
    } else if (t === "array") {
      if (node.items) {
        for (var a = 0; a < value.length; a++) {
          walk(node.items, value[a], path + "[" + a + "]", violations);
        }
      }
    }
  }

  // Split a raw textarea into example blocks on lines containing only ---.
  function splitExamples(text) {
    if (typeof text !== "string") return [];
    var parts = text.split(/^\s*---\s*$/m);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (p.length > 0) out.push(p);
    }
    return out;
  }

  // Parse example blocks into values; throws with a helpful message on bad JSON.
  function parseExamples(text) {
    var blocks = splitExamples(text);
    if (blocks.length === 0) throw new Error("No JSON examples found");
    var values = [];
    for (var i = 0; i < blocks.length; i++) {
      try {
        values.push(JSON.parse(blocks[i]));
      } catch (e) {
        throw new Error("Example " + (i + 1) + " is not valid JSON: " + e.message);
      }
    }
    return values;
  }

  var api = {
    CONTRACT_VERSION: CONTRACT_VERSION,
    typeOf: typeOf,
    inferContract: inferContract,
    validateContract: validateContract,
    checkValue: checkValue,
    splitExamples: splitExamples,
    parseExamples: parseExamples
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ContractLogic = api;
  }
})(typeof window !== "undefined" ? window : null);
