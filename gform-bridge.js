(function () {
  "use strict";

  var BRIDGE_SOURCE = "SN_DESKTOP_LABEL_GFORM_BRIDGE";
  var REQUEST_SOURCE = "SN_DESKTOP_LABEL_GFORM_REQUEST";
  var EXTRACTION_REQUEST_SOURCE = "SN_DESKTOP_LABEL_REQUEST_EXTRACTION";
  var EXTRACTION_REPORT_SOURCE = "SN_DESKTOP_LABEL_FRAME_EXTRACTION_REPORT";
  var READINESS_REQUEST_SOURCE = "SN_DESKTOP_LABEL_READINESS_REQUEST";
  var READINESS_REPORT_SOURCE = "SN_DESKTOP_LABEL_READINESS_REPORT";
  var BRIDGE_FRAME_ID = "bridge-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  var latestExtractionRequest = null;

  var FIELD_MAPPINGS = {
    ticketNumber: { label: "SCTASK number", gForm: ["number"] },
    item: { label: "Item", gForm: ["cat_item", "sc_cat_item", "requested_item", "item", "variables.item"] },
    ritmNumber: { label: "RITM number", gForm: ["request_item"], methods: ["getDisplayValue", "getDisplayBox", "getControl", "getValue"] },
    ritmSysId: { label: "RITM sys_id", gForm: ["request_item"], methods: ["getValue", "getDisplayBox", "getControl"] },
    assignmentGroup: { label: "Assignment group", gForm: ["assignment_group"] },
    startDate: { label: "Start date", gForm: ["start_date", "requested_start_date", "need_by", "due_date", "required_by", "variables.start_date", "variables.requested_start_date", "variables.need_by", "variables.due_date", "variables.required_by"] },
    shortDescription: { label: "Short description", gForm: ["short_description"] },
    description: { label: "Description", gForm: ["description"] },
    deploymentType: { label: "Deployment type", gForm: ["deployment_type", "u_deployment_type", "variables.deployment_type"] },
    userFullName: { label: "User full name", gForm: ["requested_for", "opened_for", "user", "u_user", "variables.requested_for"] },
    requestedForSysId: { label: "Requested for sys_id", gForm: ["requested_for"], methods: ["getValue"] },
    username: { label: "Username / alias", gForm: ["user_name", "username", "alias", "uid"] },
    os: { label: "OS", gForm: ["os", "u_os", "operating_system", "variables.os"] },
    model: { label: "Model", gForm: ["model", "u_model", "computer_model", "hardware_model", "variables.model"] },
    onSite: { label: "On-Site", gForm: ["on_site", "onsite", "site", "location", "u_site"] },
    cube: { label: "Cube", gForm: ["cube", "cubicle", "desk_location", "u_cube"] },
    primarySecondary: { label: "Primary / Secondary", gForm: ["primary_secondary", "primary_or_secondary", "u_primary_secondary"] },
    serialNumber: { label: "Serial number", gForm: ["serial_number", "serial", "u_serial_number", "asset_serial", "variables.serial_number"] }
  };

  function cleanValue(value) {
    return String(value || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }

  function isTicketNumber(value) {
    return /^SCTASK\d+$/i.test(cleanValue(value));
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === "function") {
      return window.CSS.escape(value);
    }
    return String(value).replace(/["\\]/g, "\\$&");
  }

  function fieldExists(fieldName) {
    if (!window.g_form) {
      return { exists: false, detail: "g_form unavailable" };
    }
    try {
      if (typeof window.g_form.getControl === "function" && window.g_form.getControl(fieldName)) {
        return { exists: true, detail: "g_form.getControl" };
      }
    } catch (ignoreControl) {}
    try {
      if (typeof window.g_form.getElement === "function" && window.g_form.getElement(fieldName)) {
        return { exists: true, detail: "g_form.getElement" };
      }
    } catch (ignoreElement) {}
    try {
      if (typeof window.g_form.getDisplayBox === "function" && window.g_form.getDisplayBox(fieldName)) {
        return { exists: true, detail: "g_form.getDisplayBox" };
      }
    } catch (ignoreDisplayBox) {}

    var selectors = [
      '[name="' + cssEscape(fieldName) + '"]',
      "#" + cssEscape(fieldName),
      "#sys_display\\." + cssEscape(fieldName),
      "#sys_original\\." + cssEscape(fieldName)
    ];
    for (var i = 0; i < selectors.length; i++) {
      try {
        if (document.querySelector(selectors[i])) {
          return { exists: true, detail: selectors[i] };
        }
      } catch (ignoreSelector) {}
    }
    return { exists: false, detail: "no form control/display element found" };
  }

  function validateBridgeValue(fieldKey, value, ticketNumber) {
    var cleaned = cleanValue(value);
    if (!cleaned) {
      return { valid: false, reason: "empty value" };
    }
    if (isLikelyInvalidGFormFallback(fieldKey, cleaned, ticketNumber)) {
      return { valid: false, reason: "invalid ticket-number fallback" };
    }
    if (fieldKey === "ticketNumber") {
      return { valid: true };
    }
    if (fieldKey === "os" && !/^(windows|windows\s+\d+|linux|ubuntu|rhel|red\s*hat|macos|mac\s*os)(\b|$)/i.test(cleaned)) {
      return { valid: false, reason: "value does not look like an OS" };
    }
    if (fieldKey === "primarySecondary" && !/^(primary|secondary)$/i.test(cleaned)) {
      return { valid: false, reason: "value is not Primary or Secondary" };
    }
    if (fieldKey === "serialNumber" && !/^(?!sctask)[a-z0-9][a-z0-9._-]*$/i.test(cleaned)) {
      return { valid: false, reason: "value does not look like a device serial number" };
    }
    if (fieldKey === "username" && !/^(?!sctask)[a-z0-9._-]+(@[a-z0-9.-]+)?$/i.test(cleaned)) {
      return { valid: false, reason: "value does not look like a username or alias" };
    }
    return { valid: true };
  }

  function isLikelyInvalidGFormFallback(fieldKey, candidateValue, ticketNumber) {
    var value = cleanValue(candidateValue);
    return fieldKey !== "ticketNumber" && isTicketNumber(value) && (!ticketNumber || value.toUpperCase() === cleanValue(ticketNumber).toUpperCase() || isTicketNumber(ticketNumber));
  }

  function readGFormCandidate(fieldKey, fieldName, ticketNumber, methodNames) {
    var exists = fieldExists(fieldName);
    var rows = [];
    if (!exists.exists) {
      rows.push(makeDebugRow(fieldKey, fieldName, "", "", exists, "", "rejected", "field does not exist on this form"));
      return { value: "", detail: "", debug: rows };
    }

    var allAttempts = {
      getDisplayValue: { method: "getDisplayValue", read: function () { return window.g_form.getDisplayValue(fieldName); } },
      getValue: { method: "getValue", read: function () { return window.g_form.getValue(fieldName); } },
      getDisplayBox: { method: "getDisplayBox", read: function () {
        var box = window.g_form.getDisplayBox(fieldName);
        return box && box.value;
      } },
      getControl: { method: "getControl", read: function () {
        var control = window.g_form.getControl(fieldName);
        return control && control.value;
      } }
    };
    var methodOrder = methodNames || ["getDisplayValue", "getValue", "getDisplayBox", "getControl"];
    var attempts = methodOrder.map(function (name) { return allAttempts[name]; }).filter(Boolean);

    for (var i = 0; i < attempts.length; i++) {
      var attempt = attempts[i];
      try {
        if (typeof window.g_form[attempt.method] !== "function") {
          rows.push(makeDebugRow(fieldKey, fieldName, attempt.method, "", exists, "", "rejected", "method unavailable"));
          continue;
        }
        var rawValue = cleanValue(attempt.read());
        var validation = validateBridgeValue(fieldKey, rawValue, ticketNumber);
        if (rawValue && validation.valid) {
          rows.push(makeDebugRow(fieldKey, fieldName, attempt.method, rawValue, exists, rawValue, "accepted", ""));
          return {
            value: rawValue,
            detail: 'g_form.' + attempt.method + '("' + fieldName + '")',
            debug: rows
          };
        }
        rows.push(makeDebugRow(fieldKey, fieldName, attempt.method, rawValue, exists, "", "rejected", validation.reason));
      } catch (err) {
        rows.push(makeDebugRow(fieldKey, fieldName, attempt.method, "", exists, "", "rejected", err && err.message ? err.message : "method threw"));
      }
    }
    return { value: "", detail: "", debug: rows };
  }

  function makeDebugRow(fieldKey, fieldName, method, rawValue, exists, acceptedValue, status, reason) {
    return {
      key: fieldKey,
      label: FIELD_MAPPINGS[fieldKey] ? FIELD_MAPPINGS[fieldKey].label : fieldKey,
      candidate: fieldName,
      method: method ? 'g_form.' + method + '("' + fieldName + '")' : "",
      fieldExists: !!(exists && exists.exists),
      existsDetail: exists && exists.detail ? exists.detail : "",
      rawValue: cleanValue(rawValue),
      value: cleanValue(acceptedValue),
      status: status,
      reason: reason || "",
      detail: method ? 'g_form.' + method + '("' + fieldName + '")' : fieldName
    };
  }

  function readTicketNumberSafely() {
    if (!window.g_form) {
      return "";
    }
    var result = readGFormCandidate("ticketNumber", "number", "");
    return result.value || "";
  }

  function extract() {
    var hasGForm = typeof window.g_form !== "undefined" && !!window.g_form;
    var fields = {};
    var debug = [];
    var ticketNumber = hasGForm ? readTicketNumberSafely() : "";
    var userTokenReport = getUserTokenReport();
    var userToken = userTokenReport.token;

    Object.keys(FIELD_MAPPINGS).forEach(function (key) {
      var mapping = FIELD_MAPPINGS[key];
      fields[key] = { value: "", detail: "" };
      for (var i = 0; i < mapping.gForm.length; i++) {
        var result = readGFormCandidate(key, mapping.gForm[i], ticketNumber, mapping.methods);
        debug = debug.concat(result.debug);
        if (result.value) {
          fields[key] = { value: result.value, detail: result.detail };
          break;
        }
      }
    });

    return {
      source: BRIDGE_SOURCE,
      hasGForm: hasGForm,
      frameUrl: window.location.href,
      isTop: window.top === window,
      userToken: userToken,
      userTokenSource: userTokenReport.source,
      userTokenFound: !!userToken,
      fields: fields,
      debug: debug
    };
  }

  function getUserToken() {
    return getUserTokenReport().token;
  }

  function getUserTokenReport() {
    try {
      if (window.g_ck) {
        return { token: String(window.g_ck), source: "window.g_ck" };
      }
      if (window.NOW && window.NOW.g_ck) {
        return { token: String(window.NOW.g_ck), source: "window.NOW.g_ck" };
      }
      var input = document.querySelector('input[name="sysparm_ck"]');
      if (input && input.value) {
        return { token: String(input.value), source: 'input[name="sysparm_ck"]' };
      }
      var meta = document.querySelector('meta[name="sysparm_ck"], meta[name="g_ck"], meta[name="csrf-token"]');
      if (meta && meta.getAttribute("content")) {
        return { token: String(meta.getAttribute("content")), source: "meta token" };
      }
    } catch (ignoreToken) {}
    return { token: "", source: "" };
  }

  function postReport() {
    try {
      window.postMessage(extract(), "*");
    } catch (ignorePost) {}
  }

  function shouldPostExtractionReport() {
    return window.top !== window && (
      window.name === "gsft_main" ||
      /\/sc_task\.do/i.test(window.location.href) ||
      /sc_task\.do\?/i.test(window.location.href)
    );
  }

  function countFilledFields(fields) {
    return Object.keys(fields || {}).filter(function (key) {
      return !!(fields[key] && cleanValue(fields[key].value));
    }).length;
  }

  function makeDebugRows(fields) {
    return Object.keys(fields || {}).map(function (key) {
      var mapping = FIELD_MAPPINGS[key] || { label: key };
      var field = fields[key] || {};
      return {
        key: key,
        label: mapping.label || key,
        value: cleanValue(field.value),
        source: "g_form bridge",
        detail: field.detail || ""
      };
    });
  }

  function makeExtractionSummary(fields, extracted) {
    return {
      hasGForm: !!(extracted && extracted.hasGForm),
      bridgeLoaded: true,
      ticketNumber: fields.ticketNumber && fields.ticketNumber.value || "",
      ritmNumber: fields.ritmNumber && fields.ritmNumber.value || "",
      ritmSysId: fields.ritmSysId && fields.ritmSysId.value || "",
      assignmentGroup: fields.assignmentGroup && fields.assignmentGroup.value || "",
      requestedFor: fields.userFullName && fields.userFullName.value || "",
      requestedForSysId: fields.requestedForSysId && fields.requestedForSysId.value || "",
      shortDescription: fields.shortDescription && fields.shortDescription.value || ""
    };
  }

  function makeEmptyStartDateSearch() {
    return {
      frameUrl: window.location.href,
      isTop: window.top === window,
      labelFound: false,
      nearbyCandidates: [],
      acceptedRawStartDate: ""
    };
  }

  function fillDirectTaskFields(fields) {
    var direct = [
      { key: "ticketNumber", field: "number", method: "getDisplayValue" },
      { key: "ritmNumber", field: "request_item", method: "getDisplayValue" },
      { key: "ritmSysId", field: "request_item", method: "getValue" },
      { key: "assignmentGroup", field: "assignment_group", method: "getDisplayValue" },
      { key: "userFullName", field: "requested_for", method: "getDisplayValue" },
      { key: "requestedForSysId", field: "requested_for", method: "getValue" },
      { key: "shortDescription", field: "short_description", method: "getDisplayValue" }
    ];
    direct.forEach(function (entry) {
      if (fields[entry.key] && cleanValue(fields[entry.key].value)) {
        return;
      }
      var value = directGFormValue(entry.field, entry.method);
      if (value) {
        fields[entry.key] = {
          value: value,
          detail: 'direct g_form.' + entry.method + '("' + entry.field + '")'
        };
      }
    });
  }

  function directGFormValue(fieldName, methodName) {
    try {
      if (!window.g_form || typeof window.g_form[methodName] !== "function") {
        return "";
      }
      return cleanValue(window.g_form[methodName](fieldName));
    } catch (ignoreDirect) {
      return "";
    }
  }

  function parseTaskSysIdFromUrl(url) {
    var raw = String(url || "");
    var decoded = raw;
    for (var i = 0; i < 2; i++) {
      try {
        decoded = decodeURIComponent(decoded);
      } catch (ignoreDecode) {
        break;
      }
    }
    var scTaskMatch = decoded.match(/sc_task\.do[\s\S]*?[?&]sys_id=([0-9a-f]{32})/i);
    if (scTaskMatch) {
      return scTaskMatch[1].toLowerCase();
    }
    var anyMatch = decoded.match(/[?&]sys_id=([0-9a-f]{32})/i);
    return anyMatch ? anyMatch[1].toLowerCase() : "";
  }

  function postExtractionReport(reason) {
    if (!shouldPostExtractionReport()) {
      return;
    }
    var diagnostics = {
      childReceivedRequestExtraction: reason === "request",
      childExtractionAttempted: true,
      childExtractionError: "",
      childExtractionFieldsCount: 0,
      childExtractionReportPosted: false,
      childExtractionReportSent: false
    };
    try {
      var extracted = extract();
      var fields = extracted.fields || {};
      fillDirectTaskFields(fields);
      diagnostics.childExtractionFieldsCount = countFilledFields(fields);
      var report = {
        frameId: BRIDGE_FRAME_ID,
        frameUrl: window.location.href,
        isTop: window.top === window,
        windowName: window.name || "",
        hasGForm: !!extracted.hasGForm,
        bridgeLoaded: true,
        userToken: extracted.userToken || "",
        userTokenSource: extracted.userTokenSource || "",
        userTokenFound: !!extracted.userTokenFound,
        score: 260,
        title: document.title || "",
        ticketFound: !!(fields.ticketNumber && fields.ticketNumber.value),
        requestId: latestExtractionRequest && latestExtractionRequest.requestId || "",
        expectedSctaskNumber: latestExtractionRequest && latestExtractionRequest.expectedSctaskNumber || "",
        expectedTaskSysId: latestExtractionRequest && latestExtractionRequest.expectedTaskSysId || "",
        topUrl: latestExtractionRequest && latestExtractionRequest.topUrl || "",
        navigationTimestamp: latestExtractionRequest && latestExtractionRequest.navigationTimestamp || 0,
        frameTaskSysId: parseTaskSysIdFromUrl(window.location.href),
        reportTimestamp: Date.now(),
        fields: fields,
        debugRows: makeDebugRows(fields),
        gFormDebug: extracted.debug || [],
        rejections: [],
        visibleScan: [],
        catalogVariables: [],
        startDateSearch: makeEmptyStartDateSearch(),
        extractionReport: true,
        extractionSummary: makeExtractionSummary(fields, extracted),
        extractionDiagnostics: diagnostics,
        collectedAt: new Date().toISOString()
      };
      diagnostics.childExtractionReportPosted = true;
      diagnostics.childExtractionReportSent = true;
      report.extractionDiagnostics = diagnostics;
      window.top.postMessage({ source: EXTRACTION_REPORT_SOURCE, report: report }, "*");
    } catch (err) {
      diagnostics.childExtractionError = err && err.message ? err.message : String(err);
      try {
        window.top.postMessage({
          source: EXTRACTION_REPORT_SOURCE,
          report: {
            frameId: BRIDGE_FRAME_ID,
            frameUrl: window.location.href,
            isTop: window.top === window,
            windowName: window.name || "",
            hasGForm: typeof window.g_form !== "undefined" && !!window.g_form,
            bridgeLoaded: true,
            requestId: latestExtractionRequest && latestExtractionRequest.requestId || "",
            frameTaskSysId: parseTaskSysIdFromUrl(window.location.href),
            reportTimestamp: Date.now(),
            fields: {},
            extractionReport: true,
            extractionDiagnostics: diagnostics,
            collectedAt: new Date().toISOString()
          }
        }, "*");
      } catch (ignoreErrorPost) {}
    }
  }

  function postReadinessReport() {
    if (!shouldPostExtractionReport()) {
      return;
    }
    try {
      var hasGForm = typeof window.g_form !== "undefined" && !!window.g_form;
      var fields = {};
      Object.keys(FIELD_MAPPINGS).forEach(function (key) {
        fields[key] = { value: "", detail: "" };
      });
      fillDirectTaskFields(fields);
      var userTokenReport = getUserTokenReport();
      var userToken = userTokenReport.token;
      window.top.postMessage({
        source: READINESS_REPORT_SOURCE,
        report: {
          frameId: BRIDGE_FRAME_ID,
          frameUrl: window.location.href,
          isTop: window.top === window,
          windowName: window.name || "",
          hasGForm: hasGForm,
          bridgeLoaded: true,
          userToken: userToken || "",
          userTokenSource: userTokenReport.source || "",
          userTokenFound: !!userToken,
          score: 260,
          title: document.title || "",
          ticketFound: !!(fields.ticketNumber && fields.ticketNumber.value),
          requestId: latestExtractionRequest && latestExtractionRequest.requestId || "",
          expectedSctaskNumber: latestExtractionRequest && latestExtractionRequest.expectedSctaskNumber || "",
          expectedTaskSysId: latestExtractionRequest && latestExtractionRequest.expectedTaskSysId || "",
          topUrl: latestExtractionRequest && latestExtractionRequest.topUrl || "",
          navigationTimestamp: latestExtractionRequest && latestExtractionRequest.navigationTimestamp || 0,
          frameTaskSysId: parseTaskSysIdFromUrl(window.location.href),
          reportTimestamp: Date.now(),
          fields: fields,
          debugRows: makeDebugRows(fields),
          gFormDebug: [],
          rejections: [],
          visibleScan: [],
          catalogVariables: [],
          startDateSearch: makeEmptyStartDateSearch(),
          extractionReport: true,
          readinessReport: true,
          extractionSummary: makeExtractionSummary(fields, { hasGForm: hasGForm }),
          extractionDiagnostics: { childExtractionFieldsCount: countFilledFields(fields) },
          collectedAt: new Date().toISOString()
        }
      }, "*");
    } catch (ignoreReadiness) {}
  }

  window.addEventListener("message", function (event) {
    var data = event.data || {};
    if (data && data.source === REQUEST_SOURCE) {
      postReport();
    } else if (data && data.source === READINESS_REQUEST_SOURCE) {
      latestExtractionRequest = data.request || latestExtractionRequest;
      postReport();
      postReadinessReport();
    } else if (data && data.source === EXTRACTION_REQUEST_SOURCE) {
      latestExtractionRequest = data.request || null;
      postReport();
      [0, 250, 500, 750].forEach(function (delay) {
        window.setTimeout(function () {
          postExtractionReport("request");
        }, delay);
      });
    }
  });

  [0, 250, 750, 1500, 3000, 6000].forEach(function (delay) {
    window.setTimeout(postReport, delay);
  });
  [100, 350].forEach(function (delay) {
    window.setTimeout(function () {
      postExtractionReport("auto");
    }, delay);
  });
}());
