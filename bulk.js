(function () {
  "use strict";

  // ─── Helpers ────────────────────────────────────────────────
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function cleanValue(value) {
    if (value == null) return "";
    if (typeof value === "object") {
      return cleanValue(value.display_value || value.value || "");
    }
    return String(value).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }

  function isSysId(value) {
    return /^[0-9a-f]{32}$/i.test(cleanValue(value));
  }

  function apiDisplay(record, key) {
    var value = record && record[key];
    if (value == null) return "";
    if (typeof value === "object") {
      return cleanValue(value.display_value || value.value || "");
    }
    return cleanValue(value);
  }

  function apiRaw(record, key) {
    var value = record && record[key];
    if (value == null) return "";
    if (typeof value === "object") {
      return cleanValue(value.value || value.display_value || "");
    }
    return cleanValue(value);
  }

  function formatToday() {
    var now = new Date();
    var month = String(now.getMonth() + 1).padStart(2, "0");
    var day = String(now.getDate()).padStart(2, "0");
    var year = String(now.getFullYear()).slice(-2);
    return month + "/" + day + "/" + year;
  }

  // ─── Prettify raw variable values ─────────────────────────
  function prettifyValue(val) {
    if (!val) return "";
    if (/^[0-9a-f]{32}$/i.test(val)) return "";
    // Replace underscores with spaces, then title-case each word
    var cleaned = val.replace(/_/g, " ");
    return cleaned.replace(/\b[a-z]/g, function (ch) { return ch.toUpperCase(); });
  }

  // ─── Parse ticket numbers from textarea ─────────────────────
  function parseTicketNumbers(raw) {
    return raw
      .toUpperCase()
      .split(/[\n,;\s]+/)
      .map(function (t) { return t.trim(); })
      .filter(function (t) { return /^SCTASK\d+$/.test(t); });
  }

  // ─── Detect ServiceNow base URL ─────────────────────────────
  function getServiceNowBase() {
    var saved = localStorage.getItem("sdlg_bulk_sn_base");
    if (saved) return saved;

    var base = prompt(
      "Enter your ServiceNow instance URL (e.g. https://nvidia.service-now.com):",
      "https://nvidia.service-now.com"
    );
    if (!base) return null;
    base = base.replace(/\/+$/, "");
    localStorage.setItem("sdlg_bulk_sn_base", base);
    return base;
  }

  // ─── Proxy fetch through background service worker ──────────
  function snFetch(url) {
    return new Promise(function (resolve, reject) {
      chrome.runtime.sendMessage({ type: "SDLG_FETCH", url: url }, function (response) {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response || !response.ok) {
          reject(new Error((response && response.error) || "Fetch failed"));
          return;
        }
        resolve(response.json);
      });
    });
  }

  // ─── Fetch a single SCTASK via Table API ────────────────────
  function fetchSctask(baseUrl, number) {
    var fields = [
      "number", "sys_id", "request_item", "assignment_group",
      "requested_for", "u_task_requested_for", "opened_for",
      "short_description", "description"
    ].join(",");

    var url = baseUrl + "/api/now/table/sc_task"
      + "?sysparm_display_value=all"
      + "&sysparm_query=" + encodeURIComponent("number=" + number)
      + "&sysparm_fields=" + encodeURIComponent(fields)
      + "&sysparm_limit=1";

    return snFetch(url).then(function (json) {
      var record = json && json.result && json.result[0];
      if (!record) throw new Error("No result for " + number);
      return record;
    });
  }

  // ─── Fetch work notes (journal entries) for cube/desk ───────
  function fetchWorkNotes(baseUrl, taskSysId) {
    if (!isSysId(taskSysId)) return Promise.resolve([]);

    var url = baseUrl + "/api/now/table/sys_journal_field"
      + "?sysparm_display_value=all"
      + "&sysparm_query=" + encodeURIComponent(
        "element_id=" + taskSysId + "^element=work_notes^ORDERBYDESCsys_created_on"
      )
      + "&sysparm_fields=" + encodeURIComponent("value,sys_created_on")
      + "&sysparm_limit=20";

    return snFetch(url).then(function (json) {
      return (json && json.result) || [];
    }).catch(function () { return []; });
  }

  // ─── Fetch RITM details (catalog item, variables, user) ────
  function fetchRitm(baseUrl, ritmSysId) {
    if (!isSysId(ritmSysId)) return Promise.resolve(null);

    var ritmFields = [
      "number", "cat_item", "requested_for", "short_description", "description"
    ].join(",");

    var ritmUrl = baseUrl + "/api/now/table/sc_req_item/" + ritmSysId
      + "?sysparm_display_value=all"
      + "&sysparm_fields=" + encodeURIComponent(ritmFields);

    var varsUrl = baseUrl + "/api/now/table/sc_item_option_mtom"
      + "?sysparm_display_value=all"
      + "&sysparm_query=" + encodeURIComponent("request_item=" + ritmSysId)
      + "&sysparm_fields=" + encodeURIComponent("sc_item_option.item_option_new.question_text,sc_item_option.value")
      + "&sysparm_limit=80";

    return Promise.all([
      snFetch(ritmUrl).catch(function () { return null; }),
      snFetch(varsUrl).catch(function () { return null; })
    ]).then(function (results) {
      var ritmRecord = results[0] && results[0].result;
      var varsResult = results[1] && results[1].result;
      return { ritm: ritmRecord, variables: varsResult || [] };
    });
  }

  // ─── Resolve a user sys_id to username + location ───────────
  function fetchUserInfo(baseUrl, userSysId) {
    if (!isSysId(userSysId)) return Promise.resolve({ username: "", location: "" });
    var url = baseUrl + "/api/now/table/sys_user/" + userSysId
      + "?sysparm_display_value=all"
      + "&sysparm_fields=" + encodeURIComponent("user_name,location");

    return snFetch(url)
      .then(function (json) {
        var rec = json && json.result;
        if (!rec) return { username: "", location: "" };
        return {
          username: apiDisplay(rec, "user_name") || apiRaw(rec, "user_name") || "",
          location: apiDisplay(rec, "location") || ""
        };
      })
      .catch(function () { return { username: "", location: "" }; });
  }

  // ─── Resolve a reference sys_id to its display value ────────
  function resolveReference(baseUrl, table, sysId) {
    if (!isSysId(sysId)) return Promise.resolve("");
    var url = baseUrl + "/api/now/table/" + table + "/" + sysId
      + "?sysparm_display_value=all"
      + "&sysparm_fields=" + encodeURIComponent("name,short_description,display_name");

    return snFetch(url)
      .then(function (json) {
        var rec = json && json.result;
        if (!rec) return "";
        return apiDisplay(rec, "name") || apiDisplay(rec, "display_name") || apiDisplay(rec, "short_description") || "";
      })
      .catch(function () { return ""; });
  }

  // ─── Extract variable value by label pattern ────────────────
  // patterns: array of substrings to match against question text
  // excludePatterns: array of substrings that disqualify a match
  function findVariable(variables, patterns, excludePatterns) {
    for (var i = 0; i < (variables || []).length; i++) {
      var row = variables[i];

      var questionRaw = row["sc_item_option.item_option_new.question_text"];
      var question = cleanValue(questionRaw).toLowerCase();

      var valRaw = row["sc_item_option.value"];
      var val = cleanValue(valRaw);

      // Skip empty, sys_id-only, or broken values
      if (!val || val === "[object Object]") continue;

      // Skip if question matches any exclude pattern
      if (excludePatterns) {
        var excluded = false;
        for (var e = 0; e < excludePatterns.length; e++) {
          if (question.indexOf(excludePatterns[e].toLowerCase()) !== -1) {
            excluded = true;
            break;
          }
        }
        if (excluded) continue;
      }

      for (var j = 0; j < patterns.length; j++) {
        if (question.indexOf(patterns[j].toLowerCase()) !== -1) {
          return prettifyValue(val);
        }
      }
    }
    return "";
  }

  // ─── Find raw value (un-prettified) from a variable ─────────
  function findVariableRaw(variables, patterns, excludePatterns) {
    for (var i = 0; i < (variables || []).length; i++) {
      var row = variables[i];
      var questionRaw = row["sc_item_option.item_option_new.question_text"];
      var question = cleanValue(questionRaw).toLowerCase();
      var valRaw = row["sc_item_option.value"];
      var val = cleanValue(valRaw);
      if (!val || val === "[object Object]") continue;

      if (excludePatterns) {
        var excluded = false;
        for (var e = 0; e < excludePatterns.length; e++) {
          if (question.indexOf(excludePatterns[e].toLowerCase()) !== -1) {
            excluded = true;
            break;
          }
        }
        if (excluded) continue;
      }

      for (var j = 0; j < patterns.length; j++) {
        if (question.indexOf(patterns[j].toLowerCase()) !== -1) {
          return val;
        }
      }
    }
    return "";
  }

  // ─── Search work notes for cube/desk/building info ──────────
  function extractFromWorkNotes(workNotes, patterns) {
    for (var i = 0; i < workNotes.length; i++) {
      var noteText = cleanValue(workNotes[i].value || workNotes[i]);
      if (!noteText) continue;

      for (var p = 0; p < patterns.length; p++) {
        var regex = new RegExp(patterns[p] + "[:\\s]+(.+?)(?:\\n|$|<br|\\[|;)", "i");
        var match = noteText.match(regex);
        if (match && match[1]) {
          var extracted = match[1].replace(/<[^>]+>/g, "").trim();
          if (extracted && extracted.length < 100) return extracted;
        }
      }
    }
    return "";
  }

  // ─── Normalize deployment type ──────────────────────────────
  function normalizeDeployment(value) {
    var v = cleanValue(value).toLowerCase();
    if (/new\s*hire/i.test(v)) return "New Hire";
    if (/additional/i.test(v)) return "Additional System";
    if (/replace/i.test(v)) return "Replacement";
    if (/desktop/i.test(v)) return "Desktop";
    return value || "Desktop";
  }

  // ─── Extract city from ServiceNow location string ───────────
  // Handles formats: "US, WA, Seattle" or "Seattle" or "US, CA, Santa Clara, SC19"
  function extractCity(locationStr) {
    if (!locationStr) return "";
    var parts = locationStr.split(",").map(function (p) { return p.trim(); });

    // Common short codes to skip
    var skipPatterns = /^(US|USA|CA|WA|OR|TX|NY|IL|MA|CO|GA|NC|VA|AZ|NV|UT|MN|NJ|MD|PA|OH|MI|FL|IN|MO|WI|TN|SC|AL|KY|LA|OK|CT|IA|AR|MS|KS|NE|HI|ID|NM|NH|RI|MT|DE|SD|ND|AK|VT|WY|DC|PR|United States|Canada|India|China|Japan|Taiwan|Korea|Germany|UK|France|Israel|Finland|Sweden|Switzerland|Netherlands|Australia|Brazil|Singapore)$/i;

    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      // Skip short codes (2-3 letter state/country codes) and country names
      if (part.length <= 3 && /^[A-Z]+$/i.test(part)) continue;
      if (skipPatterns.test(part)) continue;
      // Skip building codes like "SC19", "SJ12" (2 letters + digits)
      if (/^[A-Z]{2}\d+$/i.test(part)) continue;
      // This is likely the city
      if (part.length > 2) return part;
    }
    return parts[parts.length - 1] || "";
  }

  // ─── Build label data from API records ──────────────────────
  function buildLabelData(sctaskRecord, ritmData, username, workNotes, resolvedModel, userLocation) {
    var vars = ritmData ? ritmData.variables : [];
    var ritm = ritmData ? ritmData.ritm : null;

    var userFullName = apiDisplay(sctaskRecord, "requested_for")
      || apiDisplay(sctaskRecord, "u_task_requested_for")
      || apiDisplay(sctaskRecord, "opened_for")
      || (ritm ? apiDisplay(ritm, "requested_for") : "");

    var ritmNumber = apiDisplay(sctaskRecord, "request_item") || "";
    var item = (ritm ? apiDisplay(ritm, "cat_item") : "") || "";

    // ─── OS ─────────────────────────────────────────────────
    var os = findVariable(vars, ["operating system", "select os", "os preference"]);

    // ─── Model ──────────────────────────────────────────────
    var gpuExcludes = ["gpu", "graphics", "video card", "geforce", "rtx", "quadro"];
    var model = resolvedModel
      || findVariable(vars, ["select model", "hardware model", "device model", "laptop model", "desktop model", "computer model"], gpuExcludes);
    if (model && /geforce|rtx|gtx|quadro|tesla|gpu/i.test(model)) {
      model = resolvedModel || "";
    }

    // ─── Serial Number ──────────────────────────────────────
    var serial = findVariable(vars, ["serial number", "serial"]);

    // ─── Deployment Type ────────────────────────────────────
    var deployRaw = findVariable(vars, ["deployment type", "select deployed type", "deployed type"]);
    var deploymentType = normalizeDeployment(deployRaw);

    // ─── Delivery Method ────────────────────────────────────
    var deliveryMethod = findVariable(vars, ["equipment delivery method", "delivery method"]);
    var isShipToHome = /ship\s*to\s*home/i.test(deliveryMethod);

    // ─── On-site / location logic ───────────────────────────
    var onSite = "";

    if (isShipToHome) {
      // Ship to home — show address
      var shipAddr = findVariable(vars, ["address line 1", "street address", "shipping address"]);
      var shipAddr2 = findVariable(vars, ["address line 2"]);
      var shipCity = findVariable(vars, ["ship to city", "city"], ["pickup"]);
      var shipState = findVariable(vars, ["ship to state", "state"], ["pickup"]);
      var shipZip = findVariable(vars, ["zip code", "postal code", "zip"]);
      var addrParts = [shipAddr, shipAddr2, shipCity, shipState, shipZip].filter(function (p) { return !!p; });
      onSite = "Ship To Home" + (addrParts.length ? " - " + addrParts.join(", ") : "");
    } else {
      // Office — try building variable first
      var building = findVariable(vars, [
        "pickup building", "selected building", "onsite building", "pickup site", "pickup location"
      ], ["desk", "cube", "seating"]);

      // Fallback: user's profile location → extract city
      if (!building) {
        building = extractCity(userLocation);
      }

      // Fallback: work notes
      if (!building && workNotes.length) {
        building = extractFromWorkNotes(workNotes, ["building", "site", "location"]);
      }

      onSite = building || "";
    }

    // ─── Cube ───────────────────────────────────────────────
    var cube = "";
    if (isShipToHome) {
      cube = "Remote";
    } else {
      cube = findVariable(vars, ["allocated desk"]);
      if (!cube) {
        cube = findVariable(vars, ["physical cube location", "cubicle", "desk number", "desk location"]);
      }
      if (!cube && workNotes.length) {
        cube = extractFromWorkNotes(workNotes, ["cube", "cubicle", "desk", "seat", "allocated desk"]);
      }
    }

    // ─── Date ───────────────────────────────────────────────
    var date = formatToday();

    return {
      ticketNumber: apiDisplay(sctaskRecord, "number"),
      ritmNumber: ritmNumber,
      item: item,
      userFullName: userFullName,
      username: username || "",
      os: os,
      model: model,
      serialNumber: serial,
      deploymentType: deploymentType,
      onSite: isShipToHome
        ? onSite
        : (onSite ? "On-Site: " + onSite : "On-Site:"),
      cube: cube,
      date: date,
      assignmentGroup: apiDisplay(sctaskRecord, "assignment_group")
    };
  }

  // ─── Render a single label card (editable + preview) ────────
  function renderLabelCard(data, index) {
    var id = "label-" + index;

    return [
      '<div class="label-card" data-index="' + index + '">',
      '<div class="label-card-form">',
      '<h3>' + escapeHtml(data.ticketNumber) + '</h3>',
      inputRow(id, "ticketNumber", "SCTASK #", data.ticketNumber),
      inputRow(id, "userFullName", "User", data.userFullName),
      inputRow(id, "username", "Username", data.username),
      inputRow(id, "os", "OS", data.os),
      inputRow(id, "model", "Model", data.model),
      inputRow(id, "onSite", "On-Site", data.onSite),
      inputRow(id, "cube", "Cube", data.cube),
      selectRow(id, "deploymentType", "Deployment", data.deploymentType),
      inputRow(id, "serialNumber", "Serial #", data.serialNumber),
      inputRow(id, "date", "Date", data.date),
      '<button type="button" class="refresh-preview-btn" data-index="' + index + '">Refresh Preview</button>',
      '</div>',
      '<div class="label-card-preview">',
      '<div class="sdlg-label" id="' + id + '-preview">',
      labelInnerHtml(data, id),
      '</div>',
      '</div>',
      '</div>'
    ].join("");
  }

  function inputRow(id, key, label, value) {
    return '<label>' + escapeHtml(label) +
      '<input id="' + id + '-' + key + '" data-field="' + key + '" value="' + escapeHtml(value || "") + '">' +
      '</label>';
  }

  function selectRow(id, key, label, value) {
    var opts = ["", "New Hire", "Additional System", "Replacement", "Desktop"];
    var html = '<label>' + escapeHtml(label) +
      '<select id="' + id + '-' + key + '" data-field="' + key + '">';
    opts.forEach(function (opt) {
      var sel = (opt === value) ? " selected" : "";
      html += '<option value="' + escapeHtml(opt) + '"' + sel + '>' + escapeHtml(opt || "(none)") + '</option>';
    });
    html += '</select></label>';
    return html;
  }

  function labelInnerHtml(data, idPrefix) {
    var title = data.deploymentType || "Desktop";
    var qrId = idPrefix ? idPrefix + "-qr" : "";
    return [
      '<div class="sdlg-label-top">',
      '<div class="sdlg-label-text">',
      '<div class="sdlg-ticket">' + escapeHtml(data.ticketNumber) + '</div>',
      '<div>' + escapeHtml(data.userFullName) + '</div>',
      '<div>User: ' + escapeHtml(data.username) + '</div>',
      '<div class="sdlg-os-line"><strong>OS:</strong> ' + escapeHtml(data.os) + '</div>',
      '<div class="sdlg-model-line"><strong>Model:</strong> <span>' + escapeHtml(data.model) + '</span></div>',
      '</div>',
      '<div class="sdlg-qr" id="' + qrId + '"></div>',
      '</div>',
      '<div class="sdlg-center-lines">',
      '<div>' + escapeHtml(data.onSite || "On-Site:") + '</div>',
      '<div>Cube: ' + escapeHtml(data.cube) + '</div>',
      '</div>',
      '<div class="sdlg-deployment-title">' + escapeHtml(title) + '</div>',
      '<div class="sdlg-bottom-line">Date: ' + escapeHtml(data.date) + ' <span>S/N:</span> <u>' + escapeHtml(data.serialNumber) + '</u></div>'
    ].join("");
  }

  // ─── Refresh a single label preview from its form inputs ────
  function refreshSinglePreview(index) {
    var id = "label-" + index;
    var preview = document.getElementById(id + "-preview");
    if (!preview) return;

    var getValue = function (key) {
      var el = document.getElementById(id + "-" + key);
      return el ? el.value.trim() : "";
    };

    var data = {
      ticketNumber: getValue("ticketNumber"),
      userFullName: getValue("userFullName"),
      username: getValue("username"),
      os: getValue("os"),
      model: getValue("model"),
      onSite: getValue("onSite"),
      cube: getValue("cube"),
      deploymentType: getValue("deploymentType"),
      serialNumber: getValue("serialNumber"),
      date: getValue("date")
    };

    preview.innerHTML = labelInnerHtml(data, id);

    // Render QR code from serial number
    var qrEl = document.getElementById(id + "-qr");
    if (qrEl && data.serialNumber) {
      try {
        if (typeof window.ServiceNowDesktopQRCode !== "undefined") {
          window.ServiceNowDesktopQRCode.renderSvg(qrEl, data.serialNumber, { border: 2, scale: 3 });
        }
      } catch (err) {
        qrEl.innerHTML = '<div class="sdlg-qr-empty">' + escapeHtml(err.message) + '</div>';
      }
    } else if (qrEl) {
      qrEl.innerHTML = '<div class="sdlg-qr-empty">S/N needed</div>';
    }
  }

  // ─── UI references ─────────────────────────────────────────
  var ticketInput = document.getElementById("ticket-input");
  var fetchBtn = document.getElementById("fetch-btn");
  var printBtn = document.getElementById("print-btn");
  var clearBtn = document.getElementById("clear-btn");
  var statusEl = document.getElementById("status");
  var errorEl = document.getElementById("error");
  var labelsContainer = document.getElementById("labels-container");

  function setStatus(msg) {
    statusEl.textContent = msg;
    statusEl.hidden = !msg;
  }

  function setError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  }

  // ─── Main fetch + generate flow ─────────────────────────────
  fetchBtn.addEventListener("click", function () {
    setError("");
    setStatus("");
    labelsContainer.innerHTML = "";
    printBtn.disabled = true;

    var raw = ticketInput.value.trim();
    if (!raw) {
      setError("Please enter at least one SCTASK number.");
      return;
    }

    var tickets = parseTicketNumbers(raw);
    if (!tickets.length) {
      setError("No valid SCTASK numbers found. Use format: SCTASK0171303");
      return;
    }

    // De-duplicate
    tickets = tickets.filter(function (t, i) { return tickets.indexOf(t) === i; });

    var baseUrl = getServiceNowBase();
    if (!baseUrl) {
      setError("ServiceNow URL is required.");
      return;
    }

    setStatus("Fetching " + tickets.length + " ticket(s)...");
    fetchBtn.disabled = true;

    var allData = [];
    var errors = [];

    // Fire ALL tickets fully in parallel — no rounds, no batching
    var promises = tickets.map(function (number) {
      return fetchSctask(baseUrl, number)
        .then(function (record) {
          var ritmSysId = apiRaw(record, "request_item");
          var taskSysId = apiRaw(record, "sys_id");

          return Promise.all([
            fetchRitm(baseUrl, ritmSysId),
            fetchWorkNotes(baseUrl, taskSysId)
          ]).then(function (results) {
            var ritmData = results[0];
            var workNotes = results[1];
            var vars = ritmData ? ritmData.variables : [];

            var gpuExcludes = ["gpu", "graphics", "video card", "geforce", "rtx", "quadro"];
            var modelRawVal = findVariableRaw(vars,
              ["select model", "hardware model", "device model", "laptop model", "desktop model", "computer model"],
              gpuExcludes);
            var modelPromise = isSysId(modelRawVal)
              ? resolveReference(baseUrl, "cmdb_model", modelRawVal)
              : Promise.resolve("");

            var userSysId = apiRaw(record, "requested_for")
              || apiRaw(record, "u_task_requested_for")
              || (ritmData && ritmData.ritm ? apiRaw(ritmData.ritm, "requested_for") : "");
            var userPromise = fetchUserInfo(baseUrl, userSysId);

            return Promise.all([userPromise, modelPromise]).then(function (resolved) {
              return buildLabelData(record, ritmData, resolved[0].username, workNotes, resolved[1], resolved[0].location);
            });
          });
        })
        .then(function (data) {
          return { ok: true, data };
        })
        .catch(function (err) {
          return { ok: false, number: number, error: err.message };
        });
    });

    Promise.all(promises).then(function (results) {
      results.forEach(function (result) {
        if (result.ok) {
          allData.push(result.data);
        } else {
          errors.push(result.number + ": " + result.error);
        }
      });
      finishAll();
    });

    function finishAll() {
      fetchBtn.disabled = false;

      if (errors.length) {
        setError("Errors: " + errors.join(" | "));
      }

      if (!allData.length) {
        setStatus("No labels generated.");
        return;
      }

      setStatus(allData.length + " label(s) generated. Edit fields as needed, then Print All.");

      var html = allData.map(function (data, i) {
        return renderLabelCard(data, i);
      }).join("");

      labelsContainer.innerHTML = html;

      // Render QR codes after DOM insertion
      allData.forEach(function (data, i) {
        refreshSinglePreview(i);
      });

      printBtn.disabled = false;
    }

  });

  // ─── Refresh preview buttons (event delegation) ─────────────
  labelsContainer.addEventListener("click", function (e) {
    var btn = e.target.closest(".refresh-preview-btn");
    if (btn) {
      var index = parseInt(btn.getAttribute("data-index"), 10);
      refreshSinglePreview(index);
    }
  });

  // ─── Print all labels ───────────────────────────────────────
  printBtn.addEventListener("click", function () {
    var cards = labelsContainer.querySelectorAll(".label-card");
    cards.forEach(function (card) {
      var index = parseInt(card.getAttribute("data-index"), 10);
      refreshSinglePreview(index);
    });
    window.print();
  });

  // ─── Clear ──────────────────────────────────────────────────
  clearBtn.addEventListener("click", function () {
    ticketInput.value = "";
    labelsContainer.innerHTML = "";
    setStatus("");
    setError("");
    printBtn.disabled = true;
  });

  // ─── Settings link (change ServiceNow URL) ─────────────────
  var settingsLink = document.getElementById("settings-link");
  if (settingsLink) {
    settingsLink.addEventListener("click", function (e) {
      e.preventDefault();
      var current = localStorage.getItem("sdlg_bulk_sn_base") || "https://nvidia.service-now.com";
      var newUrl = prompt("Enter your ServiceNow instance URL:", current);
      if (newUrl && newUrl.trim()) {
        newUrl = newUrl.trim().replace(/\/+$/, "");
        localStorage.setItem("sdlg_bulk_sn_base", newUrl);
        alert("ServiceNow URL updated to:\n" + newUrl);
      }
    });
  }
}());
