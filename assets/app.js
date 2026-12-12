/* UI wiring for JSON Contract Inferencer. No arithmetic here; all logic lives in logic.js. */
(function () {
  "use strict";

  var L = window.ContractLogic;
  var state = { contract: null };

  var $ = function (id) { return document.getElementById(id); };

  var examplesEl = $("examples");
  var inferBtn = $("inferBtn");
  var sampleBtn = $("sampleBtn");
  var inferStatus = $("inferStatus");
  var contractView = $("contractView");
  var exportBtn = $("exportBtn");
  var copyContractBtn = $("copyContractBtn");
  var contractJson = $("contractJson");
  var importJson = $("importJson");
  var importBtn = $("importBtn");
  var importStatus = $("importStatus");
  var candidateEl = $("candidate");
  var checkBtn = $("checkBtn");
  var copyViolationsBtn = $("copyViolationsBtn");
  var checkStatus = $("checkStatus");
  var violationsEl = $("violations");

  var SAMPLE_EXAMPLES = [
    '{"id": 1, "name": "Ada", "email": "ada@example.com", "tags": ["admin"], "profile": {"age": 36, "bio": null}}',
    '{"id": 2, "name": "Bo", "tags": [], "profile": {"age": 41, "bio": "hi"}}',
    '{"id": 3, "name": null, "email": "c@example.com", "tags": ["user", "beta"], "profile": {"age": 22, "bio": null}}'
  ].join("\n---\n");

  function setStatus(el, msg, kind) {
    el.textContent = msg;
    el.className = "status" + (kind ? " " + kind : "");
  }

  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;";
    });
  }

  function renderContract(contract) {
    if (!contract) {
      contractView.innerHTML = '<p class="muted">No contract yet.</p>';
      return;
    }
    var html = [];
    html.push('<div class="field"><span class="name">$</span> <span class="meta">root &middot; ' +
      esc(contract.root.types.join("|")) + ' &middot; ' + contract.exampleCount + ' example(s)</span></div>');
    renderNode(contract.root, "$", 1, html);
    contractView.innerHTML = html.join("");
  }

  function renderNode(node, path, depth, html) {
    var pad = "padding-left:" + (depth * 14) + "px";
    if (node.kind === "object" && node.fields) {
      var names = Object.keys(node.fields);
      for (var i = 0; i < names.length; i++) {
        var name = names[i];
        var f = node.fields[name];
        var badges = [];
        badges.push('<span class="badge ' + (f.required ? "req" : "opt") + '">' +
          (f.required ? "required" : "optional") + " " + Math.round(f.presenceConfidence * 100) + "%</span>");
        if (f.nullable) badges.push('<span class="badge null">nullable</span>');
        html.push('<div class="field" style="' + pad + '"><span class="name">' + esc(name) + '</span> ' +
          '<span class="meta">' + esc(f.types.join("|")) + ' &middot; conf ' + Math.round(f.confidence * 100) + '%</span>' +
          badges.join("") + '</div>');
        if (f.kind === "object") renderNode(f, path + "." + name, depth + 1, html);
        else if (f.kind === "array" && f.items) {
          html.push('<div class="field" style="padding-left:' + ((depth + 1) * 14) + 'px"><span class="meta">items: ' +
            esc(f.items.types.join("|")) + '</span></div>');
          if (f.items.kind === "object") renderNode(f.items, path + "." + name + "[]", depth + 2, html);
        }
      }
    }
  }

  function enableCheck(on) {
    checkBtn.disabled = !on;
    exportBtn.disabled = !on;
    copyContractBtn.disabled = !on;
  }

  function setContract(contract, sourceLabel) {
    state.contract = contract;
    renderContract(contract);
    contractJson.value = JSON.stringify(contract, null, 2);
    enableCheck(true);
    setStatus(inferStatus, sourceLabel, "ok");
  }

  inferBtn.addEventListener("click", function () {
    try {
      var values = L.parseExamples(examplesEl.value);
      var contract = L.inferContract(values);
      setContract(contract, "Inferred from " + values.length + " example(s).");
      setStatus(importStatus, "");
    } catch (e) {
      setStatus(inferStatus, e.message, "bad");
    }
  });

  sampleBtn.addEventListener("click", function () {
    examplesEl.value = SAMPLE_EXAMPLES;
    candidateEl.value = '{"id": 4, "name": "Cy", "tags": ["x"], "profile": {"age": 30, "bio": null}, "extra": true}';
    setStatus(inferStatus, "Sample loaded. Click Infer contract.");
  });

  exportBtn.addEventListener("click", function () {
    if (!state.contract) return;
    contractJson.value = JSON.stringify(state.contract, null, 2);
    contractJson.select();
    setStatus(inferStatus, "Contract JSON ready to copy.", "ok");
  });

  copyContractBtn.addEventListener("click", function () {
    if (!state.contract) return;
    copyText(JSON.stringify(state.contract, null, 2), inferStatus, "Contract copied.");
  });

  importBtn.addEventListener("click", function () {
    var raw = importJson.value.trim();
    if (!raw) { setStatus(importStatus, "Paste a contract JSON first.", "bad"); return; }
    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      setStatus(importStatus, "Not valid JSON: " + e.message, "bad");
      return;
    }
    var err = L.validateContract(parsed);
    if (err) { setStatus(importStatus, err, "bad"); return; }
    setContract(parsed, "Imported contract (v" + parsed.version + ").");
    setStatus(importStatus, "Contract imported.", "ok");
  });

  checkBtn.addEventListener("click", function () {
    if (!state.contract) return;
    var raw = candidateEl.value.trim();
    if (!raw) { setStatus(checkStatus, "Paste a response to check.", "bad"); return; }
    var value;
    try {
      value = JSON.parse(raw);
    } catch (e) {
      setStatus(checkStatus, "Not valid JSON: " + e.message, "bad");
      return;
    }
    var violations = L.checkValue(state.contract, value);
    if (violations.length === 0) {
      violationsEl.innerHTML = '<span class="v-ok">No violations. Response matches the contract.</span>';
      setStatus(checkStatus, "0 violations.", "ok");
      copyViolationsBtn.disabled = true;
    } else {
      violationsEl.textContent = violations.join("\n");
      setStatus(checkStatus, violations.length + " violation(s).", "bad");
      copyViolationsBtn.disabled = false;
    }
  });

  copyViolationsBtn.addEventListener("click", function () {
    copyText(violationsEl.textContent, checkStatus, "Violations copied.");
  });

  function copyText(text, statusEl, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        setStatus(statusEl, okMsg, "ok");
      }, function () {
        setStatus(statusEl, "Copy failed; select the text manually.", "bad");
      });
    } else {
      setStatus(statusEl, "Clipboard unavailable; select the text manually.", "bad");
    }
  }

  renderContract(null);
})();
