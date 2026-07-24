(function () {
  "use strict";

  var APP_ID = "sdlg";
  var UI_ROOT_ID = "sn-label-generator-root";
  var UI_BUTTON_ID = "sn-label-generator-button";
  var UI_MODAL_ID = "sn-label-generator-modal";
  var UI_STATUS_ID = "sn-label-generator-status";
  var FRAME_REPORT_SOURCE = "SN_DESKTOP_LABEL_FRAME_REPORT";
  var FRAME_REQUEST_SOURCE = "SN_DESKTOP_LABEL_FRAME_COLLECT_REQUEST";
  var FRAME_BOOT_SOURCE = "SN_DESKTOP_LABEL_FRAME_BOOT";
  var BOOT_REPORT_SOURCE = "SN_DESKTOP_LABEL_BOOT_REPORT";
  var EXTRACTION_REQUEST_SOURCE = "SN_DESKTOP_LABEL_REQUEST_EXTRACTION";
  var EXTRACTION_REPORT_SOURCE = "SN_DESKTOP_LABEL_FRAME_EXTRACTION_REPORT";
  var READINESS_REQUEST_SOURCE = "SN_DESKTOP_LABEL_READINESS_REQUEST";
  var READINESS_REPORT_SOURCE = "SN_DESKTOP_LABEL_READINESS_REPORT";
  var STOP_COLLECTION_SOURCE = "SN_DESKTOP_LABEL_STOP_FRAME_COLLECTION";
  var BRIDGE_SOURCE = "SN_DESKTOP_LABEL_GFORM_BRIDGE";
  var BRIDGE_REQUEST_SOURCE = "SN_DESKTOP_LABEL_GFORM_REQUEST";
  var VALID_ASSIGNMENT_GROUPS = ["NV IT Onboarding", "SRO Site Support"];
  var FAST_MODE_ENABLED = true;
  var SMOOTH_MODE_ENABLED = true;
  var FORM_LABEL_HINTS = ["Item", "Assignment group", "Deployment type", "Select Deployed Type", "Delivery Method", "OS", "Model", "Serial number"];
  var FRAME_ID = Date.now() + "-" + Math.random().toString(16).slice(2);

  // Edit these mappings when your ServiceNow instance uses different names.
  var FIELD_MAPPINGS = {
    ticketNumber: { gForm: ["number"], labels: ["Number", "SCTASK"] },
    item: { gForm: ["cat_item", "sc_cat_item", "requested_item", "item", "variables.item"], labels: ["Item", "Catalog Item"] },
    ritmNumber: { gForm: ["request_item"], labels: ["Request item", "RITM"] },
    ritmSysId: { gForm: ["request_item"], labels: [] },
    assignmentGroup: { gForm: ["assignment_group"], labels: ["Assignment group"] },
    startDate: { gForm: ["start_date", "requested_start_date", "need_by", "due_date", "required_by", "variables.start_date", "variables.requested_start_date", "variables.need_by", "variables.due_date", "variables.required_by"], labels: ["Start Date", "Start date", "start date", "Hire Start Date", "New Hire Start Date", "Employee Start Date", "Worker Start Date", "Requested start date", "Requested Start Date", "Need by", "Need By", "Due date", "Due Date", "Required by", "Required By"] },
    shortDescription: { gForm: ["short_description"], labels: ["Short description"] },
    description: { gForm: ["description"], labels: ["Description"] },
    deploymentType: { gForm: ["deployment_type", "u_deployment_type", "variables.deployment_type"], labels: ["Deployment type", "Deployment Type", "Select Deployed Type", "Select Deploy Type", "Deployed Type", "Request Type", "Primary or Secondary", "Primary / Secondary"] },
    userFullName: { gForm: ["requested_for", "opened_for", "user", "u_user", "variables.requested_for"], labels: ["User", "Requested for"] },
    requestedForSysId: { gForm: ["requested_for"], labels: [] },
    username: { gForm: ["user_name", "username", "alias", "uid"], labels: ["Username", "User ID", "Alias", "UID"] },
    os: { gForm: ["os", "u_os", "operating_system", "variables.os"], labels: ["OS"] },
    model: { gForm: ["model", "u_model", "computer_model", "hardware_model", "variables.model"], labels: ["Model"] },
    onSite: { gForm: ["on_site", "onsite", "site", "location", "u_site"], labels: ["On-Site", "On Site", "Select the secondary desktop location", "Secondary desktop location", "Delivery location", "Select Delivery Method", "Delivery Method", "Equipment delivery method", "Ship to Home", "Onsite Delivery"] },
    cube: { gForm: ["cube", "cubicle", "desk_location", "u_cube"], labels: ["Cube"] },
    primarySecondary: { gForm: ["primary_secondary", "primary_or_secondary", "u_primary_secondary"], labels: ["Primary / Secondary"] },
    serialNumber: { gForm: ["serial_number", "serial", "u_serial_number", "asset_serial", "variables.serial_number"], labels: ["Serial number", "S/N"] }
  };

  var FIELD_LABELS = {
    ticketNumber: "SCTASK number",
    item: "Item",
    ritmNumber: "RITM number",
    ritmSysId: "RITM sys_id",
    assignmentGroup: "Assignment group",
    startDate: "Start date",
    shortDescription: "SCTASK short description",
    description: "SCTASK description",
    deploymentType: "Deployment type",
    userFullName: "User full name",
    requestedForSysId: "Requested for sys_id",
    username: "Username / alias",
    os: "OS",
    model: "Model",
    onSite: "Delivery line",
    cube: "Cube",
    primarySecondary: "Primary / Secondary",
    serialNumber: "Serial number",
    date: "Date"
  };

  var bridgeReport = null;
  var frameReports = {};
  var acceptedChildReports = {};
  var bootReports = {};
  var selectedReport = null;
  var currentState = null;
  var currentLabelData = null;
  var reportTimersStarted = false;
  var collectionActive = false;
  var memoryCache = {};
  var pendingApiFetches = {};
  var activeFetches = 0;
  var fetchQueue = [];
  var currentPerf = null;
  var lastDebugRenderedForState = null;
  var ticketContext = null;
  var latestNavigationAt = Date.now();
  var latestRequestId = "";
  var activeExtractionRequest = null;
  var ticketLoading = false;
  var uiState = "idle";
  var extractionInProgress = false;
  var lastClickTimestamp = "";
  var duplicateClickIgnored = false;
  var modalOpenedAfterFieldsReady = false;
  var blankModalPrevented = false;
  var clickIgnoredBecauseLoading = false;
  var longTaskAvoidanceYields = 0;
  var observerEventsDebounced = 0;
  var loadingGuardStartedAt = Date.now();
  var loadingTimedOut = false;
  var lastLoadingStatusMessage = "";
  var readinessPollingTimer = null;
  var readinessPollingStartedAt = Date.now();
  var tableApiFallbackAttempted = false;
  var tableApiFallbackSucceeded = false;
  var tableApiFallbackInProgress = false;
  var scTaskFallbackDebug = makeEmptyScTaskFallbackDebug();
  var extractionPipelineDebug = makeEmptyExtractionPipelineDebug();
  var modalDataBindingDebug = makeEmptyModalDataBindingDebug();
  var retryHandlerDebug = makeEmptyRetryHandlerDebug();
  var relatedSctaskLookupDebug = makeEmptyRelatedSctaskLookupDebug();
  var smoothPerfDebug = makeEmptySmoothPerfDebug();
  var clickIgnoredBecauseRequiredFieldsMissing = false;
  var generateEnabledBecause = "not ready";
  var readyReport = null;
  var navigationDebounce = null;
  var uiObserverDebounce = null;
  var pendingUiUpdateTimer = null;
  var renderScheduled = false;
  var pendingRenderReasons = {};
  var pendingUIViewModel = null;
  var lastUiVisualUpdateAt = 0;
  var lastLoadingVisualRenderAt = 0;
  var lastUIViewModel = "";
  var lastScheduledUIViewModel = "";
  var lastButtonViewModel = "";
  var lastObservedTopUrl = "";
  var lastObservedTitle = "";
  var lastObservedTaskSysId = "";
  var rootCreatedCount = 0;
  var buttonCreatedCount = 0;
  var modalCreatedCount = 0;
  var uiStateChangeCount = 0;
  var uiRenderCount = 0;
  var duplicateStateUpdateSkippedCount = 0;
  var throttledUiUpdateCount = 0;
  var scheduledRenderCount = 0;
  var actualRenderCount = 0;
  var skippedRenderScheduleCount = 0;
  var buttonStateNoOpSkippedCount = 0;
  var viewModelNoOpSkippedCount = 0;
  var renderCoalescedCount = 0;
  var loadingRenderSuppressedCount = 0;
  var lastRenderDelayMs = 0;
  var domWriteCount = 0;
  var noOpDomWriteSkippedCount = 0;
  var renderReasonsLastRun = [];
  var modalUnmountCount = 0;
  var buttonUnmountCount = 0;
  var navigationIntervalId = null;
  var navigationObserver = null;
  var titleObserver = null;
  var topFrameObserver = null;
  var frameScansCount = 0;
  var gFormPollsCount = 0;
  var debugTextBuiltDuringExtraction = false;
  var extractionStartedAt = 0;
  var firstModalUpdateAt = 0;
  var finalLabelAt = 0;
  var fallbackStartedAt = 0;
  var oldFrameReportsClearedOnNavigation = false;
  var duplicateChildReportsSkippedCount = 0;
  var frameScansStoppedAfterFallback = false;
  var gFormPollsStoppedAfterFallback = false;
  var staleGuard = {
    ignoredCount: 0,
    ignoredReasons: [],
    rawChildExtractionReports: 0,
    acceptedChildExtractionReports: 0,
    acceptedChildInsertedIntoFrameReports: false,
    selectedAcceptedChildReport: false,
    selectedAcceptedChildReason: "",
    previousTicketContext: null,
    newTicketContext: null,
    contextUpdatedBeforeChildValidation: false,
    staleExpectedContextCorrected: false,
    staleExpectedContextCorrectionReason: "",
    childReportDecisions: []
  };
  var SUCCESS_CACHE_TTL = 10 * 60 * 1000;
  var NEGATIVE_CACHE_TTL = 30 * 60 * 1000;
  var MAX_CONCURRENT_API_CALLS = 3;
  var messagingDiagnostics = {
    requestExtractionSent: false,
    requestExtractionSentAt: "",
    childExtractionReportReceived: false,
    childExtractionReportReceivedAt: "",
    childExtractionFieldsCount: 0,
    topReceivedChildExtractionReport: false
  };
  var childDiagnostics = {
    childReceivedRequestExtraction: false,
    childExtractionAttempted: false,
    childExtractionError: "",
    childExtractionFieldsCount: 0,
    childExtractionReportPosted: false,
    childExtractionReportSent: false
  };
  var childExtractionRequest = null;
  var serviceNowTokenCache = { token: "", source: "", expires: 0, lastScTaskToken: "" };
  var apiAuthDebug = makeEmptyApiAuthDebug();

  function makeEmptyScTaskFallbackDebug() {
    return {
      attempted: false,
      trigger: "",
      taskSysId: "",
      apiPath: "",
      credentialsIncludeUsed: false,
      userTokenFound: false,
      userTokenSource: "",
      httpStatus: "",
      contentType: "",
      responseLookedLikeJson: false,
      number: "",
      requestItemDisplay: "",
      requestItemSysId: "",
      assignmentGroupDisplay: "",
      requestedForDisplay: "",
      requestedForSysId: "",
      accepted: false,
      rejectionReason: "",
      errorMessage: "",
      acceptedReason: "",
      requestedForSource: ""
    };
  }

  function makeEmptyApiAuthDebug() {
    return {
      sharedFetchHelperUsed: false,
      scTaskTokenSource: "",
      ritmTokenSource: "",
      sameTokenReused: false,
      ritmFirstAttemptStatus: "",
      ritmRetryAttempted: false,
      ritmRetryStatus: "",
      responseLookedLikeLoginHtml: false,
      authWarningShown: false,
      automaticSignInRedirectAttempted: false
    };
  }

  function makeEmptyExtractionPipelineDebug() {
    return {
      trigger: "",
      forceRefresh: false,
      pipelineStepUsed: "",
      bridgeLoaded: false,
      bridgeValuesPresent: false,
      scTaskFallbackAttempted: false,
      scTaskFallbackAccepted: false,
      ritmLookupAttempted: false,
      finalExtractionCompleted: false,
      reasonIfNotCompleted: ""
    };
  }

  function makeEmptyModalDataBindingDebug() {
    return {
      trigger: "",
      finalExtractionCompleted: false,
      currentLabelDataAssigned: false,
      modalModeBeforeExtraction: "",
      modalModeAfterExtraction: "",
      labelRowsRenderedAfterFinalData: false,
      renderedSctaskNumber: "",
      renderedUser: "",
      renderedModel: "",
      renderedSerial: "",
      renderSource: ""
    };
  }

  function makeEmptyRetryHandlerDebug() {
    return {
      retryClicked: false,
      bypassedReadinessGuard: false,
      oldExtractionAborted: false,
      taskSysIdFound: false,
      taskSysIdSource: "",
      taskSysId: "",
      scTaskFallbackAttemptedFromRetry: false,
      retryStoppedByLoadingGuard: false,
      retryErrorReason: ""
    };
  }

  function makeEmptyRelatedSctaskLookupDebug() {
    return {
      attempted: false,
      ritmSysId: "",
      apiPath: "",
      httpStatus: "",
      contentType: "",
      responseLookedLikeJson: false,
      resultsCount: 0,
      desktopCandidatesCount: 0,
      selectedSctaskNumber: "",
      selectedSctaskSysId: "",
      errorMessage: ""
    };
  }

  function makeEmptySmoothPerfDebug() {
    return {
      smoothModeEnabled: SMOOTH_MODE_ENABLED,
      idleObserversActiveCount: 0,
      readinessTimersActiveCount: 0,
      mutationObserversActiveCount: 0,
      frameScansCount: 0,
      gFormPollsCount: 0,
      debugVerboseMode: false,
      debugTextBuiltDuringExtraction: false,
      cleanupCompleted: false,
      activeTimersAfterExtraction: 0,
      activeObserversAfterExtraction: 0,
      fallbackStartedImmediately: false,
      fallbackDelayedByMs: 0,
      timeToFirstModalUpdateMs: 0,
      timeToFinalLabelMs: 0,
      oldFrameReportsClearedOnNavigation: false,
      duplicateChildReportsSkippedCount: 0,
      historicalChildReportsRetainedCount: 0,
      frameScansStoppedAfterFallback: false,
      gFormPollsStoppedAfterFallback: false,
      currentTicketChildReportsCount: 0,
      oldTicketChildReportsCount: 0
    };
  }

  function refreshSmoothPerfDebug() {
    if (!smoothPerfDebug) {
      smoothPerfDebug = makeEmptySmoothPerfDebug();
    }
    var debugPanel = document.getElementById("sdlg-debug");
    smoothPerfDebug.smoothModeEnabled = SMOOTH_MODE_ENABLED;
    smoothPerfDebug.idleObserversActiveCount = (navigationIntervalId ? 1 : 0) +
      (navigationObserver ? 1 : 0) +
      (titleObserver ? 1 : 0) +
      (topFrameObserver ? 1 : 0);
    smoothPerfDebug.readinessTimersActiveCount = readinessPollingTimer ? 1 : 0;
    smoothPerfDebug.mutationObserversActiveCount = (navigationObserver ? 1 : 0) +
      (titleObserver ? 1 : 0) +
      (topFrameObserver ? 1 : 0);
    smoothPerfDebug.frameScansCount = frameScansCount;
    smoothPerfDebug.gFormPollsCount = gFormPollsCount;
    smoothPerfDebug.oldFrameReportsClearedOnNavigation = !!oldFrameReportsClearedOnNavigation;
    smoothPerfDebug.duplicateChildReportsSkippedCount = duplicateChildReportsSkippedCount;
    smoothPerfDebug.frameScansStoppedAfterFallback = !!frameScansStoppedAfterFallback;
    smoothPerfDebug.gFormPollsStoppedAfterFallback = !!gFormPollsStoppedAfterFallback;
    smoothPerfDebug.currentTicketChildReportsCount = countChildReportsForCurrentTicket(true);
    smoothPerfDebug.oldTicketChildReportsCount = countChildReportsForCurrentTicket(false);
    smoothPerfDebug.historicalChildReportsRetainedCount = smoothPerfDebug.oldTicketChildReportsCount;
    smoothPerfDebug.debugVerboseMode = !!(debugPanel && !debugPanel.hidden);
    smoothPerfDebug.debugTextBuiltDuringExtraction = !!debugTextBuiltDuringExtraction;
    smoothPerfDebug.activeTimersAfterExtraction = countActiveExtensionTimers();
    smoothPerfDebug.activeObserversAfterExtraction = countActiveExtensionObservers();
    return smoothPerfDebug;
  }

  function init() {
    if (!document.body) {
      window.setTimeout(init, 150);
      return;
    }
    window.addEventListener("message", onWindowMessage);
    sendBootReport();
    if (FAST_MODE_ENABLED && !shouldActivateFrame()) {
      return;
    }
    if (!isTopFrame() && shouldActivateFrame()) {
      requestBridgeReport();
    }
    if (isTopFrame()) {
      ticketContext = buildTicketContext();
      lastObservedTopUrl = ticketContext.topUrl;
      lastObservedTitle = ticketContext.topDocumentTitle;
      lastObservedTaskSysId = ticketContext.expectedTaskSysId;
      if (isDirectClassicScTaskPage()) {
        requestBridgeReport();
      }
      injectFloatingButton();
      observeTopFrame();
      startNavigationWatcher();
    }
  }

  function shouldActivateFrame() {
    if (isTopFrame()) {
      return true;
    }
    return /sc_task\.do/i.test(location.href) ||
      /sc_req_item\.do/i.test(location.href) ||
      window.name === "gsft_main" ||
      containsScTaskForm(document) ||
      !!(bridgeReport && bridgeReport.hasGForm) ||
      /SCTASK\d+/i.test(document.title || "");
  }

  function onWindowMessage(event) {
    var data = event.data || {};
    if (!data || typeof data !== "object") {
      return;
    }
    if (data.source === BRIDGE_SOURCE) {
      bridgeReport = normalizeBridgeReport(data);
      sendBootReport();
      if (collectionActive) {
        sendFrameReportSoon(25);
        sendExtractionReportSoon(25);
      }
      return;
    }
    if (data.source === STOP_COLLECTION_SOURCE) {
      collectionActive = false;
      childExtractionRequest = null;
      return;
    }
    if (data.source === FRAME_REQUEST_SOURCE || data.source === EXTRACTION_REQUEST_SOURCE) {
      collectionActive = true;
      if (data.source === EXTRACTION_REQUEST_SOURCE) {
        childDiagnostics.childReceivedRequestExtraction = true;
        childExtractionRequest = data.request || null;
      }
      sendBootReport();
      requestBridgeReport();
      if (shouldActivateFrame()) {
        sendFrameReportSoon(50);
        sendFrameReportSoon(600);
        sendExtractionReportSoon(120);
        sendExtractionReportSoon(900);
      }
      return;
    }
    if (isTopFrame() && (data.source === FRAME_BOOT_SOURCE || data.source === BOOT_REPORT_SOURCE) && data.boot) {
      storeBootReport(data.boot);
      return;
    }
    if (isTopFrame() && data.source === FRAME_REPORT_SOURCE && data.report) {
      storeFrameReport(data.report);
      return;
    }
    if (isTopFrame() && data.source === EXTRACTION_REPORT_SOURCE && data.report) {
      storeFrameReport(normalizeExternalExtractionReport(data.report));
      return;
    }
    if (isTopFrame() && data.source === READINESS_REPORT_SOURCE && data.report) {
      storeReadinessReport(data.report);
    }
  }

  function isTopFrame() {
    return window.top === window;
  }

  function containsScTaskForm(doc) {
    try {
      return !!(doc && doc.querySelector && (
        doc.querySelector('form[action*="sc_task.do"]') ||
        doc.querySelector('input[name="sys_target"][value*="sc_task"]') ||
        doc.querySelector('input[name="sysparm_query"][value*="sc_task"]') ||
        doc.querySelector('[data-table="sc_task"]')
      ));
    } catch (ignoreFormCheck) {
      return false;
    }
  }

  function isDirectClassicScTaskPage(url) {
    var pageInfo = detectServiceNowPage(url || location.href);
    return pageInfo.pageType === "sc_task" &&
      !/\/now\/nav\/ui\/classic/i.test(cleanValue(url || location.href)) &&
      !!pageInfo.currentSysId;
  }

  function isUnifiedNavigationPage(url) {
    return /\/now\/nav\/ui\/classic/i.test(cleanValue(url || location.href));
  }

  function buildTicketContext() {
    var pageInfo = detectServiceNowPage(location.href);
    return {
      topUrl: location.href,
      topDocumentTitle: document.title || "",
      expectedSctaskNumber: findTicketNumber(document.title || ""),
      expectedTaskSysId: pageInfo.pageType === "sc_task" ? pageInfo.currentSysId : "",
      expectedRitmSysId: pageInfo.pageType === "sc_req_item" ? pageInfo.currentSysId : "",
      pageType: pageInfo.pageType,
      currentSysId: pageInfo.currentSysId,
      topPathname: pageInfo.topPathname,
      decodedTargetPathname: pageInfo.decodedTargetPathname,
      createdAt: new Date().toISOString()
    };
  }

  function cloneTicketContext(context) {
    return {
      topUrl: context && context.topUrl || "",
      topDocumentTitle: context && context.topDocumentTitle || "",
      expectedSctaskNumber: context && context.expectedSctaskNumber || "",
      expectedTaskSysId: context && context.expectedTaskSysId || "",
      expectedRitmSysId: context && context.expectedRitmSysId || "",
      pageType: context && context.pageType || "unknown",
      currentSysId: context && context.currentSysId || "",
      topPathname: context && context.topPathname || "",
      decodedTargetPathname: context && context.decodedTargetPathname || "",
      createdAt: context && context.createdAt || ""
    };
  }

  function reconcileTicketContext(nextContext, previousContext, reason) {
    nextContext = nextContext || buildTicketContext();
    previousContext = previousContext || ticketContext || null;
    if (!previousContext) {
      return nextContext;
    }
    var previousSysId = cleanValue(previousContext.expectedTaskSysId).toLowerCase();
    var nextSysId = cleanValue(nextContext.expectedTaskSysId).toLowerCase();
    var previousSctask = cleanValue(previousContext.expectedSctaskNumber).toUpperCase();
    var nextSctask = cleanValue(nextContext.expectedSctaskNumber).toUpperCase();
    if (nextSysId && previousSysId && nextSysId !== previousSysId) {
      staleGuard.previousTicketContext = cloneTicketContext(previousContext);
      staleGuard.newTicketContext = cloneTicketContext(nextContext);
      if (nextSctask && previousSctask && nextSctask === previousSctask) {
        nextContext.expectedSctaskNumber = "";
        staleGuard.staleExpectedContextCorrected = true;
        staleGuard.staleExpectedContextCorrectionReason = reason || "top URL sys_id changed while document.title still had previous SCTASK";
      }
    } else if (nextSysId && previousSysId && nextSysId === previousSysId && nextSctask && staleGuard.staleExpectedContextCorrected) {
      if (previousSctask && previousSctask !== nextSctask) {
        nextContext.expectedSctaskNumber = previousContext.expectedSctaskNumber;
        staleGuard.staleExpectedContextCorrectionReason = staleGuard.staleExpectedContextCorrectionReason || "preserved corrected SCTASK while document.title lagged behind current sys_id";
      } else if (!previousSctask) {
        nextContext.expectedSctaskNumber = "";
        staleGuard.staleExpectedContextCorrectionReason = staleGuard.staleExpectedContextCorrectionReason || "kept SCTASK blank until a matching child/sc_task report supplied it";
      }
    }
    return nextContext;
  }

  function correctTicketContextFromReport(report, reason) {
    if (!isTopFrame() || !report) {
      return;
    }
    var liveContext = reconcileTicketContext(buildTicketContext(), ticketContext, reason);
    var reportTicket = cleanValue(fieldValue(report.fields, "ticketNumber")).toUpperCase();
    var reportSysId = cleanValue(report.frameTaskSysId).toLowerCase();
    var expectedSysId = cleanValue(liveContext.expectedTaskSysId).toLowerCase();
    if (expectedSysId && reportSysId && reportSysId === expectedSysId && reportTicket) {
      if (!liveContext.expectedSctaskNumber || cleanValue(liveContext.expectedSctaskNumber).toUpperCase() !== reportTicket) {
        staleGuard.staleExpectedContextCorrected = true;
        staleGuard.staleExpectedContextCorrectionReason = reason || "matching sys_id report supplied current SCTASK number";
        liveContext.expectedSctaskNumber = reportTicket;
      }
    }
    ticketContext = liveContext;
    staleGuard.newTicketContext = cloneTicketContext(ticketContext);
    staleGuard.contextUpdatedBeforeChildValidation = true;
    if (activeExtractionRequest) {
      activeExtractionRequest.expectedSctaskNumber = ticketContext.expectedSctaskNumber || "";
      activeExtractionRequest.expectedTaskSysId = ticketContext.expectedTaskSysId || "";
      activeExtractionRequest.topUrl = ticketContext.topUrl || "";
    }
  }

  function makeRequestId() {
    return "sdlg-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function parseTaskSysIdFromUrl(url) {
    var pageInfo = detectServiceNowPage(url || "");
    return pageInfo.pageType === "sc_task" ? pageInfo.currentSysId : "";
  }

  function parseRitmSysIdFromUrl(url) {
    var pageInfo = detectServiceNowPage(url || "");
    return pageInfo.pageType === "sc_req_item" ? pageInfo.currentSysId : "";
  }

  function detectServiceNowPage(url) {
    var raw = String(url || "");
    var decoded = decodeRepeated(raw);
    var topPathname = "";
    try {
      topPathname = new URL(raw, location.origin).pathname || "";
    } catch (ignoreUrlParse) {
      topPathname = "";
    }
    var targetPath = "";
    var targetMatch = decoded.match(/\/params\/target\/([^?#]+)/i) || decoded.match(/\/target\/([^?#]+)/i);
    if (targetMatch) {
      targetPath = cleanValue(targetMatch[1]);
    } else {
      var directMatch = decoded.match(/\/(sc_task|sc_req_item)\.do/i);
      targetPath = directMatch ? "/" + directMatch[1] + ".do" : "";
    }
    var pageType = "unknown";
    if (/\/sc_task\.do/i.test(decoded) || /(^|\/)sc_task\.do/i.test(targetPath)) {
      pageType = "sc_task";
    } else if (/\/sc_req_item\.do/i.test(decoded) || /(^|\/)sc_req_item\.do/i.test(targetPath)) {
      pageType = "sc_req_item";
    }
    var sysId = "";
    var pageSpecificMatch = decoded.match(new RegExp((pageType === "sc_req_item" ? "sc_req_item" : "sc_task") + "\\.do[\\s\\S]*?[?&]sys_id=([0-9a-f]{32})", "i"));
    if (pageType !== "unknown" && pageSpecificMatch) {
      sysId = pageSpecificMatch[1].toLowerCase();
    } else if (pageType !== "unknown") {
      var anyMatch = decoded.match(/[?&]sys_id=([0-9a-f]{32})/i);
      sysId = anyMatch ? anyMatch[1].toLowerCase() : "";
    }
    return {
      rawUrl: raw,
      decodedUrl: decoded,
      topPathname: topPathname,
      decodedTargetPathname: targetPath,
      pageType: pageType,
      currentSysId: sysId
    };
  }

  function decodeRepeated(value) {
    var decoded = String(value || "");
    for (var i = 0; i < 2; i++) {
      try {
        var next = decodeURIComponent(decoded);
        if (next === decoded) {
          break;
        }
        decoded = next;
      } catch (ignoreDecode) {
        break;
      }
    }
    return decoded;
  }

  function findCurrentTaskSysIdForRetry() {
    var context = reconcileTicketContext(buildTicketContext(), ticketContext, "retry sys_id lookup");
    ticketContext = context;
    if (context.pageType === "sc_req_item") {
      return { sysId: "", source: "current page is RITM" };
    }
    var topSysId = context.expectedTaskSysId || parseTaskSysIdFromUrl(location.href);
    if (topSysId) {
      return {
        sysId: topSysId,
        source: isDirectClassicScTaskPage(context.topUrl || location.href) ? "direct classic top URL" : "top URL or decoded target URL"
      };
    }
    var reports = [];
    if (readyReport) { reports.push({ report: readyReport, source: "ready report" }); }
    if (selectedReport) { reports.push({ report: selectedReport, source: "selected frame report" }); }
    allStoredFrameReports().forEach(function (report) {
      reports.push({ report: report, source: "stored frame report" });
    });
    for (var i = 0; i < reports.length; i++) {
      var report = reports[i].report || {};
      var reportSysId = cleanValue(report.frameTaskSysId || fieldValue(report.fields, "ticketSysId") || "");
      if (isSysId(reportSysId)) {
        return { sysId: reportSysId, source: reports[i].source };
      }
      var frameUrlSysId = parseTaskSysIdFromUrl(report.frameUrl || "");
      if (frameUrlSysId) {
        return { sysId: frameUrlSysId, source: reports[i].source + " URL" };
      }
    }
    var bootKeys = Object.keys(bootReports);
    for (var j = 0; j < bootKeys.length; j++) {
      var boot = bootReports[bootKeys[j]] || {};
      var bootSysId = parseTaskSysIdFromUrl(boot.frameUrl || "");
      if (bootSysId) {
        return { sysId: bootSysId, source: "child frame URL" };
      }
    }
    return { sysId: "", source: "" };
  }

  function sendBootReport() {
    var boot = makeBootReport();
    if (isTopFrame()) {
      storeBootReport(boot);
    } else {
      try {
        window.top.postMessage({ source: FRAME_BOOT_SOURCE, boot: boot }, "*");
        window.top.postMessage({ source: BOOT_REPORT_SOURCE, boot: boot }, "*");
      } catch (ignoreBootPost) {}
    }
  }

  function makeBootReport() {
    var continuing = shouldActivateFrame();
    return {
      frameId: FRAME_ID,
      frameUrl: location.href,
      isTop: isTopFrame(),
      windowName: window.name || "",
      documentTitle: document.title || "",
      documentReadyState: document.readyState || "",
      hasParent: window.parent !== window,
      hasGFormAtBoot: !!(bridgeReport && bridgeReport.hasGForm),
      reasonForContinuing: continuing ? bootReason() : "",
      reasonForExiting: continuing ? "" : "not sc_task.do, not gsft_main, no SCTASK title, no g_form bridge"
    };
  }

  function bootReason() {
    if (isTopFrame()) { return "top frame hosts UI"; }
    if (/sc_task\.do/i.test(location.href)) { return "URL contains sc_task.do"; }
    if (/sc_req_item\.do/i.test(location.href)) { return "URL contains sc_req_item.do"; }
    if (window.name === "gsft_main") { return "window.name is gsft_main"; }
    if (containsScTaskForm(document)) { return "document contains sc_task form"; }
    if (bridgeReport && bridgeReport.hasGForm) { return "g_form bridge reports g_form"; }
    if (/SCTASK\d+/i.test(document.title || "")) { return "document.title contains SCTASK"; }
    return "unknown";
  }

  function injectFloatingButton() {
    var existingRoot = document.getElementById(UI_ROOT_ID);
    var existingButton = document.getElementById(UI_BUTTON_ID) || document.getElementById(APP_ID + "-generate-button");
    dedupeUiInstances(UI_ROOT_ID);
    dedupeUiInstances(UI_BUTTON_ID);
    if (existingRoot && existingButton) {
      updateGenerateButtonText();
      return;
    }
    var root = existingRoot || document.createElement("div");
    root.id = UI_ROOT_ID;
    var button = existingButton || document.createElement("button");
    if (!existingRoot) {
      rootCreatedCount += 1;
    }
    if (!existingButton) {
      buttonCreatedCount += 1;
    }
    button.id = UI_BUTTON_ID;
    button.type = "button";
    ensureButtonParts(button);
    if (!button.dataset.sdlgClickBound) {
      button.addEventListener("click", handleGenerateClick);
      button.dataset.sdlgClickBound = "true";
    }
    if (button.parentElement !== root) {
      root.appendChild(button);
    }
    if (!existingRoot) {
      document.body.appendChild(root);
    }
    renderUIOnce(["initial button mount"]);
  }

  function dedupeUiInstances(id) {
    var nodes = Array.prototype.slice.call(document.querySelectorAll("#" + id));
    nodes.slice(1).forEach(function (node) {
      if (id === UI_BUTTON_ID) {
        buttonUnmountCount += 1;
      } else if (id === UI_MODAL_ID) {
        modalUnmountCount += 1;
      }
      node.remove();
    });
  }

  function handleGenerateClick() {
    lastClickTimestamp = new Date().toISOString();
    ticketContext = reconcileTicketContext(buildTicketContext(), ticketContext, "Generate clicked");
    if (ticketContext && ticketContext.pageType === "sc_req_item") {
      showRitmPageMessage();
      return;
    }
    var readiness = getUiReadiness();
    if (!readiness.canGenerate) {
      clickIgnoredBecauseLoading = true;
      clickIgnoredBecauseRequiredFieldsMissing = !readiness.gFormRequiredFieldsReady && !readiness.tableApiFallbackSucceeded;
      if (readiness.loadingTimedOut) {
        readinessPollingStartedAt = Date.now();
        loadingGuardStartedAt = Date.now();
        loadingTimedOut = false;
        tableApiFallbackAttempted = false;
      }
      blankModalPrevented = true;
      setUiState(readiness.loadingTimedOut ? "error" : "waitingForFrame");
      renderInlineStatus(readiness.loadingTimedOut
        ? "ServiceNow is still loading. Try again after the form appears."
        : "Still loading SCTASK data...");
      updateGenerateButtonText();
      return;
    }
    runExtractionFromUi("Generate", false);
  }

  function observeTopFrame() {
    if (SMOOTH_MODE_ENABLED) {
      return;
    }
    var observer = new MutationObserver(function () {
      observerEventsDebounced += 1;
      if (uiObserverDebounce) {
        window.clearTimeout(uiObserverDebounce);
      }
      uiObserverDebounce = window.setTimeout(function () {
        if (!document.getElementById(UI_BUTTON_ID)) {
          injectFloatingButton();
        }
      }, 250);
    });
    topFrameObserver = observer;
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function startNavigationWatcher() {
    window.addEventListener("popstate", scheduleNavigationCheck);
    window.addEventListener("hashchange", scheduleNavigationCheck);
    if (!SMOOTH_MODE_ENABLED) {
      navigationObserver = new MutationObserver(scheduleNavigationCheck);
      navigationObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
    var title = document.querySelector("title");
    if (title && !SMOOTH_MODE_ENABLED) {
      titleObserver = new MutationObserver(scheduleNavigationCheck);
      titleObserver.observe(title, { childList: true, characterData: true, subtree: true });
    }
    navigationIntervalId = window.setInterval(function () {
      checkForTicketNavigationChange();
    }, SMOOTH_MODE_ENABLED ? 1000 : 500);
  }

  function scheduleNavigationCheck() {
    observerEventsDebounced += 1;
    if (navigationDebounce) {
      window.clearTimeout(navigationDebounce);
    }
    navigationDebounce = window.setTimeout(checkForTicketNavigationChange, SMOOTH_MODE_ENABLED ? 1000 : 500);
  }

  function checkForTicketNavigationChange() {
    var previousContext = ticketContext || buildTicketContext();
    var context = reconcileTicketContext(buildTicketContext(), previousContext, "navigation detected");
    if (context.topUrl === lastObservedTopUrl && context.topDocumentTitle === lastObservedTitle && context.expectedTaskSysId === lastObservedTaskSysId) {
      return;
    }
    lastObservedTopUrl = context.topUrl;
    lastObservedTitle = context.topDocumentTitle;
    lastObservedTaskSysId = context.expectedTaskSysId;
    handleTicketNavigation(context);
  }

  function handleTicketNavigation(context) {
    var previousContext = ticketContext || null;
    ticketContext = reconcileTicketContext(context, previousContext, "navigation handled before child validation");
    staleGuard.previousTicketContext = cloneTicketContext(previousContext);
    staleGuard.newTicketContext = cloneTicketContext(ticketContext);
    staleGuard.contextUpdatedBeforeChildValidation = true;
    latestNavigationAt = Date.now();
    loadingGuardStartedAt = Date.now();
    loadingTimedOut = false;
    clickIgnoredBecauseLoading = false;
    clickIgnoredBecauseRequiredFieldsMissing = false;
    tableApiFallbackAttempted = false;
    tableApiFallbackSucceeded = false;
    tableApiFallbackInProgress = false;
    scTaskFallbackDebug = makeEmptyScTaskFallbackDebug();
    readyReport = null;
    readinessPollingStartedAt = Date.now();
    ticketLoading = true;
    setUiState("navigating");
    clearRuntimeTicketState();
    updateGenerateButtonText();
    startReadinessPolling();
  }

  function clearRuntimeTicketState() {
    oldFrameReportsClearedOnNavigation = !!(
      Object.keys(frameReports).length ||
      Object.keys(acceptedChildReports).length ||
      staleGuard.childReportDecisions.length ||
      staleGuard.ignoredReasons.length
    );
    selectedReport = null;
    currentState = null;
    currentLabelData = null;
    modalDataBindingDebug = makeEmptyModalDataBindingDebug();
    frameReports = {};
    acceptedChildReports = {};
    bootReports = {};
    staleGuard.ignoredCount = 0;
    staleGuard.ignoredReasons = [];
    staleGuard.rawChildExtractionReports = 0;
    staleGuard.acceptedChildExtractionReports = 0;
    staleGuard.acceptedChildInsertedIntoFrameReports = false;
    staleGuard.selectedAcceptedChildReport = false;
    staleGuard.selectedAcceptedChildReason = "";
    staleGuard.childReportDecisions = [];
    activeExtractionRequest = null;
    latestRequestId = "";
    collectionActive = false;
    lastDebugRenderedForState = null;
    markOpenModalStale();
  }

  function startReadinessPolling() {
    if (!isTopFrame()) {
      return;
    }
    if (SMOOTH_MODE_ENABLED) {
      stopReadinessPolling();
      return;
    }
    if (readinessPollingTimer) {
      window.clearTimeout(readinessPollingTimer);
    }
    readinessPollingTimer = window.setTimeout(pollReadinessOnce, 150);
  }

  function stopReadinessPolling() {
    if (readinessPollingTimer) {
      window.clearTimeout(readinessPollingTimer);
      readinessPollingTimer = null;
    }
  }

  function pollReadinessOnce() {
    readinessPollingTimer = null;
    if (!isTopFrame()) {
      return;
    }
    ticketContext = reconcileTicketContext(buildTicketContext(), ticketContext, "readiness polling");
    requestLightweightReadiness();
    var readiness = getUiReadiness();
    updateGenerateButtonText();
    if (readiness.minimumReady) {
      setUiState("idle");
      return;
    }
    var elapsedMs = Date.now() - readinessPollingStartedAt;
    if (elapsedMs >= 3000 && ticketContext.expectedTaskSysId && !tableApiFallbackAttempted && !tableApiFallbackInProgress) {
      fetchScTaskFallback(ticketContext.expectedTaskSysId, "automatic after 3s").then(function () {
        updateGenerateButtonText();
        if (!getUiReadiness().minimumReady) {
          startReadinessPolling();
        }
      });
      return;
    }
    if (elapsedMs > 8000) {
      loadingTimedOut = true;
      setUiState("error");
      updateGenerateButtonText();
      return;
    }
    readinessPollingTimer = window.setTimeout(pollReadinessOnce, 500);
  }

  function requestLightweightReadiness() {
    broadcastToFrames(window, {
      source: READINESS_REQUEST_SOURCE,
      request: buildPassiveExtractionRequest()
    });
    requestBridgeReport();
  }

  function abortCurrentExtractionForRetry() {
    var hadActiveWork = !!(extractionInProgress || collectionActive || readinessPollingTimer || activeExtractionRequest);
    if (readinessPollingTimer) {
      window.clearTimeout(readinessPollingTimer);
      readinessPollingTimer = null;
    }
    collectionActive = false;
    activeExtractionRequest = null;
    childExtractionRequest = null;
    extractionInProgress = false;
    loadingTimedOut = false;
    ticketLoading = false;
    clickIgnoredBecauseLoading = false;
    clickIgnoredBecauseRequiredFieldsMissing = false;
    duplicateClickIgnored = false;
    lastLoadingStatusMessage = "";
    renderInlineStatus("");
    return hadActiveWork;
  }

  function cleanupAfterExtraction() {
    stopReadinessPolling();
    stopFrameCollectionAfterFallback();
    collectionActive = false;
    childExtractionRequest = null;
    activeExtractionRequest = null;
    if (navigationDebounce) {
      window.clearTimeout(navigationDebounce);
      navigationDebounce = null;
    }
    if (uiObserverDebounce) {
      window.clearTimeout(uiObserverDebounce);
      uiObserverDebounce = null;
    }
    if (pendingUiUpdateTimer && !renderScheduled) {
      window.clearTimeout(pendingUiUpdateTimer);
      pendingUiUpdateTimer = null;
    }
    loadingGuardStartedAt = Date.now();
    loadingTimedOut = false;
    lastLoadingStatusMessage = "";
    smoothPerfDebug.cleanupCompleted = true;
    refreshSmoothPerfDebug();
  }

  function stopFrameCollectionAfterFallback() {
    collectionActive = false;
    childExtractionRequest = null;
    frameScansStoppedAfterFallback = true;
    gFormPollsStoppedAfterFallback = true;
    pruneStoredReportsForCurrentTicket();
    try {
      broadcastToFrames(window, { source: STOP_COLLECTION_SOURCE });
    } catch (ignoreStopBroadcast) {}
  }

  function countActiveExtensionTimers() {
    return (readinessPollingTimer ? 1 : 0) +
      (navigationDebounce ? 1 : 0) +
      (uiObserverDebounce ? 1 : 0) +
      (pendingUiUpdateTimer ? 1 : 0);
  }

  function countActiveExtensionObservers() {
    return (topFrameObserver ? 1 : 0) +
      (navigationObserver ? 1 : 0) +
      (titleObserver ? 1 : 0);
  }

  function updateGenerateButtonText(reason) {
    var viewModel = getUIViewModel();
    var buttonModel = serializeButtonViewModel(viewModel);
    if (buttonModel === lastButtonViewModel && (viewModel.key === lastUIViewModel || viewModel.key === lastScheduledUIViewModel)) {
      buttonStateNoOpSkippedCount += 1;
      return;
    }
    if (viewModel.key === lastUIViewModel || viewModel.key === lastScheduledUIViewModel) {
      viewModelNoOpSkippedCount += 1;
      lastButtonViewModel = buttonModel;
      return;
    }
    scheduleRender(typeof reason === "string" ? reason : "button state requested", viewModel);
  }

  function scheduleRender(reason, viewModel) {
    if (!isTopFrame()) {
      return;
    }
    viewModel = viewModel || getUIViewModel();
    if (viewModel.key === lastUIViewModel || viewModel.key === lastScheduledUIViewModel) {
      viewModelNoOpSkippedCount += 1;
      return;
    }
    pendingUIViewModel = viewModel;
    lastScheduledUIViewModel = viewModel.key;
    pendingRenderReasons[reason || "unspecified"] = true;
    if (renderScheduled) {
      skippedRenderScheduleCount += 1;
      renderCoalescedCount += 1;
      return;
    }
    renderScheduled = true;
    scheduledRenderCount += 1;
    throttledUiUpdateCount += 1;
    var now = Date.now();
    var delay = 250;
    var loadingVisual = isLoadingUIViewModel(viewModel);
    if (loadingVisual && now - lastLoadingVisualRenderAt < 1000) {
      delay = Math.max(delay, 1000 - (now - lastLoadingVisualRenderAt));
      loadingRenderSuppressedCount += 1;
    }
    lastRenderDelayMs = delay;
    var run = function () {
      pendingUiUpdateTimer = null;
      renderScheduled = false;
      var reasons = Object.keys(pendingRenderReasons);
      pendingRenderReasons = {};
      renderUIOnce(reasons);
    };
    if (typeof requestAnimationFrame === "function") {
      pendingUiUpdateTimer = window.setTimeout(function () {
        requestAnimationFrame(run);
      }, delay);
    } else {
      pendingUiUpdateTimer = window.setTimeout(run, delay);
    }
  }

  function renderUIOnce(reasons) {
    lastUiVisualUpdateAt = Date.now();
    actualRenderCount += 1;
    uiRenderCount = actualRenderCount;
    renderReasonsLastRun = reasons || [];
    var viewModel = pendingUIViewModel || getUIViewModel();
    pendingUIViewModel = null;
    if (viewModel.key === lastUIViewModel) {
      viewModelNoOpSkippedCount += 1;
      return;
    }
    if (viewModel.uiState === "idle" && uiState !== "idle") {
      uiState = "idle";
      ticketLoading = false;
    }
    var button = document.getElementById(UI_BUTTON_ID);
    if (button) {
      ensureButtonParts(button);
      setDomText(button.querySelector(".sdlg-button-label"), viewModel.buttonText);
      setDomDataset(button.querySelector(".sdlg-button-spinner"), "active", viewModel.buttonBusy ? "true" : "false");
      setDomProperty(button, "disabled", viewModel.buttonDisabled);
      setDomAttribute(button, "data-ui-state", viewModel.uiState);
      var ariaDisabled = button.disabled ? "true" : "false";
      setDomAttribute(button, "aria-disabled", ariaDisabled);
      setDomAttribute(button, "aria-busy", viewModel.buttonBusy ? "true" : "false");
    }
    lastUIViewModel = viewModel.key;
    lastScheduledUIViewModel = viewModel.key;
    lastButtonViewModel = serializeButtonViewModel(viewModel);
    if (isLoadingUIViewModel(viewModel)) {
      lastLoadingVisualRenderAt = lastUiVisualUpdateAt;
    }
  }

  function setUiState(nextState) {
    if (uiState === nextState) {
      duplicateStateUpdateSkippedCount += 1;
      return;
    }
    uiState = nextState;
    uiStateChangeCount += 1;
    scheduleRender("ui state changed to " + nextState);
  }

  function ensureButtonParts(button) {
    if (!button.querySelector(".sdlg-button-spinner")) {
      var spinner = document.createElement("span");
      spinner.className = "sdlg-button-spinner";
      spinner.setAttribute("aria-hidden", "true");
      spinner.dataset.active = "false";
      button.appendChild(spinner);
      domWriteCount += 1;
    }
    if (!button.querySelector(".sdlg-button-label")) {
      var label = document.createElement("span");
      label.className = "sdlg-button-label";
      button.appendChild(label);
      domWriteCount += 1;
    }
  }

  function getUIViewModel() {
    var readiness = getUiReadiness();
    var visualState = getVisualUiState(readiness);
    var buttonView = getGenerateButtonView(readiness, visualState);
    var modal = document.getElementById(UI_MODAL_ID);
    var modalOpen = !!(modal && !modal.hidden);
    var modalMode = modal ? (modal.dataset.sdlgMode || "") : "";
    var modalSubtitle = modal ? cleanValue((modal.querySelector(".sdlg-status-subtitle") || {}).textContent || "") : "";
    var modalStatusText = modal ? cleanValue((modal.querySelector(".sdlg-status-message") || {}).textContent || "") : "";
    var labelState = currentLabelData || currentState;
    var hasLabelData = !!(labelState && stateReadyForCompletedLabel(labelState));
    var model = {
      uiState: visualState,
      buttonText: buttonView.label,
      buttonDisabled: extractionInProgress || !readiness.canGenerate,
      buttonBusy: buttonView.busy,
      buttonClassName: visualState,
      buttonVisible: !!document.getElementById(UI_BUTTON_ID),
      modalOpen: modalOpen,
      modalMode: modalMode,
      modalTitle: modalOpen ? "Desktop Label" : "",
      modalSubtitle: modalSubtitle,
      modalStatusText: modalStatusText,
      hasLabelData: hasLabelData,
      errorMessage: modalMode.indexOf("status:error") === 0 ? modalStatusText : ""
    };
    model.key = serializeUIViewModel(model);
    return model;
  }

  function getVisualUiState(readiness) {
    if (readiness && readiness.minimumReady && !extractionInProgress && (uiState === "navigating" || uiState === "waitingForFrame")) {
      return "idle";
    }
    return uiState;
  }

  function serializeUIViewModel(model) {
    return [
      model.uiState,
      model.buttonText,
      model.buttonDisabled ? "1" : "0",
      model.buttonBusy ? "1" : "0",
      model.buttonClassName,
      model.buttonVisible ? "1" : "0",
      model.modalOpen ? "1" : "0",
      model.modalMode,
      model.modalTitle,
      model.modalSubtitle,
      model.modalStatusText,
      model.hasLabelData ? "1" : "0",
      model.errorMessage
    ].join("\u001f");
  }

  function serializeButtonViewModel(model) {
    return [
      model.buttonText,
      model.buttonDisabled ? "1" : "0",
      model.buttonBusy ? "1" : "0",
      model.buttonClassName,
      model.buttonVisible ? "1" : "0"
    ].join("\u001f");
  }

  function isLoadingUIViewModel(model) {
    return model && /^(navigating|waitingForFrame|waitingForFormData|extracting)$/.test(model.uiState);
  }

  function rememberCurrentUIViewModel() {
    var model = getUIViewModel();
    lastUIViewModel = model.key;
    lastScheduledUIViewModel = model.key;
    lastButtonViewModel = serializeButtonViewModel(model);
    if (renderScheduled && pendingUiUpdateTimer && pendingUIViewModel && pendingUIViewModel.key === model.key) {
      window.clearTimeout(pendingUiUpdateTimer);
      pendingUiUpdateTimer = null;
      pendingUIViewModel = null;
      pendingRenderReasons = {};
      renderScheduled = false;
      renderCoalescedCount += 1;
    }
  }

  function getGenerateButtonView(readiness, visualState) {
    readiness = readiness || getUiReadiness();
    visualState = visualState || uiState;
    var label = "Generate Desktop Label";
    if (!readiness.canGenerate || visualState === "navigating") {
      label = "Loading SCTASK...";
    } else if (visualState === "waitingForFrame" || visualState === "waitingForFormData") {
      label = "Waiting for SCTASK...";
    } else if (visualState === "extracting") {
      label = "Preparing label...";
    }
    return { label: label, busy: extractionInProgress };
  }

  function setDomText(element, value) {
    if (!element) {
      return;
    }
    value = value == null ? "" : String(value);
    if (element.textContent === value) {
      noOpDomWriteSkippedCount += 1;
      return;
    }
    element.textContent = value;
    domWriteCount += 1;
  }

  function setDomAttribute(element, name, value) {
    if (!element) {
      return;
    }
    value = value == null ? "" : String(value);
    if (element.getAttribute(name) === value) {
      noOpDomWriteSkippedCount += 1;
      return;
    }
    element.setAttribute(name, value);
    domWriteCount += 1;
  }

  function setDomDataset(element, name, value) {
    if (!element) {
      return;
    }
    value = value == null ? "" : String(value);
    if (element.dataset[name] === value) {
      noOpDomWriteSkippedCount += 1;
      return;
    }
    element.dataset[name] = value;
    domWriteCount += 1;
  }

  function setDomProperty(element, name, value) {
    if (!element) {
      return;
    }
    if (element[name] === value) {
      noOpDomWriteSkippedCount += 1;
      return;
    }
    element[name] = value;
    domWriteCount += 1;
  }

  function getUiReadiness() {
    var context = ticketContext || buildTicketContext();
    var childBoot = bestValidChildBootReport();
    var formReport = chooseBestChildFormReport();
    var directClassic = isDirectClassicScTaskPage(context.topUrl);
    var frameUrl = childBoot ? cleanValue(childBoot.frameUrl) : "";
    var expectedTitleReady = !!context.expectedSctaskNumber;
    var expectedSysIdReady = !!context.expectedTaskSysId;
    var ritmPage = context.pageType === "sc_req_item";
    var scTaskPageReady = context.pageType === "sc_task" && (expectedTitleReady || /sc_task\.do/i.test(context.topUrl || ""));
    var gsftMainBootReceived = !!childBoot;
    var topGFormReady = directClassic && !!(bridgeReport && bridgeReport.hasGForm);
    var gFormReady = topGFormReady || !!(childBoot && childBoot.hasGFormAtBoot);
    var selectedFrameUrlReady = /\/sc_task\.do/i.test(frameUrl) || /sc_task\.do\?/i.test(frameUrl);
    var frameDocumentReady = !!(childBoot && (!childBoot.documentReadyState || childBoot.documentReadyState === "complete" || childBoot.documentReadyState === "interactive"));
    var gsftMainReady = directClassic ? false : (gsftMainBootReceived && gFormReady && selectedFrameUrlReady && frameDocumentReady);
    var spinnerVisible = isServiceNowSpinnerVisible();
    var activelyLoading = !!(ticketLoading || extractionInProgress || /^(navigating|waitingForFrame|waitingForFormData|extracting)$/.test(uiState));
    var elapsedMs = activelyLoading ? Date.now() - loadingGuardStartedAt : 0;
    var gFormRequiredFieldsReady = !!(formReport && isMatchingChildFormReport(formReport) && reportHasRequiredTaskFields(formReport));
    var fallbackReady = !!(readyReport && readyReport.tableApiFallback && reportHasScTaskFallbackMinimum(readyReport));
    tableApiFallbackSucceeded = fallbackReady || tableApiFallbackSucceeded;
    loadingTimedOut = activelyLoading && !(gFormRequiredFieldsReady || fallbackReady) && elapsedMs > 8000;
    var minimumReady = expectedSysIdReady && ((expectedTitleReady && (gFormRequiredFieldsReady || fallbackReady)) || (directClassic && fallbackReady));
    generateEnabledBecause = ritmPage ? "RITM page detected" : (gFormRequiredFieldsReady ? "g_form fields ready" : (fallbackReady ? "sc_task API fallback ready" : (expectedSysIdReady && scTaskPageReady ? "sc_task fallback available" : "not ready")));
    if (minimumReady) {
      loadingTimedOut = false;
      lastLoadingStatusMessage = "";
    } else if (loadingTimedOut) {
      lastLoadingStatusMessage = "ServiceNow is still loading. Try again after the form appears.";
    } else {
      lastLoadingStatusMessage = "Waiting for ServiceNow to finish loading...";
    }
    return {
      serviceNowSpinnerVisible: spinnerVisible,
      gsftMainReady: gsftMainReady,
      gFormReady: gFormReady,
      gFormRequiredFieldsReady: gFormRequiredFieldsReady,
      tableApiFallbackAttempted: tableApiFallbackAttempted,
      tableApiFallbackSucceeded: fallbackReady,
      generateEnabledBecause: generateEnabledBecause,
      frameDocumentReady: frameDocumentReady,
      selectedFrameUrlReady: selectedFrameUrlReady,
      currentTitleReady: expectedTitleReady,
      currentTaskSysIdReady: expectedSysIdReady,
      minimumReady: minimumReady,
      canGenerate: ritmPage || (expectedSysIdReady && scTaskPageReady),
      loadingTimedOut: loadingTimedOut,
      loadingElapsedMs: elapsedMs,
      message: lastLoadingStatusMessage
    };
  }

  function isServiceNowSpinnerVisible() {
    var selectors = [
      ".loading",
      ".spinner",
      ".sn-loading",
      ".now-loader",
      ".now-loading",
      ".loading-indicator",
      ".page-loader",
      "[aria-busy='true']",
      "[role='progressbar']"
    ];
    try {
      for (var i = 0; i < selectors.length; i++) {
        var nodes = Array.prototype.slice.call(document.querySelectorAll(selectors[i])).slice(0, 20);
        for (var j = 0; j < nodes.length; j++) {
          if (isVisible(nodes[j]) && isLikelyLoadingElement(nodes[j])) {
            return true;
          }
        }
      }
    } catch (ignoreSpinnerCheck) {}
    return false;
  }

  function isLikelyLoadingElement(element) {
    var text = cleanValue(element.textContent);
    var className = String(element.className || "");
    var id = String(element.id || "");
    if (/loading|spinner|progress|loader/i.test(className + " " + id + " " + text)) {
      return true;
    }
    var rect = element.getBoundingClientRect ? element.getBoundingClientRect() : null;
    return !!(rect && rect.width > 12 && rect.height > 12 && rect.left < window.innerWidth && rect.top < window.innerHeight);
  }

  function renderInlineStatus(message) {
    var root = document.getElementById(UI_ROOT_ID);
    if (!root) {
      showToast(message, false);
      return;
    }
    if (lastLoadingStatusMessage === cleanValue(message)) {
      duplicateStateUpdateSkippedCount += 1;
      return;
    }
    lastLoadingStatusMessage = cleanValue(message);
    var status = document.getElementById(UI_STATUS_ID);
    if (!status) {
      status = document.createElement("div");
      status.id = UI_STATUS_ID;
      root.appendChild(status);
      domWriteCount += 1;
    }
    setDomText(status, message || "");
    setDomDataset(status, "empty", message ? "false" : "true");
    setDomAttribute(status, "aria-hidden", message ? "false" : "true");
  }

  function yieldToBrowser() {
    longTaskAvoidanceYields += 1;
    return new Promise(function (resolve) {
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(function () {
          window.setTimeout(resolve, 0);
        });
      } else {
        window.setTimeout(resolve, 0);
      }
    });
  }

  function collectBestState(options) {
    options = options || {};
    ticketContext = reconcileTicketContext(buildTicketContext(), ticketContext, "Generate extraction started");
    if (ticketContext && ticketContext.pageType === "sc_req_item") {
      return Promise.reject(new Error("Open a Catalog Task/SCTASK to generate a desktop label. This page is a RITM."));
    }
    var retryTask = options.bypassReadinessGuard ? findCurrentTaskSysIdForRetry() : { sysId: "", source: "" };
    if (retryTask.sysId && ticketContext && !ticketContext.expectedTaskSysId) {
      ticketContext.expectedTaskSysId = retryTask.sysId;
    }
    var uiReadiness = getUiReadiness();
    if (!uiReadiness.canGenerate && !(options.bypassReadinessGuard && retryTask.sysId)) {
      if (options.bypassReadinessGuard) {
        retryHandlerDebug.retryStoppedByLoadingGuard = true;
        retryHandlerDebug.retryErrorReason = "no current SCTASK sys_id was available for sc_task fallback";
      }
      return Promise.reject(new Error("Still loading SCTASK data"));
    }
    extractionPipelineDebug = makeEmptyExtractionPipelineDebug();
    extractionPipelineDebug.trigger = options.trigger || (options.refresh ? "Refresh Data" : "Generate");
    extractionPipelineDebug.forceRefresh = !!options.refresh;
    latestRequestId = makeRequestId();
    activeExtractionRequest = {
      requestId: latestRequestId,
      expectedSctaskNumber: ticketContext.expectedSctaskNumber,
      expectedTaskSysId: ticketContext.expectedTaskSysId,
      topUrl: ticketContext.topUrl,
      navigationTimestamp: latestNavigationAt,
      requestedAt: Date.now()
    };
    frameReports = {};
    acceptedChildReports = {};
    selectedReport = null;
    resetFrameReportDebugForExtraction();
    if (options.refresh) {
      clearCacheForCurrentTicket(currentState);
      readyReport = null;
      tableApiFallbackSucceeded = false;
    }
    if (readyReport && (reportHasRequiredTaskFields(readyReport) || reportHasScTaskFallbackMinimum(readyReport))) {
      readyReport.requestId = latestRequestId;
      insertAcceptedChildReport(readyReport);
    }
    currentPerf = newPerf();
    apiAuthDebug = makeEmptyApiAuthDebug();
    var totalStart = performance.now();
    var fallbackAvailable = !!(ticketContext && ticketContext.expectedTaskSysId);
    var directClassic = isDirectClassicScTaskPage(ticketContext && ticketContext.topUrl);
    var fallbackChoicePromise = fallbackAvailable ? startScTaskFallbackForExtraction(options).then(function (choice) {
      if (choice && choice.report && reportHasScTaskFallbackMinimum(choice.report)) {
        stopFrameCollectionAfterFallback();
      }
      return choice;
    }) : null;
    var frameWaitMs = directClassic ? 300 : (fallbackAvailable ? 500 : 3000);
    setUiState("waitingForFrame");
    collectionActive = true;
    if (!directClassic && !fallbackAvailable) {
      requestAllFrameReports();
    }
    if (!fallbackAvailable) {
      sendOwnFrameReport();
    }
    return yieldToBrowser().then(function () {
      if (directClassic && fallbackChoicePromise) {
        currentPerf.frameSelectionMs = Math.min(elapsed(totalStart), 300);
        return fallbackChoicePromise;
      }
      var frameChoicePromise = waitForSelectedReportWithRitm(frameWaitMs).then(function (report) {
        return { source: "frame", report: report };
      });
      if (!fallbackChoicePromise) {
        return frameChoicePromise;
      }
      return Promise.race([fallbackChoicePromise, frameChoicePromise]).then(function (choice) {
        if (choice && choice.source === "fallback" && !choice.report) {
          return frameChoicePromise;
        }
        return choice;
      });
    }).then(function (choice) {
      var report = choice && choice.report;
      selectedReport = report;
      if (!directClassic) {
        currentPerf.frameSelectionMs = elapsed(totalStart);
      }
      recordPipelineReportStep(report);
      if (choice && choice.source === "fallback" && report) {
        return report;
      }
      if (shouldUseScTaskFallbackForPipeline(report, options)) {
        setUiState("waitingForFormData");
        renderStatusPanel("loading", "Reading ServiceNow data...", currentState);
        extractionPipelineDebug.pipelineStepUsed = "sc_task fallback";
        extractionPipelineDebug.scTaskFallbackAttempted = true;
        var fallbackReportPromise = fallbackChoicePromise || startScTaskFallbackForExtraction(options);
        return fallbackReportPromise.then(function (choice) {
          var fallbackReport = choice && choice.report;
          extractionPipelineDebug.scTaskFallbackAccepted = !!fallbackReport;
          if (fallbackReport) {
            selectedReport = fallbackReport;
            recordPipelineReportStep(fallbackReport);
            return fallbackReport;
          }
          extractionPipelineDebug.reasonIfNotCompleted = fallbackErrorSummary();
          return report;
        });
      }
      extractionPipelineDebug.pipelineStepUsed = reportHasRequiredTaskFields(report) ? "g_form complete" : "child extraction report";
      return report;
    }).then(function (report) {
      selectedReport = report;
      setUiState("waitingForFormData");
      return yieldToBrowser().then(function () {
        if (!report) {
          return report;
        }
        return report.tableApiFallback ? report : waitForFormDataReady(selectedReport, directClassic ? 500 : 8000);
      });
    }).then(function (report) {
      selectedReport = report;
      setUiState("extracting");
      return yieldToBrowser().then(function () {
        return enrichStateWithRitm(makeStateFromReport(selectedReport));
      });
    }).then(function (state) {
      extractionPipelineDebug.ritmLookupAttempted = !!(state.selectedReport && state.selectedReport.ritmLookup && state.selectedReport.ritmLookup.attempted);
      extractionPipelineDebug.finalExtractionCompleted = stateReadyForPreview(state);
      extractionPipelineDebug.reasonIfNotCompleted = extractionPipelineDebug.finalExtractionCompleted ? "" : (extractionPipelineDebug.reasonIfNotCompleted || "final state was not ready for preview");
      state.extractionPipeline = cloneObject(extractionPipelineDebug);
      currentPerf.totalExtractionMs = normalizeTotalExtractionMs(elapsed(totalStart), currentPerf);
      currentPerf.active = false;
      state.performance = currentPerf;
      if (state.selectedReport) {
        state.selectedReport.performance = currentPerf;
      }
      collectionActive = false;
      ticketLoading = false;
      cleanupAfterExtraction();
      state.smoothPerformance = cloneObject(refreshSmoothPerfDebug());
      updateGenerateButtonText();
      return state;
    }).catch(function (err) {
      collectionActive = false;
      ticketLoading = false;
      cleanupAfterExtraction();
      updateGenerateButtonText();
      throw err;
    });
  }

  function resetFrameReportDebugForExtraction() {
    staleGuard.ignoredCount = 0;
    staleGuard.ignoredReasons = [];
    staleGuard.rawChildExtractionReports = 0;
    staleGuard.acceptedChildExtractionReports = 0;
    staleGuard.acceptedChildInsertedIntoFrameReports = false;
    staleGuard.selectedAcceptedChildReport = false;
    staleGuard.selectedAcceptedChildReason = "";
    staleGuard.childReportDecisions = [];
  }

  function recordPipelineReportStep(report) {
    report = report || {};
    extractionPipelineDebug.bridgeLoaded = !!report.bridgeLoaded;
    extractionPipelineDebug.bridgeValuesPresent = reportHasRequiredTaskFields(report);
    if (report && report.tableApiFallback) {
      extractionPipelineDebug.pipelineStepUsed = "sc_task fallback";
      extractionPipelineDebug.scTaskFallbackAttempted = true;
      extractionPipelineDebug.scTaskFallbackAccepted = reportHasScTaskFallbackMinimum(report);
    } else if (reportHasRequiredTaskFields(report)) {
      extractionPipelineDebug.pipelineStepUsed = report.bridgeLoaded ? "g_form complete" : "child extraction report";
    } else if (report && report.extractionReport) {
      extractionPipelineDebug.pipelineStepUsed = "child extraction report";
    }
  }

  function startScTaskFallbackForExtraction(options) {
    options = options || {};
    if (!ticketContext || !ticketContext.expectedTaskSysId) {
      return Promise.resolve({ source: "fallback", report: null });
    }
    fallbackStartedAt = Date.now();
    smoothPerfDebug.fallbackStartedImmediately = !!(extractionStartedAt && fallbackStartedAt - extractionStartedAt < 150);
    smoothPerfDebug.fallbackDelayedByMs = extractionStartedAt ? Math.max(0, fallbackStartedAt - extractionStartedAt) : 0;
    var fallbackTrigger = extractionPipelineDebug.trigger || (options.refresh ? "Refresh Data" : "Generate");
    if (fallbackTrigger === "Generate") {
      fallbackTrigger = "Generate immediate";
    }
    if (!options.refresh && readyReport && readyReport.tableApiFallback && reportHasScTaskFallbackMinimum(readyReport)) {
      extractionPipelineDebug.pipelineStepUsed = "cache";
      extractionPipelineDebug.scTaskFallbackAttempted = true;
      extractionPipelineDebug.scTaskFallbackAccepted = true;
      scTaskFallbackDebug.attempted = true;
      scTaskFallbackDebug.trigger = fallbackTrigger;
      scTaskFallbackDebug.taskSysId = ticketContext.expectedTaskSysId || "";
      scTaskFallbackDebug.accepted = true;
      scTaskFallbackDebug.acceptedReason = "served from current ticket cache";
      scTaskFallbackDebug.userTokenFound = !!(readyReport && readyReport.userToken);
      scTaskFallbackDebug.userTokenSource = (readyReport && readyReport.userTokenSource) || scTaskFallbackDebug.userTokenSource || "";
      recordApiTokenUse("sctask", {
        token: (readyReport && readyReport.userToken) || "",
        source: scTaskFallbackDebug.userTokenSource
      });
      recordCacheHit("sctask-all:" + ticketContext.expectedTaskSysId);
      return Promise.resolve({ source: "fallback", report: readyReport });
    }
    extractionPipelineDebug.scTaskFallbackAttempted = true;
    if (options.bypassReadinessGuard || /retry/i.test(extractionPipelineDebug.trigger || "")) {
      retryHandlerDebug.scTaskFallbackAttemptedFromRetry = true;
    }
    return fetchScTaskFallback(ticketContext.expectedTaskSysId, fallbackTrigger).then(function (report) {
      return { source: "fallback", report: report };
    }).catch(function () {
      return { source: "fallback", report: null };
    });
  }

  function shouldUseScTaskFallbackForPipeline(report, options) {
    options = options || {};
    if (!ticketContext || !ticketContext.expectedTaskSysId) {
      extractionPipelineDebug.reasonIfNotCompleted = "current SCTASK sys_id was not available for sc_task fallback";
      return false;
    }
    if (options.refresh) {
      return true;
    }
    if (!report || report.isTop) {
      return true;
    }
    if (report.tableApiFallback && reportHasScTaskFallbackMinimum(report)) {
      extractionPipelineDebug.pipelineStepUsed = "cache";
      extractionPipelineDebug.scTaskFallbackAttempted = true;
      extractionPipelineDebug.scTaskFallbackAccepted = true;
      return false;
    }
    if (!isLikelyFormFrameReport(report)) {
      return true;
    }
    if (!report.bridgeLoaded) {
      return true;
    }
    if (!reportHasRequiredTaskFields(report)) {
      return true;
    }
    return false;
  }

  function waitForSelectedReportWithRitm(timeoutMs) {
    var started = Date.now();
    return new Promise(function (resolve) {
      function check() {
    if (SMOOTH_MODE_ENABLED && !collectionActive) {
      resolve(null);
      return;
    }
    var elapsedMs = Date.now() - started;
    var childBoot = bestValidChildBootReport();
    var childReport = chooseBestChildFormReport();
    var report = childReport || chooseBestReport();
    if (childReport && isMatchingChildFormReport(childReport)) {
      if (childReportHasCoreData(childReport) || !childReport.bridgeLoaded || !reportHasRequiredTaskFields(childReport) || elapsedMs >= timeoutMs) {
        attachSelectionDiagnostics(childReport, started, childReportHasCoreData(childReport) ? "matching child extraction report accepted" : "matching child frame accepted; sc_task fallback can fill missing form data", "top frame was not selected because a matching gsft_main report existed");
        if (!childReportHasCoreData(childReport)) {
          childReport.iframeWarning = "ServiceNow form data was incomplete; sc_task fallback is available.";
        }
        resolve(childReport);
        return;
      }
      showToast("Waiting for ServiceNow form data...");
      requestExtractionFromFrames();
      window.setTimeout(check, 250);
      return;
    }
    if (hasAcceptedChildReport() && !childReport && elapsedMs < timeoutMs) {
      showToast("Waiting for ServiceNow form data...");
      requestExtractionFromFrames();
      window.setTimeout(check, 250);
      return;
    }
        if (childBoot && elapsedMs < timeoutMs) {
          requestAllFrameReports();
          requestExtractionFromFrames();
          window.setTimeout(check, 250);
          return;
        }
      if (!report) {
        requestAllFrameReports();
        if (elapsedMs >= timeoutMs) {
          if (childBoot) {
            report = makeManualChildReportFromBoot(childBoot);
            attachSelectionDiagnostics(report, started, "matching child BOOT accepted after extraction timeout", "top frame was not selected because a matching gsft_main BOOT existed");
            storeFrameReport(report);
            resolve(report);
            return;
          }
          report = collectFrameReport();
          applyRequestContextToReport(report);
          attachSelectionDiagnostics(report, started, childBoot ? "child BOOT was seen but no extraction report arrived before timeout" : "no child ServiceNow form BOOT or extraction report arrived", childBoot ? "top frame selected only after child extraction timed out" : "top frame selected because no child form frame reported");
          report.selectionReason = "Could not reach ServiceNow form iframe.";
          report.iframeWarning = "Could not reach matching ServiceNow form iframe. Manual mode is available.";
          storeFrameReport(report);
          resolve(report);
            return;
          }
          window.setTimeout(check, 250);
          return;
        }
        var ritmSysId = cleanValue(fieldValue(report.fields, "ritmSysId"));
    if (isValidChildFormReport(report) || (!report.isTop && isLikelyFormFrameReport(report) && ritmSysId)) {
      attachSelectionDiagnostics(report, started, "child extraction report accepted", "top frame was not selected because a child ServiceNow form report was available");
      resolve(report);
      return;
        }
        if (childBoot) {
          requestExtractionFromFrames();
          if (elapsedMs < timeoutMs) {
            window.setTimeout(check, 250);
            return;
          }
        }
        if (elapsedMs >= timeoutMs) {
          var acceptedChild = chooseBestChildFormReport();
          if (acceptedChild && isMatchingChildFormReport(acceptedChild)) {
            attachSelectionDiagnostics(acceptedChild, started, "matching child frame accepted after timeout", "top frame was not selected because a matching gsft_main report existed");
            acceptedChild.iframeWarning = childReportHasCoreData(acceptedChild) ? "" : "Waiting for ServiceNow form data timed out. Manual mode is available.";
            resolve(acceptedChild);
            return;
          }
          if (childBoot && report && report.isTop) {
            var bootReport = makeManualChildReportFromBoot(childBoot);
            attachSelectionDiagnostics(bootReport, started, "matching child BOOT accepted after extraction timeout", "top frame was not selected because a matching gsft_main BOOT existed");
            storeFrameReport(bootReport);
            resolve(bootReport);
            return;
          }
          attachSelectionDiagnostics(report, started, childBoot ? "child BOOT was seen but no usable extraction report arrived before timeout" : "best available report selected after timeout", childBoot ? "top frame was not selected until child extraction timed out" : "no child form frame blocked top fallback");
          report.selectionReason = (report.selectionReason ? report.selectionReason + "; " : "") + "Could not reach ServiceNow form iframe.";
          report.iframeWarning = "Could not reach matching ServiceNow form iframe. Manual mode is available.";
          resolve(report);
          return;
        }
        requestAllFrameReports();
        window.setTimeout(check, 250);
      }
      check();
    });
  }

  function waitForFormDataReady(initialReport, timeoutMs) {
    var started = Date.now();
    var readiness = makeFormReadiness(initialReport, 0, started, false, "");
    if (!isLikelyFormFrameReport(initialReport)) {
      initialReport.formReadiness = readiness;
      return Promise.resolve(initialReport);
    }
    return new Promise(function (resolve) {
      function check() {
        var elapsedMs = Date.now() - started;
        var latest = chooseBestChildFormReport() || initialReport;
        readiness = makeFormReadiness(latest, elapsedMs, started, false, "");
        latest.formReadiness = readiness;
        if (readiness.ready) {
          readiness.result = "ready";
          readiness.finalReason = "required g_form fields found";
          latest.formReadiness = readiness;
          resolve(latest);
          return;
        }
        if (elapsedMs >= timeoutMs) {
          readiness.result = "timed out";
          readiness.finalReason = "Could not read ServiceNow form data yet. Try Refresh Data after the ticket finishes loading.";
          latest.formReadiness = readiness;
          latest.iframeWarning = readiness.finalReason;
          latest.formDataTimedOut = true;
          resolve(latest);
          return;
        }
        showToast("Waiting for ServiceNow form data...");
        requestExtractionFromFrames();
        window.setTimeout(check, elapsedMs < 3000 ? 250 : 500);
      }
      check();
    });
  }

  function makeFormReadiness(report, elapsedMs, started, readyOverride, reason) {
    var fields = report && report.fields ? report.fields : {};
    var status = {
      selectedFrame: report && report.windowName || "",
      selectedFrameUrl: report && report.frameUrl || "",
      hasGForm: !!(report && report.hasGForm),
      retriesAttempted: Math.max(0, Math.floor(elapsedMs / 250)),
      elapsedWaitMs: elapsedMs,
      numberFound: !!fieldValue(fields, "ticketNumber"),
      requestItemDisplayFound: !!fieldValue(fields, "ritmNumber"),
      requestItemSysIdFound: isSysId(fieldValue(fields, "ritmSysId")),
      assignmentGroupFound: !!fieldValue(fields, "assignmentGroup"),
      requestedForFound: !!fieldValue(fields, "userFullName"),
      requestedForSysIdFound: isSysId(fieldValue(fields, "requestedForSysId")),
      result: "waiting",
      finalReason: reason || ""
    };
    status.ready = !!(readyOverride ||
      status.numberFound &&
      status.requestItemDisplayFound &&
      status.requestItemSysIdFound &&
      status.assignmentGroupFound &&
      status.requestedForFound &&
      status.requestedForSysIdFound) ||
      !!(report && report.tableApiFallback && reportHasScTaskFallbackMinimum(report));
    if (status.ready) {
      status.result = "ready";
      status.finalReason = status.finalReason || "required g_form fields found";
    }
    return status;
  }

  function scheduleFrameReports() {
    if (reportTimersStarted) {
      return;
    }
    reportTimersStarted = true;
    [0, 300, 900, 1800, 3500, 7000].forEach(sendFrameReportSoon);
  }

  function sendFrameReportSoon(delay) {
    window.setTimeout(sendOwnFrameReport, delay);
  }

  function sendExtractionReportSoon(delay) {
    window.setTimeout(sendOwnExtractionReport, delay);
  }

  function sendOwnFrameReport() {
    if (SMOOTH_MODE_ENABLED && !collectionActive) {
      return;
    }
    frameScansCount += 1;
    var report = collectFrameReport();
    applyRequestContextToReport(report);
    if (isTopFrame()) {
      storeFrameReport(report);
    } else {
      window.top.postMessage({ source: FRAME_REPORT_SOURCE, report: report }, "*");
    }
  }

  function sendOwnExtractionReport() {
    if (SMOOTH_MODE_ENABLED && !collectionActive) {
      return;
    }
    if (!shouldActivateFrame()) {
      return;
    }
    childDiagnostics.childExtractionAttempted = true;
    try {
      frameScansCount += 1;
      var report = collectFrameReport();
      applyRequestContextToReport(report);
      report.extractionReport = true;
      report.extractionSummary = makeExtractionSummary(report.fields, report.hasGForm, report.bridgeLoaded);
      report.extractionDiagnostics = cloneObject(childDiagnostics);
      report.extractionDiagnostics.childExtractionFieldsCount = countFilledFields(report.fields);
      childDiagnostics.childExtractionFieldsCount = report.extractionDiagnostics.childExtractionFieldsCount;
      if (isTopFrame()) {
        storeFrameReport(report);
      } else {
        window.top.postMessage({ source: EXTRACTION_REPORT_SOURCE, report: report }, "*");
        childDiagnostics.childExtractionReportPosted = true;
        childDiagnostics.childExtractionReportSent = true;
      }
    } catch (err) {
      childDiagnostics.childExtractionError = err && err.message ? err.message : String(err);
    }
  }

  function requestAllFrameReports() {
    if (SMOOTH_MODE_ENABLED && !collectionActive) {
      return;
    }
    frameScansCount += 1;
    broadcastToFrames(window, { source: FRAME_REQUEST_SOURCE });
    requestExtractionFromFrames();
    requestBridgeReport();
  }

  function requestExtractionFromFrames() {
    if (SMOOTH_MODE_ENABLED && !collectionActive) {
      return;
    }
    messagingDiagnostics.requestExtractionSent = true;
    messagingDiagnostics.requestExtractionSentAt = new Date().toISOString();
    broadcastToFrames(window, { source: EXTRACTION_REQUEST_SOURCE, request: activeExtractionRequest || buildPassiveExtractionRequest() });
  }

  function broadcastToFrames(targetWindow, message) {
    try {
      targetWindow.postMessage(message, "*");
    } catch (ignorePostMessage) {}
    try {
      for (var i = 0; i < targetWindow.frames.length; i++) {
        broadcastToFrames(targetWindow.frames[i], message);
      }
    } catch (ignoreFrameAccess) {}
  }

  function requestBridgeReport() {
    try {
      window.postMessage({ source: BRIDGE_REQUEST_SOURCE }, "*");
    } catch (ignoreBridgeRequest) {}
  }

  function newPerf() {
    return {
      active: true,
      frameSelectionMs: 0,
      gFormExtractionMs: 0,
      ritmLookupMs: 0,
      sysUserLookupMs: 0,
      referenceResolutionMs: 0,
      qrRenderMs: 0,
      modalRenderMs: 0,
      totalExtractionMs: 0,
      cacheHits: 0,
      cacheMisses: 0,
      apiCallsMade: 0,
      apiCallsSkippedByCache: 0,
      cacheHitKeys: [],
      cacheMissKeys: []
    };
  }

  function elapsed(start) {
    return Math.round((performance.now() - start) * 10) / 10;
  }

  function addPerf(key, value) {
    if (currentPerf && currentPerf.active) {
      currentPerf[key] += value;
    }
  }

  function normalizeTotalExtractionMs(totalMs, perf) {
    var phaseMax = Math.max(
      perf.frameSelectionMs || 0,
      perf.gFormExtractionMs || 0,
      perf.ritmLookupMs || 0,
      perf.sysUserLookupMs || 0,
      perf.referenceResolutionMs || 0
    );
    return Math.max(totalMs || 0, phaseMax);
  }

  function storeFrameReport(report) {
    report = normalizeStoredFrameReport(report);
    var staleReason = staleReportReason(report);
    if (staleReason) {
      recordChildReportDecision(report, false, staleReason);
      recordIgnoredReport(report, staleReason);
      return;
    }
    if (isDuplicateChildExtractionReport(report)) {
      return;
    }
    if (report.extractionReport && !report.isTop) {
      staleGuard.rawChildExtractionReports += 1;
    }
    if (report.extractionReport && !report.isTop) {
      staleGuard.acceptedChildExtractionReports += 1;
      recordChildReportDecision(report, true, childReportAcceptanceReason(report));
      insertAcceptedChildReport(report);
      messagingDiagnostics.childExtractionReportReceived = true;
      messagingDiagnostics.topReceivedChildExtractionReport = true;
      messagingDiagnostics.childExtractionReportReceivedAt = new Date().toISOString();
      messagingDiagnostics.childExtractionFieldsCount = countFilledFields(report.fields);
    }
    if (report.extractionReport && report.isTop && isDirectClassicScTaskPage(report.frameUrl || location.href)) {
      recordChildReportDecision(report, true, "direct classic top-frame report accepted");
    }
    frameReports[frameReportStorageKey(report)] = report;
    selectedReport = chooseBestReport();
    staleGuard.selectedAcceptedChildReport = !!(selectedReport && selectedReport.extractionReport && !selectedReport.isTop && reportMatchesTicketContext(selectedReport));
    staleGuard.selectedAcceptedChildReason = staleGuard.selectedAcceptedChildReport ? "accepted child report selected" : "best report did not resolve to accepted child";
    if (staleGuard.selectedAcceptedChildReport) {
      ticketLoading = false;
      updateGenerateButtonText();
    }
    pruneStoredReportsForCurrentTicket();
  }

  function storeReadinessReport(report) {
    report = normalizeExternalExtractionReport(report);
    report.readinessReport = true;
    if (staleReportReason(report)) {
      return;
    }
    if (reportHasRequiredTaskFields(report)) {
      readyReport = report;
      insertAcceptedChildReport(report);
      frameReports[frameReportStorageKey(report)] = report;
      ticketLoading = false;
      setUiState("idle");
    }
    updateGenerateButtonText();
  }

  function fetchScTaskFallback(taskSysId, trigger) {
    tableApiFallbackAttempted = true;
    tableApiFallbackInProgress = true;
    scTaskFallbackDebug = makeEmptyScTaskFallbackDebug();
    scTaskFallbackDebug.attempted = true;
    scTaskFallbackDebug.trigger = trigger || "";
    scTaskFallbackDebug.taskSysId = taskSysId || "";
    scTaskFallbackDebug.credentialsIncludeUsed = true;
    var tokenReport = bestTokenReport();
    var fallbackToken = tokenReport && tokenReport.userToken || "";
    var fallbackTokenSource = tokenReport && tokenReport.userTokenSource || "";
    scTaskFallbackDebug.userTokenFound = !!(tokenReport && tokenReport.userToken);
    scTaskFallbackDebug.userTokenSource = fallbackTokenSource;
    var scTaskFields = "number,request_item,assignment_group,requested_for,u_task_requested_for,opened_for,user,assigned_to,short_description,description,request_item.requested_for,request_item.requested_for.user_name,request_item.requested_for.name,request_item.requested_for.email";
    var apiPath = "/api/now/table/sc_task/" + encodeURIComponent(taskSysId) + "?sysparm_display_value=all&sysparm_fields=" + encodeURIComponent(scTaskFields);
    scTaskFallbackDebug.apiPath = apiPath;
    return serviceNowJsonFetch(apiPath, tokenReport, 3000, "sctask-all:" + taskSysId).then(function (apiResult) {
      scTaskFallbackDebug.httpStatus = apiResult.status || "";
      scTaskFallbackDebug.contentType = apiResult.contentType || "";
      scTaskFallbackDebug.responseLookedLikeJson = !!apiResult.lookedLikeJson;
      scTaskFallbackDebug.userTokenFound = !!apiResult.userTokenFound;
      scTaskFallbackDebug.userTokenSource = apiResult.tokenSource || scTaskFallbackDebug.userTokenSource;
      fallbackToken = apiResult.userToken || fallbackToken;
      fallbackTokenSource = apiResult.tokenSource || fallbackTokenSource;
      if (fallbackToken) {
        serviceNowTokenCache.lastScTaskToken = fallbackToken;
      }
      if (!apiResult.ok || !apiResult.result) {
        tableApiFallbackSucceeded = false;
        scTaskFallbackDebug.accepted = false;
        scTaskFallbackDebug.rejectionReason = apiResult.error || "sc_task API did not return a usable JSON result";
        scTaskFallbackDebug.errorMessage = scTaskFallbackDebug.rejectionReason;
        return null;
      }
      return fieldsFromScTaskApi(apiResult.result, apiResult.result, taskSysId);
    }).then(function (fields) {
      updateScTaskFallbackDebugFromFields(fields);
      if (!fields || !reportHasScTaskFallbackMinimum({ fields: fields })) {
        tableApiFallbackSucceeded = false;
        scTaskFallbackDebug.accepted = false;
        scTaskFallbackDebug.rejectionReason = missingScTaskFallbackMinimumReason(fields);
        return null;
      }
      var directClassic = isDirectClassicScTaskPage(location.href);
      var boot = directClassic ? null : bestValidChildBootReport();
      var report = normalizeExternalExtractionReport({
        frameId: "sctask-api-" + taskSysId,
        frameUrl: directClassic ? location.href : (boot && boot.frameUrl || ("/sc_task.do?sys_id=" + taskSysId)),
        isTop: directClassic,
        windowName: directClassic ? (window.name || "") : "gsft_main",
        hasGForm: directClassic ? !!(bridgeReport && bridgeReport.hasGForm) : !!(boot && boot.hasGFormAtBoot),
        bridgeLoaded: directClassic ? !!bridgeReport : false,
        score: directClassic ? 260 : 240,
        title: document.title || "",
        ticketFound: true,
        requestId: latestRequestId || "",
        frameTaskSysId: taskSysId,
        reportTimestamp: Date.now(),
        fields: fields,
        debugRows: makeDebugRows(fields),
        userToken: fallbackToken,
        userTokenSource: fallbackTokenSource,
        userTokenFound: !!fallbackToken,
        extractionReport: true,
        tableApiFallback: true,
        collectedAt: new Date().toISOString()
      });
      correctTicketContextFromReport(report, "sc_task API fallback result");
      readyReport = report;
      tableApiFallbackSucceeded = true;
      scTaskFallbackDebug.accepted = true;
      scTaskFallbackDebug.acceptedReason = "number, request_item sys_id, and assignment_group found";
      scTaskFallbackDebug.requestedForSource = fieldValue(fields, "userFullName") && isSysId(fieldValue(fields, "requestedForSysId")) ? "sc_task API" : "pending RITM lookup";
      scTaskFallbackDebug.rejectionReason = "";
      insertAcceptedChildReport(report);
      frameReports[frameReportStorageKey(report)] = report;
      ticketLoading = false;
      setUiState("idle");
      return report;
    }).catch(function () {
      tableApiFallbackSucceeded = false;
      scTaskFallbackDebug.accepted = false;
      scTaskFallbackDebug.rejectionReason = "sc_task API fallback threw an exception";
      scTaskFallbackDebug.errorMessage = scTaskFallbackDebug.rejectionReason;
      return null;
    }).finally(function () {
      tableApiFallbackInProgress = false;
    });
  }

  function fieldsFromScTaskApi(displayRecord, rawRecord, taskSysId) {
    var fields = {};
    Object.keys(FIELD_LABELS).forEach(function (key) {
      fields[key] = sourceValue("", "missing", "");
    });
    fields.ticketNumber = sourceValue(apiDisplay(displayRecord, "number") || apiRaw(rawRecord, "number"), "sc_task API", "number");
    fields.ritmNumber = sourceValue(apiDisplay(displayRecord, "request_item"), "sc_task API", "request_item display");
    fields.ritmSysId = sourceValue(apiRaw(rawRecord, "request_item") || apiRaw(displayRecord, "request_item"), "sc_task API", "request_item sys_id");
    fields.assignmentGroup = sourceValue(apiDisplay(displayRecord, "assignment_group"), "sc_task API", "assignment_group display");
    var requestedFor = bestScTaskRequestedFor(displayRecord, rawRecord);
    fields.userFullName = sourceValue(requestedFor.display, "sc_task API", requestedFor.source + " display");
    fields.requestedForSysId = sourceValue(requestedFor.sysId, "sc_task API", requestedFor.source + " sys_id");
    fields.shortDescription = sourceValue(apiDisplay(displayRecord, "short_description") || apiRaw(rawRecord, "short_description"), "sc_task API", "short_description");
    fields.description = sourceValue(apiDisplay(displayRecord, "description") || apiRaw(rawRecord, "description"), "sc_task API", "description");
    fields.date = sourceValue(formatToday(), "generated", "temporary current local date");
    return fields;
  }

  function bestScTaskRequestedFor(displayRecord, rawRecord) {
    var candidates = ["requested_for", "u_task_requested_for", "opened_for", "user", "request_item.requested_for", "assigned_to"];
    for (var i = 0; i < candidates.length; i++) {
      var field = candidates[i];
      var display = apiDisplay(displayRecord, field);
      var sysId = apiRaw(rawRecord, field) || apiRaw(displayRecord, field);
      if (display || isSysId(sysId)) {
        return { source: field, display: display, sysId: isSysId(sysId) ? sysId : "" };
      }
    }
    var dotName = apiDisplay(displayRecord, "request_item.requested_for.name") || apiRaw(displayRecord, "request_item.requested_for.name");
    return { source: dotName ? "request_item.requested_for.name" : "pending RITM lookup", display: dotName || "", sysId: "" };
  }

  function bestTokenReport() {
    var sharedToken = getServiceNowToken(null, false);
    if (sharedToken.token) {
      return { userToken: sharedToken.token, userTokenSource: sharedToken.source };
    }
    var reports = allStoredFrameReports();
    for (var i = 0; i < reports.length; i++) {
      if (reports[i].userToken) {
        return reports[i];
      }
    }
    if (readyReport && readyReport.userToken) {
      return readyReport;
    }
    if (selectedReport && selectedReport.userToken) {
      return selectedReport;
    }
    if (bridgeReport && bridgeReport.userToken) {
      return { userToken: bridgeReport.userToken, userTokenSource: bridgeReport.userTokenSource || "g_form bridge" };
    }
    return {};
  }

  function updateScTaskFallbackDebugFromFields(fields) {
    fields = fields || {};
    scTaskFallbackDebug.number = fieldValue(fields, "ticketNumber");
    scTaskFallbackDebug.requestItemDisplay = fieldValue(fields, "ritmNumber");
    scTaskFallbackDebug.requestItemSysId = fieldValue(fields, "ritmSysId");
    scTaskFallbackDebug.assignmentGroupDisplay = fieldValue(fields, "assignmentGroup");
    scTaskFallbackDebug.requestedForDisplay = fieldValue(fields, "userFullName");
    scTaskFallbackDebug.requestedForSysId = fieldValue(fields, "requestedForSysId");
  }

  function missingRequiredFieldReason(fields) {
    fields = fields || {};
    var missing = [];
    if (!fieldValue(fields, "ticketNumber")) { missing.push("number"); }
    if (!fieldValue(fields, "ritmNumber")) { missing.push("request_item display"); }
    if (!isSysId(fieldValue(fields, "ritmSysId"))) { missing.push("request_item sys_id"); }
    if (!fieldValue(fields, "assignmentGroup")) { missing.push("assignment_group"); }
    if (!fieldValue(fields, "userFullName")) { missing.push("requested_for display"); }
    if (!isSysId(fieldValue(fields, "requestedForSysId"))) { missing.push("requested_for sys_id"); }
    return missing.length ? "missing required fields: " + missing.join(", ") : "";
  }

  function missingScTaskFallbackMinimumReason(fields) {
    fields = fields || {};
    var missing = [];
    if (!fieldValue(fields, "ticketNumber")) { missing.push("number"); }
    if (!isSysId(fieldValue(fields, "ritmSysId"))) { missing.push("request_item sys_id"); }
    if (!fieldValue(fields, "assignmentGroup")) { missing.push("assignment_group"); }
    return missing.length ? "missing fallback minimum: " + missing.join(", ") : "";
  }

  function fallbackErrorSummary() {
    var parts = [];
    if (scTaskFallbackDebug.httpStatus) {
      parts.push("HTTP " + scTaskFallbackDebug.httpStatus);
    }
    if (scTaskFallbackDebug.rejectionReason) {
      parts.push(scTaskFallbackDebug.rejectionReason);
    }
    if (scTaskFallbackDebug.errorMessage && scTaskFallbackDebug.errorMessage !== scTaskFallbackDebug.rejectionReason) {
      parts.push(scTaskFallbackDebug.errorMessage);
    }
    return parts.join(" - ") || "sc_task Table API fallback failed.";
  }

  function apiDisplay(record, key) {
    var value = record && record[key];
    if (value && typeof value === "object") {
      return cleanValue(value.display_value || value.value);
    }
    return cleanValue(value);
  }

  function apiRaw(record, key) {
    var value = record && record[key];
    if (value && typeof value === "object") {
      return cleanValue(value.value || value.display_value);
    }
    return cleanValue(value);
  }

  function getServiceNowToken(preferredReport, forceRefresh) {
    var now = Date.now();
    if (!forceRefresh && serviceNowTokenCache.token && serviceNowTokenCache.expires > now) {
      return { token: serviceNowTokenCache.token, source: serviceNowTokenCache.source || "cached token", fromCache: true };
    }
    var candidates = [];
    if (forceRefresh) {
      addDomTokenCandidates(candidates, document, "top document");
      addFrameTokenCandidates(candidates, window, "frame");
    }
    addTokenCandidate(candidates, preferredReport && preferredReport.userToken, preferredReport && preferredReport.userTokenSource || "selected report");
    addTokenCandidate(candidates, bridgeReport && bridgeReport.userToken, bridgeReport && bridgeReport.userTokenSource || "g_form bridge");
    addTokenCandidate(candidates, readyReport && readyReport.userToken, readyReport && readyReport.userTokenSource || "ready report");
    addTokenCandidate(candidates, selectedReport && selectedReport.userToken, selectedReport && selectedReport.userTokenSource || "selected extraction frame");
    allStoredFrameReports().forEach(function (report) {
      addTokenCandidate(candidates, report && report.userToken, report && report.userTokenSource || ("frame report " + cleanValue(report && report.windowName || "")));
    });
    addTokenCandidate(candidates, serviceNowTokenCache.lastScTaskToken, "last successful sc_task fallback token");
    if (!forceRefresh) {
      addDomTokenCandidates(candidates, document, "top document");
      addFrameTokenCandidates(candidates, window, "frame");
    }
    var chosen = candidates[0] || { token: "", source: "" };
    if (chosen.token) {
      serviceNowTokenCache.token = chosen.token;
      serviceNowTokenCache.source = chosen.source;
      serviceNowTokenCache.expires = now + 2 * 60 * 1000;
    } else if (forceRefresh) {
      serviceNowTokenCache.token = "";
      serviceNowTokenCache.source = "";
      serviceNowTokenCache.expires = 0;
    }
    return chosen;
  }

  function addTokenCandidate(candidates, token, source) {
    var cleaned = cleanValue(token);
    if (cleaned && !candidates.some(function (candidate) { return candidate.token === cleaned; })) {
      candidates.push({ token: cleaned, source: source || "unknown" });
    }
  }

  function addDomTokenCandidates(candidates, doc, sourcePrefix) {
    if (!doc || !doc.querySelector) {
      return;
    }
    try {
      [
        'input[name="sysparm_ck"]',
        'meta[name="sysparm_ck"]',
        'meta[name="g_ck"]',
        'meta[name="csrf-token"]'
      ].forEach(function (selector) {
        var element = doc.querySelector(selector);
        if (element) {
          addTokenCandidate(candidates, element.value || element.getAttribute("content"), sourcePrefix + " " + selector);
        }
      });
    } catch (ignoreDomToken) {}
  }

  function addFrameTokenCandidates(candidates, frameWindow, label) {
    if (!frameWindow) {
      return;
    }
    try {
      addTokenCandidate(candidates, frameWindow.g_ck, label + " window.g_ck");
      addTokenCandidate(candidates, frameWindow.NOW && frameWindow.NOW.g_ck, label + " window.NOW.g_ck");
    } catch (ignoreWindowToken) {}
    try {
      addDomTokenCandidates(candidates, frameWindow.document, label + " document");
    } catch (ignoreFrameDocToken) {}
    try {
      for (var i = 0; i < frameWindow.frames.length; i++) {
        addFrameTokenCandidates(candidates, frameWindow.frames[i], label + "[" + i + "]");
      }
    } catch (ignoreNestedFrames) {}
  }

  function apiKindForPath(path) {
    if (/\/api\/now\/table\/sc_task\//i.test(path || "")) {
      return "sctask";
    }
    if (/\/api\/now\/table\/sc_req_item\//i.test(path || "")) {
      return "ritm";
    }
    if (/\/api\/now\/table\/sys_user/i.test(path || "")) {
      return "user";
    }
    return "reference";
  }

  function recordApiTokenUse(kind, tokenInfo) {
    tokenInfo = tokenInfo || {};
    if (kind === "sctask") {
      apiAuthDebug.scTaskTokenSource = tokenInfo.source || "";
      if (tokenInfo.token) {
        serviceNowTokenCache.lastScTaskToken = tokenInfo.token;
      }
    } else if (kind === "ritm") {
      apiAuthDebug.ritmTokenSource = tokenInfo.source || "";
      apiAuthDebug.sameTokenReused = !!(tokenInfo.token && serviceNowTokenCache.lastScTaskToken && tokenInfo.token === serviceNowTokenCache.lastScTaskToken);
    }
  }

  function recordApiRetry(kind, tokenInfo) {
    recordApiTokenUse(kind, tokenInfo);
    if (kind === "ritm") {
      apiAuthDebug.ritmRetryAttempted = true;
    }
  }

  function recordApiResult(kind, result, retry) {
    if (kind === "ritm") {
      var status = result && result.fromCache
        ? ((result.status ? result.status + " cached" : "cached/no network call"))
        : (result && result.status || "");
      if (retry) {
        apiAuthDebug.ritmRetryStatus = status;
      } else {
        apiAuthDebug.ritmFirstAttemptStatus = status;
      }
      apiAuthDebug.responseLookedLikeLoginHtml = !!(result && result.lookedLikeLoginHtml);
    }
  }

  function insertAcceptedChildReport(report) {
    var key = frameReportStorageKey(report);
    if (!report || report.isTop) {
      if (report) {
        frameReports[key] = report;
      }
      return;
    }
    acceptedChildReports[key] = report;
    frameReports[key] = report;
    staleGuard.acceptedChildInsertedIntoFrameReports = true;
    pruneStoredReportsForCurrentTicket();
  }

  function isDuplicateChildExtractionReport(report) {
    if (!report || !report.extractionReport || report.isTop) {
      return false;
    }
    var key = frameReportStorageKey(report);
    var existing = acceptedChildReports[key] || frameReports[key];
    if (!existing) {
      return false;
    }
    duplicateChildReportsSkippedCount += 1;
    if (countFilledFields(report.fields) > countFilledFields(existing.fields)) {
      acceptedChildReports[key] = report;
      frameReports[key] = report;
      selectedReport = chooseBestReport();
    }
    return true;
  }

  function pruneStoredReportsForCurrentTicket() {
    var currentChildKeys = [];
    Object.keys(frameReports).forEach(function (key) {
      var report = frameReports[key];
      if (!reportBelongsToCurrentTicket(report)) {
        delete frameReports[key];
        return;
      }
      if (report && !report.isTop) {
        currentChildKeys.push(key);
      }
    });
    Object.keys(acceptedChildReports).forEach(function (key) {
      var report = acceptedChildReports[key];
      if (!reportBelongsToCurrentTicket(report)) {
        delete acceptedChildReports[key];
      }
    });
    var childKeys = uniqueStrings(Object.keys(acceptedChildReports).concat(currentChildKeys));
    if (childKeys.length <= 3) {
      return;
    }
    var selectedKey = selectedReport ? frameReportStorageKey(selectedReport) : "";
    childKeys.sort(function (a, b) {
      if (a === selectedKey) { return -1; }
      if (b === selectedKey) { return 1; }
      var aReport = acceptedChildReports[a] || frameReports[a] || {};
      var bReport = acceptedChildReports[b] || frameReports[b] || {};
      return (bReport.reportTimestamp || 0) - (aReport.reportTimestamp || 0);
    });
    childKeys.slice(3).forEach(function (key) {
      if (key !== selectedKey) {
        delete acceptedChildReports[key];
        if (frameReports[key] && !frameReports[key].isTop) {
          delete frameReports[key];
        }
      }
    });
  }

  function reportBelongsToCurrentTicket(report) {
    if (!report) {
      return false;
    }
    var context = ticketContext || buildTicketContext();
    var reportTicket = cleanValue(fieldValue(report.fields, "ticketNumber")).toUpperCase();
    var reportSysId = cleanValue(report.frameTaskSysId).toLowerCase();
    var expectedTicket = cleanValue(context.expectedSctaskNumber).toUpperCase();
    var expectedSysId = cleanValue(context.expectedTaskSysId).toLowerCase();
    if (expectedSysId && reportSysId && reportSysId !== expectedSysId) {
      return false;
    }
    if (expectedTicket && reportTicket && reportTicket !== expectedTicket) {
      return false;
    }
    return true;
  }

  function countChildReportsForCurrentTicket(wantCurrent) {
    var count = 0;
    var seen = {};
    Object.keys(frameReports).concat(Object.keys(acceptedChildReports)).forEach(function (key) {
      var report = frameReports[key] || acceptedChildReports[key];
      if (!report || report.isTop) {
        return;
      }
      var dedupe = frameReportDedupeKey(report) + "|" + cleanValue(report.requestId || "");
      if (seen[dedupe]) {
        return;
      }
      seen[dedupe] = true;
      if (reportBelongsToCurrentTicket(report) === wantCurrent) {
        count += 1;
      }
    });
    return count;
  }

  function frameReportStorageKey(report) {
    return [
      report.isTop ? "top" : "child",
      cleanValue(report.windowName || "frame"),
      cleanValue(report.frameUrl || "").slice(0, 160),
      cleanValue(fieldValue(report.fields, "ticketNumber") || ""),
      cleanValue(report.frameTaskSysId || ""),
      cleanValue(report.requestId || "")
    ].join("|");
  }

  function storeBootReport(boot) {
    bootReports[boot.frameId] = boot;
    if (isTopFrame()) {
      updateGenerateButtonText();
    }
    if (isTopFrame() && collectionActive && isValidChildBootReport(boot)) {
      requestExtractionFromFrames();
    }
  }

  function chooseBestReport() {
    var reports = allStoredFrameReports();
    if (!reports.length) {
      return null;
    }
    reports.sort(function (a, b) {
      var validA = isValidChildFormReport(a) ? 1 : 0;
      var validB = isValidChildFormReport(b) ? 1 : 0;
      if (validA !== validB) {
        return validB - validA;
      }
      var childA = !a.isTop ? 1 : 0;
      var childB = !b.isTop ? 1 : 0;
      if (childA !== childB) {
        return childB - childA;
      }
      var formA = isLikelyFormFrameReport(a) ? 1 : 0;
      var formB = isLikelyFormFrameReport(b) ? 1 : 0;
      if (formA !== formB) {
        return formB - formA;
      }
      var fallbackA = a.tableApiFallback && reportHasScTaskFallbackMinimum(a) ? 1 : 0;
      var fallbackB = b.tableApiFallback && reportHasScTaskFallbackMinimum(b) ? 1 : 0;
      if (fallbackA !== fallbackB) {
        return fallbackB - fallbackA;
      }
      return b.score - a.score;
    });
    var selected = reports[0];
    selected.selectionReason = buildSelectionReason(selected);
    return selected;
  }

  function allStoredFrameReports() {
    pruneStoredReportsForCurrentTicket();
    var combined = {};
    Object.keys(frameReports).forEach(function (key) {
      combined[key] = frameReports[key];
    });
    Object.keys(acceptedChildReports).forEach(function (key) {
      combined[key] = acceptedChildReports[key];
    });
    return Object.keys(combined).map(function (key) {
      return combined[key];
    });
  }

  function childReportHasCoreData(report) {
    return reportHasRequiredTaskFields(report);
  }

  function reportHasRequiredTaskFields(report) {
    var fields = report && report.fields ? report.fields : {};
    return !!(
      fieldValue(fields, "ticketNumber") &&
      fieldValue(fields, "ritmNumber") &&
      isSysId(fieldValue(fields, "ritmSysId")) &&
      fieldValue(fields, "assignmentGroup") &&
      fieldValue(fields, "userFullName") &&
      isSysId(fieldValue(fields, "requestedForSysId"))
    );
  }

  function reportHasScTaskFallbackMinimum(report) {
    var fields = report && report.fields ? report.fields : {};
    return !!(
      fieldValue(fields, "ticketNumber") &&
      isSysId(fieldValue(fields, "ritmSysId")) &&
      fieldValue(fields, "assignmentGroup")
    );
  }

  function hasAcceptedChildReport() {
    return Object.keys(acceptedChildReports).some(function (key) {
      return isMatchingChildFormReport(acceptedChildReports[key]);
    });
  }

  function isMatchingChildFormReport(report) {
    if (!report || report.isTop || !isLikelyFormFrameReport(report)) {
      return false;
    }
    correctTicketContextFromReport(report, "child form report matched current sys_id");
    var context = ticketContext || buildTicketContext();
    var ticketNumber = cleanValue(fieldValue(report.fields, "ticketNumber")).toUpperCase();
    var frameTaskSysId = cleanValue(report.frameTaskSysId).toLowerCase();
    var ticketMatches = !context.expectedSctaskNumber || !ticketNumber || ticketNumber === context.expectedSctaskNumber.toUpperCase();
    var sysIdMatches = !context.expectedTaskSysId || !frameTaskSysId || frameTaskSysId === context.expectedTaskSysId.toLowerCase();
    return ticketMatches && sysIdMatches;
  }

  function childReportAcceptanceReason(report) {
    if (!report.requestId && isMatchingChildFormReport(report)) {
      return "requestId missing but ticket/sys_id matched; accepted with warning.";
    }
    if (activeExtractionRequest && activeExtractionRequest.requestId && report.requestId !== activeExtractionRequest.requestId && isMatchingChildFormReport(report)) {
      return "requestId differed but ticket/sys_id matched current ticket; accepted with warning.";
    }
    return "SCTASK and sys_id matched current ticket.";
  }

  function normalizeExternalExtractionReport(report) {
    report = report || {};
    report.extractionReport = true;
    return normalizeStoredFrameReport(report);
  }

  function normalizeStoredFrameReport(report) {
    report = report || {};
    var normalizedFields = {};
    Object.keys(FIELD_LABELS).forEach(function (key) {
      var field = report.fields && report.fields[key];
      normalizedFields[key] = sourceValue(field && field.value, field && field.source ? field.source : "g_form bridge", field && field.detail);
    });
    report.fields = normalizedFields;
    report.frameId = report.frameId || ("external-" + cleanValue(report.windowName || "frame") + "-" + cleanValue(report.frameUrl || "").slice(0, 64));
    report.frameUrl = report.frameUrl || "";
    report.isTop = !!report.isTop;
    report.windowName = report.windowName || "";
    report.hasGForm = !!report.hasGForm;
    report.bridgeLoaded = !!report.bridgeLoaded;
    report.score = typeof report.score === "number" ? report.score : scoreReportFields(report);
    report.title = report.title || report.documentTitle || "";
    report.requestId = report.requestId || "";
    report.frameTaskSysId = report.frameTaskSysId || parseTaskSysIdFromUrl(report.frameUrl || "");
    report.reportTimestamp = report.reportTimestamp || Date.parse(report.collectedAt || "") || Date.now();
    report.userToken = report.userToken || "";
    report.userTokenSource = report.userTokenSource || (report.userToken ? "frame report" : "");
    report.userTokenFound = !!(report.userTokenFound || report.userToken);
    report.ticketFound = !!(report.ticketFound || fieldValue(report.fields, "ticketNumber"));
    report.debugRows = report.debugRows || makeDebugRows(report.fields);
    report.gFormDebug = report.gFormDebug || report.debug || [];
    report.rejections = report.rejections || [];
    report.visibleScan = report.visibleScan || [];
    report.catalogVariables = report.catalogVariables || [];
    report.startDateSearch = report.startDateSearch || emptyStartDateSearch();
    report.boot = report.boot || bootReports[report.frameId] || null;
    report.extractionSummary = report.extractionSummary || makeExtractionSummary(report.fields, report.hasGForm, report.bridgeLoaded);
    report.extractionDiagnostics = report.extractionDiagnostics || {};
    report.extractionDiagnostics.childExtractionFieldsCount = report.extractionDiagnostics.childExtractionFieldsCount || countFilledFields(report.fields);
    report.collectedAt = report.collectedAt || new Date().toISOString();
    return report;
  }

  function applyRequestContextToReport(report) {
    var request = activeExtractionRequest || buildPassiveExtractionRequest();
    report.requestId = request.requestId || "";
    report.expectedSctaskNumber = request.expectedSctaskNumber || "";
    report.expectedTaskSysId = request.expectedTaskSysId || "";
    report.topUrl = request.topUrl || "";
    report.navigationTimestamp = request.navigationTimestamp || latestNavigationAt;
    report.frameTaskSysId = parseTaskSysIdFromUrl(report.frameUrl || location.href);
    report.reportTimestamp = Date.now();
  }

  function buildPassiveExtractionRequest() {
    var context = ticketContext || buildTicketContext();
    return {
      requestId: latestRequestId || "",
      expectedSctaskNumber: context.expectedSctaskNumber || "",
      expectedTaskSysId: context.expectedTaskSysId || "",
      topUrl: context.topUrl || "",
      navigationTimestamp: latestNavigationAt,
      requestedAt: Date.now()
    };
  }

  function makeManualChildReportFromBoot(boot) {
    var context = ticketContext || buildTicketContext();
    var fields = {};
    Object.keys(FIELD_LABELS).forEach(function (key) {
      fields[key] = sourceValue("", "missing", "waiting for ServiceNow form data");
    });
    if (context.expectedSctaskNumber) {
      fields.ticketNumber = sourceValue(context.expectedSctaskNumber, "top frame", "current ticket context");
    }
    var report = {
      frameId: "manual-child-" + (boot.frameId || Date.now()),
      frameUrl: boot.frameUrl || "",
      isTop: false,
      windowName: boot.windowName || "gsft_main",
      hasGForm: !!boot.hasGFormAtBoot,
      bridgeLoaded: !!boot.hasGFormAtBoot,
      score: 180,
      title: boot.documentTitle || "",
      requestId: latestRequestId || "",
      frameTaskSysId: parseTaskSysIdFromUrl(boot.frameUrl || ""),
      reportTimestamp: Date.now(),
      ticketFound: !!context.expectedSctaskNumber,
      fields: fields,
      debugRows: makeDebugRows(fields),
      gFormDebug: [],
      rejections: [],
      visibleScan: [],
      catalogVariables: [],
      startDateSearch: emptyStartDateSearch(),
      boot: boot,
      extractionReport: true,
      extractionSummary: makeExtractionSummary(fields, !!boot.hasGFormAtBoot, !!boot.hasGFormAtBoot),
      extractionDiagnostics: { childExtractionError: "ServiceNow form data did not finish loading before timeout.", childExtractionFieldsCount: countFilledFields(fields) },
      iframeWarning: "Waiting for ServiceNow form data timed out. Manual mode is available.",
      collectedAt: new Date().toISOString()
    };
    return normalizeStoredFrameReport(report);
  }

  function staleReportReason(report) {
    if (!isTopFrame()) {
      return "";
    }
    correctTicketContextFromReport(report, "stale guard validation");
    var context = ticketContext || buildTicketContext();
    var ticketNumber = cleanValue(fieldValue(report.fields, "ticketNumber")).toUpperCase();
    var frameTaskSysId = cleanValue(report.frameTaskSysId);
    if (activeExtractionRequest && activeExtractionRequest.requestId && report.extractionReport && report.requestId !== activeExtractionRequest.requestId && !isMatchingChildFormReport(report)) {
      return "requestId mismatch";
    }
    if (context.expectedSctaskNumber && ticketNumber && ticketNumber.toUpperCase() !== context.expectedSctaskNumber.toUpperCase()) {
      return "SCTASK mismatch: expected " + context.expectedSctaskNumber + ", got " + ticketNumber;
    }
    if (context.expectedTaskSysId && frameTaskSysId && frameTaskSysId.toLowerCase() !== context.expectedTaskSysId.toLowerCase()) {
      return "task sys_id mismatch: expected " + context.expectedTaskSysId + ", got " + frameTaskSysId;
    }
    if (report.extractionReport && report.reportTimestamp && report.reportTimestamp < latestNavigationAt) {
      return "report timestamp older than latest navigation";
    }
    if (selectedReport && report.frameId === selectedReport.frameId) {
      var selectedMismatch = selectedFrameMismatchReason(report, selectedReport);
      if (selectedMismatch) {
        return selectedMismatch;
      }
    }
    return "";
  }

  function sameSelectedTicket(a, b) {
    var aTicket = cleanValue(fieldValue(a.fields, "ticketNumber")).toUpperCase();
    var bTicket = cleanValue(fieldValue(b.fields, "ticketNumber")).toUpperCase();
    var aSysId = cleanValue(a.frameTaskSysId).toLowerCase();
    var bSysId = cleanValue(b.frameTaskSysId).toLowerCase();
    var ticketMatches = !aTicket || !bTicket || aTicket === bTicket;
    var sysIdMatches = !aSysId || !bSysId || aSysId === bSysId;
    return ticketMatches && sysIdMatches &&
      cleanValue(a.frameUrl) === cleanValue(b.frameUrl);
  }

  function selectedFrameMismatchReason(report, selected) {
    if (sameSelectedTicket(report, selected)) {
      return "";
    }
    var reportTicket = cleanValue(fieldValue(report.fields, "ticketNumber")).toUpperCase();
    var selectedTicket = cleanValue(fieldValue(selected.fields, "ticketNumber")).toUpperCase();
    var reportSysId = cleanValue(report.frameTaskSysId).toLowerCase();
    var selectedSysId = cleanValue(selected.frameTaskSysId).toLowerCase();
    if (reportTicket && selectedTicket && reportTicket !== selectedTicket) {
      return "selected frame SCTASK mismatch: selected " + selectedTicket + ", report " + reportTicket;
    }
    if (reportSysId && selectedSysId && reportSysId !== selectedSysId) {
      return "selected frame sys_id mismatch: selected " + selectedSysId + ", report " + reportSysId;
    }
    if (cleanValue(report.frameUrl) !== cleanValue(selected.frameUrl)) {
      return "selected frame URL mismatch";
    }
    return "selected frame identity mismatch";
  }

  function reportMatchesTicketContext(report) {
    return !staleReportReason(report);
  }

  function recordIgnoredReport(report, reason) {
    staleGuard.ignoredCount += 1;
    staleGuard.ignoredReasons.push({
      reason: reason,
      frameUrl: report.frameUrl || "",
      windowName: report.windowName || "",
      ticketNumber: fieldValue(report.fields, "ticketNumber") || "",
      frameTaskSysId: report.frameTaskSysId || "",
      requestId: report.requestId || ""
    });
    if (staleGuard.ignoredReasons.length > 20) {
      staleGuard.ignoredReasons.shift();
    }
  }

  function recordChildReportDecision(report, accepted, reason) {
    if (!report.extractionReport || report.isTop) {
      return;
    }
    staleGuard.childReportDecisions.push({
      requestId: report.requestId || "",
      reportSctask: fieldValue(report.fields, "ticketNumber") || "",
      reportTaskSysId: report.frameTaskSysId || "",
      expectedSctask: (ticketContext && ticketContext.expectedSctaskNumber) || "",
      expectedTaskSysId: (ticketContext && ticketContext.expectedTaskSysId) || "",
      accepted: accepted,
      reason: reason || ""
    });
    if (staleGuard.childReportDecisions.length > 20) {
      staleGuard.childReportDecisions.shift();
    }
  }

  function scoreReportFields(report) {
    var score = 0;
    if (report.hasGForm) { score += 100; }
    if (report.bridgeLoaded) { score += 80; }
    if (!report.isTop && /\/sc_task\.do/i.test(report.frameUrl || "")) { score += 50; }
    if (fieldValue(report.fields, "assignmentGroup")) { score += 30; }
    if (fieldValue(report.fields, "ritmSysId") || fieldValue(report.fields, "ritmNumber")) { score += 30; }
    if (fieldValue(report.fields, "ticketNumber")) { score += 20; }
    if (report.isTop && !report.hasGForm) { score -= 100; }
    return score;
  }

  function makeExtractionSummary(fields, hasGForm, bridgeLoaded) {
    return {
      hasGForm: !!hasGForm,
      bridgeLoaded: !!bridgeLoaded,
      ticketNumber: fieldValue(fields, "ticketNumber") || "",
      ritmNumber: fieldValue(fields, "ritmNumber") || "",
      ritmSysId: fieldValue(fields, "ritmSysId") || "",
      assignmentGroup: fieldValue(fields, "assignmentGroup") || "",
      requestedFor: fieldValue(fields, "userFullName") || "",
      requestedForSysId: fieldValue(fields, "requestedForSysId") || "",
      shortDescription: fieldValue(fields, "shortDescription") || ""
    };
  }

  function countFilledFields(fields) {
    return Object.keys(fields || {}).filter(function (key) {
      return !!fieldValue(fields, key);
    }).length;
  }

  function cloneObject(value) {
    var clone = {};
    Object.keys(value || {}).forEach(function (key) {
      clone[key] = value[key];
    });
    return clone;
  }

  function chooseBestChildFormReport() {
    var reports = allStoredFrameReports().filter(function (report) {
      return isLikelyFormFrameReport(report);
    });
    if (!reports.length) {
      return null;
    }
    reports.sort(function (a, b) {
      var validA = isValidChildFormReport(a) ? 1 : 0;
      var validB = isValidChildFormReport(b) ? 1 : 0;
      if (validA !== validB) {
        return validB - validA;
      }
      var fallbackA = a.tableApiFallback && reportHasScTaskFallbackMinimum(a) ? 1 : 0;
      var fallbackB = b.tableApiFallback && reportHasScTaskFallbackMinimum(b) ? 1 : 0;
      if (fallbackA !== fallbackB) {
        return fallbackB - fallbackA;
      }
      var extractionA = a.extractionReport ? 1 : 0;
      var extractionB = b.extractionReport ? 1 : 0;
      if (extractionA !== extractionB) {
        return extractionB - extractionA;
      }
      return b.score - a.score;
    });
    reports[0].selectionReason = buildSelectionReason(reports[0]);
    return reports[0];
  }

  function bestValidChildBootReport() {
    var boots = Object.keys(bootReports).map(function (key) {
      return bootReports[key];
    }).filter(isValidChildBootReport);
    if (!boots.length) {
      return null;
    }
    boots.sort(function (a, b) {
      var gFormA = a.hasGFormAtBoot ? 1 : 0;
      var gFormB = b.hasGFormAtBoot ? 1 : 0;
      if (gFormA !== gFormB) {
        return gFormB - gFormA;
      }
      var namedA = a.windowName === "gsft_main" ? 1 : 0;
      var namedB = b.windowName === "gsft_main" ? 1 : 0;
      if (namedA !== namedB) {
        return namedB - namedA;
      }
      return /sc_task\.do/i.test(b.frameUrl || "") - /sc_task\.do/i.test(a.frameUrl || "");
    });
    return boots[0];
  }

  function isValidChildBootReport(boot) {
    return !!(boot &&
      !boot.isTop &&
      boot.hasGFormAtBoot &&
      (boot.windowName === "gsft_main" || /\/sc_task\.do/i.test(boot.frameUrl || "") || /sc_task\.do\?/i.test(boot.frameUrl || "")));
  }

  function attachSelectionDiagnostics(report, started, childReason, topReason) {
    var childBoot = bestValidChildBootReport();
    var childExtraction = Object.keys(frameReports).map(function (key) {
      return frameReports[key];
    }).some(function (candidate) {
      return isLikelyFormFrameReport(candidate) && candidate.extractionReport;
    });
    var extractionDiagnostics = report.extractionDiagnostics || {};
    report.selectionDiagnostics = {
      requestExtractionSent: messagingDiagnostics.requestExtractionSent,
      childBootReceived: !!childBoot,
      childExtractionReportReceived: childExtraction,
      topRawChildExtractionReportReceived: staleGuard.rawChildExtractionReports > 0,
      topAcceptedChildExtractionReport: staleGuard.acceptedChildExtractionReports > 0,
      acceptedChildInsertedIntoFrameReports: staleGuard.acceptedChildInsertedIntoFrameReports,
      selectedAcceptedChildReport: staleGuard.selectedAcceptedChildReport,
      selectedAcceptedChildReason: staleGuard.selectedAcceptedChildReason,
      childExtractionRejectReason: latestChildRejectReason(),
      extractionReportWaitMs: Date.now() - started,
      childDecision: childReason || "",
      childBootFrameUrl: childBoot ? childBoot.frameUrl : "",
      childBootWindowName: childBoot ? childBoot.windowName : "",
      topFrameDecision: topReason || "",
      childReceivedRequestExtraction: !!extractionDiagnostics.childReceivedRequestExtraction,
      childExtractionAttempted: !!extractionDiagnostics.childExtractionAttempted,
      childExtractionError: extractionDiagnostics.childExtractionError || "",
      childExtractionFieldsCount: extractionDiagnostics.childExtractionFieldsCount || messagingDiagnostics.childExtractionFieldsCount || 0,
      childExtractionReportSent: !!(extractionDiagnostics.childExtractionReportSent || extractionDiagnostics.childExtractionReportPosted || messagingDiagnostics.topReceivedChildExtractionReport),
      topReceivedChildExtractionReport: messagingDiagnostics.topReceivedChildExtractionReport
    };
  }

  function latestChildRejectReason() {
    for (var i = staleGuard.childReportDecisions.length - 1; i >= 0; i--) {
      if (!staleGuard.childReportDecisions[i].accepted) {
        return staleGuard.childReportDecisions[i].reason || "";
      }
    }
    return "";
  }

  function isValidChildFormReport(report) {
    return !!(report &&
      !report.isTop &&
      report.hasGForm &&
      report.bridgeLoaded &&
      isLikelyFormFrameReport(report) &&
      (fieldValue(report.fields, "ritmSysId") || fieldValue(report.fields, "ritmNumber")) &&
      fieldValue(report.fields, "assignmentGroup"));
  }

  function isLikelyFormFrameReport(report) {
    return !!(report && (
      /\/sc_task\.do/i.test(report.frameUrl || "") ||
      /sc_task\.do\?/i.test(report.frameUrl || "") ||
      report.windowName === "gsft_main" ||
      (report.boot && report.boot.windowName === "gsft_main")
    ) && (!report.isTop || isDirectClassicScTaskPage(report.frameUrl || location.href)));
  }

  function buildSelectionReason(report) {
    var reasons = [];
    if (report.hasGForm) {
      reasons.push("g_form bridge exists");
    }
    if (!report.isTop && /\/sc_task\.do/i.test(report.frameUrl)) {
      reasons.push("URL contains sc_task.do");
    }
    if (report.fields.item && report.fields.item.value) {
      reasons.push("Item found");
    }
    if (report.visibleScan && report.visibleScan.length) {
      reasons.push("visible ServiceNow label/value pairs found");
    }
    if (report.isTop && !report.hasGForm) {
      reasons.push("top frame penalty applied");
    }
    return reasons.join("; ") || "highest available frame score";
  }

  function collectFrameReport() {
    var frameStart = performance.now();
    gFormPollsCount += 1;
    var hasBridge = !!bridgeReport;
    var hasGForm = !!(bridgeReport && bridgeReport.hasGForm);
    var skipHeavyDom = (isTopFrame() && isUnifiedNavigationPage(location.href) && !hasGForm) ||
      (isTopFrame() && isDirectClassicScTaskPage(location.href));
    var startDateSearch = skipHeavyDom ? emptyStartDateSearch() : findStartDateInDocument(document);
    var catalogVariables = skipHeavyDom ? [] : scanCatalogVariables();
    var visibleScan = skipHeavyDom ? [] : mergeLabelRows(scanVisibleServiceNowLabels(), catalogVariables);
    if (startDateSearch.acceptedRawStartDate) {
      visibleScan = mergeLabelRows(visibleScan, [{ label: "Start Date", value: startDateSearch.acceptedRawStartDate, detail: "targeted Start Date DOM scan" }]);
    }
    var collected = collectFieldsForFrame(visibleScan);
    var fields = collected.fields;
    var score = scoreFrame(fields, visibleScan, hasBridge, hasGForm);
    if (currentPerf && currentPerf.active) {
      currentPerf.gFormExtractionMs += elapsed(frameStart);
    }
    return {
      frameId: FRAME_ID,
      frameUrl: location.href,
      isTop: isTopFrame(),
      windowName: window.name || "",
      hasGForm: hasGForm,
      bridgeLoaded: hasBridge,
      userToken: bridgeReport ? bridgeReport.userToken : "",
      userTokenSource: bridgeReport ? bridgeReport.userTokenSource : "",
      userTokenFound: !!(bridgeReport && bridgeReport.userTokenFound),
      score: score,
      title: document.title,
      ticketFound: !!(fields.ticketNumber && fields.ticketNumber.value),
      requestId: activeExtractionRequest ? activeExtractionRequest.requestId : "",
      frameTaskSysId: parseTaskSysIdFromUrl(location.href),
      reportTimestamp: Date.now(),
      fields: fields,
      debugRows: makeDebugRows(fields),
      gFormDebug: bridgeReport ? bridgeReport.debug : [],
      rejections: collected.rejections,
      visibleScan: visibleScan,
      catalogVariables: catalogVariables,
      startDateSearch: startDateSearch,
      boot: bootReports[FRAME_ID] || makeBootReport(),
      collectedAt: new Date().toISOString()
    };
  }

  function emptyStartDateSearch() {
    return {
      frameUrl: location.href,
      isTop: isTopFrame(),
      labelFound: false,
      nearbyCandidates: [],
      acceptedRawStartDate: ""
    };
  }

  function collectFieldsForFrame(visibleScan) {
    var fields = {};
    var rejections = [];
    Object.keys(FIELD_MAPPINGS).forEach(function (key) {
      fields[key] = firstValidValue(key, [
        readFromBridge(key),
        readFromDomLabels(key, visibleScan)
      ], rejections);
    });

    fields.ticketNumber = firstNonEmpty([
      fields.ticketNumber,
      sourceValue(findTicketNumber(document.body ? document.body.innerText : ""), "visible text", "SCTASK pattern"),
      sourceValue(findTicketNumber(location.href), "URL", "location.href"),
      sourceValue(findTicketNumber(document.title), "title", "document.title")
    ]);

    if (!fields.username.value) {
      fields.username = firstValidValue("username", [
        sourceValue(findUsernameNearUser(fields.userFullName.value), "DOM", "visible text near User")
      ], rejections);
    }

    fields.date = sourceValue(formatToday(), "generated", "temporary current local date");
    var inferred = inferDeploymentTitle(fields);
    if (!fields.deploymentType.value && inferred) {
      fields.deploymentType = sourceValue(inferred.value, "inferred", inferred.reason);
    }
    return { fields: fields, rejections: rejections };
  }

  function readFromBridge(key) {
    var field = bridgeReport && bridgeReport.fields && bridgeReport.fields[key];
    if (!field || !field.value) {
      return sourceValue("", "g_form bridge", "no bridge value");
    }
    return sourceValue(field.value, "g_form bridge", field.detail || "MAIN-world bridge");
  }

  function readFromDomLabels(key, visibleScan) {
    var labels = (FIELD_MAPPINGS[key] && FIELD_MAPPINGS[key].labels) || [];
    for (var i = 0; i < labels.length; i++) {
      var found = findScanValue(labels[i], visibleScan) || getValueNearLabel(labels[i], key);
      if (found.value) {
        return sourceValue(found.value, "DOM", found.detail);
      }
    }
    return sourceValue("", "DOM", "no visible label match");
  }

  function scoreFrame(fields, visibleScan, hasBridge, hasGForm) {
    var score = 0;
    var hasFormFields = false;
    if (hasGForm) {
      score += 100;
    }
    if (hasBridge && anyBridgeValue()) {
      score += 80;
    }
    if (!isTopFrame() && /\/sc_task\.do/i.test(location.href)) {
      score += 50;
    }
    if (fieldValue(fields, "item")) {
      score += 40;
      hasFormFields = true;
    }
    if (fieldValue(fields, "assignmentGroup")) {
      score += 30;
      hasFormFields = true;
    }
    if (fieldValue(fields, "deploymentType")) {
      score += 30;
      hasFormFields = true;
    }
    if (fieldValue(fields, "os") || fieldValue(fields, "model")) {
      score += 20;
      hasFormFields = true;
    }
    if (fieldValue(fields, "serialNumber")) {
      score += 20;
      hasFormFields = true;
    }
    if (visibleScan.length) {
      hasFormFields = true;
    }
    if (isTopFrame() && !hasGForm) {
      score -= 100;
    }
    if (isTopFrame() && !hasGForm && !fieldValue(fields, "ritmSysId") && !fieldValue(fields, "assignmentGroup")) {
      score -= 200;
    }
    if (/\/now\/nav\/ui\/classic/i.test(location.href) && !hasFormFields) {
      score -= 50;
    }
    return score;
  }

  function anyBridgeValue() {
    if (!bridgeReport || !bridgeReport.fields) {
      return false;
    }
    return Object.keys(bridgeReport.fields).some(function (key) {
      return !!bridgeReport.fields[key].value;
    });
  }

  function dedupeFrameReportsForSummary(reports, selected) {
    var byKey = {};
    (reports || []).forEach(function (report) {
      var key = frameReportDedupeKey(report);
      var current = byKey[key];
      if (!current || isBetterSummaryReport(report, current, selected)) {
        byKey[key] = report;
      }
    });
    return Object.keys(byKey).map(function (key) {
      return byKey[key];
    }).sort(function (a, b) {
      return b.score - a.score;
    });
  }

  function frameReportDedupeKey(report) {
    return [
      cleanValue(report && report.frameUrl),
      cleanValue(report && report.windowName),
      cleanValue(fieldValue(report && report.fields, "ticketNumber"))
    ].join("|");
  }

  function isBetterSummaryReport(candidate, current, selected) {
    if (selected) {
      var candidateSelected = candidate.frameId === selected.frameId ? 1 : 0;
      var currentSelected = current.frameId === selected.frameId ? 1 : 0;
      if (candidateSelected !== currentSelected) {
        return candidateSelected > currentSelected;
      }
    }
    if ((candidate.score || 0) !== (current.score || 0)) {
      return (candidate.score || 0) > (current.score || 0);
    }
    return String(candidate.collectedAt || "") > String(current.collectedAt || "");
  }

  function makeStateFromReport(report) {
    if (!report) {
      var fallbackFields = {};
      Object.keys(FIELD_LABELS).forEach(function (key) {
        fallbackFields[key] = sourceValue("", "missing", "ServiceNow task data was not available");
      });
      var context = ticketContext || buildTicketContext();
      if (context.expectedSctaskNumber) {
        fallbackFields.ticketNumber = sourceValue(context.expectedSctaskNumber, "top frame", "current ticket context");
      }
      report = normalizeExternalExtractionReport({
        frameId: "unavailable-" + (context.expectedTaskSysId || Date.now()),
        frameUrl: context.topUrl || location.href,
        isTop: isTopFrame(),
        windowName: window.name || "",
        hasGForm: !!(bridgeReport && bridgeReport.hasGForm),
        bridgeLoaded: !!bridgeReport,
        score: 0,
        title: document.title || "",
        requestId: latestRequestId || "",
        frameTaskSysId: context.expectedTaskSysId || parseTaskSysIdFromUrl(location.href),
        reportTimestamp: Date.now(),
        fields: fallbackFields,
        debugRows: makeDebugRows(fallbackFields),
        iframeWarning: fallbackErrorSummary(),
        collectedAt: new Date().toISOString()
      });
      report.formReadiness = makeFormReadiness(report, 0, Date.now(), false, fallbackErrorSummary());
      report.formReadiness.result = "timed out";
      report.formReadiness.finalReason = fallbackErrorSummary();
      report.formDataTimedOut = true;
    }
    return {
      fields: report.fields,
      warnings: buildWarnings(report.fields, report.ritmLookup),
      selectedReport: report,
      ticketContext: ticketContext || buildTicketContext(),
      staleGuard: staleGuard,
      ui: getUiDiagnostics(),
      retryHandler: cloneObject(retryHandlerDebug),
      extractionPipeline: cloneObject(extractionPipelineDebug),
      formReadiness: report.formReadiness || makeFormReadiness(report, 0, Date.now(), false, ""),
      bootReports: Object.keys(bootReports).map(function (key) { return bootReports[key]; }),
      frameReports: dedupeFrameReportsForSummary(allStoredFrameReports(), report)
    };
  }

  function getUiDiagnostics() {
    var readiness = getUiReadiness();
    var button = document.getElementById(UI_BUTTON_ID);
    return {
      currentUiState: uiState,
      buttonInstancesFound: document.querySelectorAll("#" + UI_BUTTON_ID).length,
      legacyButtonInstancesFound: document.querySelectorAll("#" + APP_ID + "-generate-button").length,
      rootInstancesFound: document.querySelectorAll("#" + UI_ROOT_ID).length,
      modalInstancesFound: document.querySelectorAll("#" + UI_MODAL_ID).length,
      serviceNowSpinnerVisible: readiness.serviceNowSpinnerVisible,
      gsftMainReady: readiness.gsftMainReady,
      gFormReady: readiness.gFormReady,
      gFormRequiredFieldsReady: readiness.gFormRequiredFieldsReady,
      tableApiFallbackAttempted: readiness.tableApiFallbackAttempted,
      tableApiFallbackSucceeded: readiness.tableApiFallbackSucceeded,
      generateEnabledBecause: readiness.generateEnabledBecause,
      selectedFrameUrlReady: readiness.selectedFrameUrlReady,
      frameDocumentReady: readiness.frameDocumentReady,
      minimumReady: readiness.minimumReady,
      canGenerate: readiness.canGenerate,
      loadingTimedOut: readiness.loadingTimedOut,
      loadingElapsedMs: readiness.loadingElapsedMs,
      buttonDisabled: !!(button && button.disabled),
      clickIgnoredBecauseLoading: clickIgnoredBecauseLoading,
      clickIgnoredBecauseRequiredFieldsMissing: clickIgnoredBecauseRequiredFieldsMissing,
      extractionInProgress: extractionInProgress,
      lastClickTimestamp: lastClickTimestamp,
      duplicateClickIgnored: duplicateClickIgnored,
      longTaskAvoidanceYields: longTaskAvoidanceYields,
      observerEventsDebounced: observerEventsDebounced,
      modalOpenedAfterFieldsReady: modalOpenedAfterFieldsReady,
      blankModalPrevented: blankModalPrevented,
      rootCreatedCount: rootCreatedCount,
      buttonCreatedCount: buttonCreatedCount,
      modalCreatedCount: modalCreatedCount,
      uiStateChangeCount: uiStateChangeCount,
      uiRenderCount: uiRenderCount,
      scheduledRenderCount: scheduledRenderCount,
      actualRenderCount: actualRenderCount,
      skippedRenderScheduleCount: skippedRenderScheduleCount,
      buttonStateNoOpSkippedCount: buttonStateNoOpSkippedCount,
      viewModelNoOpSkippedCount: viewModelNoOpSkippedCount,
      renderCoalescedCount: renderCoalescedCount,
      loadingRenderSuppressedCount: loadingRenderSuppressedCount,
      lastRenderDelayMs: lastRenderDelayMs,
      domWriteCount: domWriteCount,
      noOpDomWriteSkippedCount: noOpDomWriteSkippedCount,
      renderReasonsLastRun: renderReasonsLastRun.join(", "),
      duplicateStateUpdateSkippedCount: duplicateStateUpdateSkippedCount,
      throttledUiUpdateCount: throttledUiUpdateCount,
      modalUnmountCount: modalUnmountCount,
      buttonUnmountCount: buttonUnmountCount
    };
  }

  function enrichStateWithRitm(state) {
    var report = state.selectedReport || {};
    var fields = cloneFields(state.fields || {});
    var ritmNumber = cleanValue(fieldValue(fields, "ritmNumber"));
    var ritmSysId = cleanValue(fieldValue(fields, "ritmSysId"));
    if (report.formDataTimedOut || (state.formReadiness && state.formReadiness.result === "timed out")) {
      var timeoutLookup = makeEmptyRitmLookup(ritmNumber, ritmSysId, false, "ServiceNow form data was not ready before timeout.");
      report.ritmLookup = timeoutLookup;
      report.fields = fields;
      state.fields = fields;
      state.warnings = buildWarnings(fields, timeoutLookup);
      return Promise.resolve(state);
    }
    if (isRitmNumber(fieldValue(fields, "item"))) {
      if (!ritmNumber) {
        ritmNumber = fieldValue(fields, "item");
      }
      fields.item = sourceValue("", "RITM", "request_item is a RITM reference, not the catalog item");
    }
    var bestStartDate = bestStartDateFromReports();
    if (bestStartDate && bestStartDate.acceptedRawStartDate) {
      fields.startDate = sourceValue(bestStartDate.acceptedRawStartDate, "Start Date search", bestStartDate.frameUrl || "frame DOM");
    }
    if (!ritmSysId || isRitmNumber(ritmSysId)) {
      var lookup = makeEmptyRitmLookup(ritmNumber, ritmSysId, !!ritmNumber, "RITM sys_id was not available from g_form.getValue(\"request_item\")");
      report.ritmLookup = lookup;
      report.fields = fields;
      state.fields = fields;
      state.warnings = buildWarnings(fields, lookup);
      return Promise.resolve(state);
    }
    return fetchRitmDetails(ritmNumber, ritmSysId, report).then(function (lookup) {
      applyRitmLookupToFields(fields, lookup);
      report.ritmLookup = lookup;
      report.fields = fields;
      report.debugRows = makeDebugRows(fields);
      state.fields = fields;
      state.warnings = buildWarnings(fields, lookup);
      return state;
    });
  }

  function cloneFields(fields) {
    var clone = {};
    Object.keys(fields || {}).forEach(function (key) {
      clone[key] = sourceValue(fields[key].value, fields[key].source, fields[key].detail);
    });
    return clone;
  }

  function makeEmptyRitmLookup(ritmNumber, ritmSysId, attempted, errorMessage) {
    return {
      attempted: attempted,
      succeeded: false,
      ritmNumber: ritmNumber || "",
      ritmSysId: ritmSysId || "",
      apiPath: "",
      credentialsIncludeUsed: false,
      userTokenFound: false,
      userTokenSource: "",
      httpStatus: "",
      responseContentType: "",
      responseUrl: "",
      responseLookedLikeJson: false,
      responseLookedLikeLoginHtml: false,
      catalogItem: "",
      shortDescription: "",
      descriptionFound: false,
      variablesFoundCount: 0,
      variables: [],
      resolvedReferences: [],
      osDecision: makeEmptyOsDecision(),
      modelDecision: { candidates: [], finalModel: "", reason: "" },
      dateDecision: null,
      onsiteFallback: { source: "none", rawValue: "", displayValue: "", accepted: false, reason: "", lookupAttempted: false, cacheHit: false, httpStatus: "", uOnboardingLocationRaw: "", parsedDisplay: "" },
      employeeStartDateLookup: { requestedForSysId: "", attempts: [], candidates: [], acceptedRawStartDate: "", errorMessage: "" },
      fetchStartedAt: "",
      responseReceivedAt: "",
      fetchTimingSource: "",
      blockedByPreviousWait: false,
      browserMainThreadBlocked: "not detected",
      requestedForDisplay: "",
      requestedForSysId: "",
      requestedForSource: "",
      errorMessage: errorMessage || ""
    };
  }

  function makeEmptyOsDecision() {
    return {
      candidates: [],
      selectOperatingSystemRaw: "",
      selectOperatingSystemDisplay: "",
      osNeededRaw: "",
      osNeededDisplay: "",
      numericOsChoiceLookupAttempted: false,
      numericOsChoiceLookupTableStatus: "",
      finalOs: "",
      reason: ""
    };
  }

  function fetchRitmDetails(ritmNumber, ritmSysId, report) {
    var apiPath = "/api/now/table/sc_req_item/" + encodeURIComponent(ritmSysId) + "?sysparm_display_value=true&sysparm_fields=number,cat_item,short_description,description,requested_for,start_date,requested_start_date,need_by,due_date,required_by,variables";
    var lookup = makeEmptyRitmLookup(ritmNumber, ritmSysId, true, "");
    lookup.apiPath = apiPath;
    lookup.credentialsIncludeUsed = true;
    var ritmStart = performance.now();
    var ritmWallStart = Date.now();
    lookup.fetchStartedAt = new Date(ritmWallStart).toISOString();
    lookup.blockedByPreviousWait = !!(currentPerf && currentPerf.frameSelectionMs > 1000);
    return serviceNowJsonFetch(apiPath, report, 3000, "ritm:" + ritmSysId).then(function (fetchResult) {
      var ritmWallElapsed = Date.now() - ritmWallStart;
      var ritmPerfElapsed = elapsed(ritmStart);
      lookup.responseReceivedAt = new Date().toISOString();
      lookup.fetchTimingSource = fetchResult.fromCache ? "cache/no network call" : "network fetch";
      lookup.browserMainThreadBlocked = Math.abs(ritmWallElapsed - ritmPerfElapsed) > 1000 ? "possible clock gap during RITM lookup" : "not detected";
      lookup.userTokenFound = !!fetchResult.userTokenFound;
      lookup.userTokenSource = fetchResult.tokenSource || "";
      lookup.httpStatus = fetchResult.status;
      lookup.responseContentType = fetchResult.contentType || "";
      lookup.responseUrl = fetchResult.responseUrl || "";
      lookup.responseLookedLikeJson = !!fetchResult.lookedLikeJson;
      lookup.responseLookedLikeLoginHtml = !!fetchResult.lookedLikeLoginHtml;
      if (!fetchResult.ok) {
        lookup.errorMessage = fetchResult.error || (fetchResult.status === 401
          ? "ServiceNow API session expired or access denied for this record. Refresh ServiceNow and try again."
          : fetchResult.lookedLikeLoginHtml
          ? "ServiceNow returned a login page or blocked API access. Existing session was not accepted for this API call."
          : "RITM fetch failed with HTTP " + (fetchResult.status || ""));
        addPerf("ritmLookupMs", elapsed(ritmStart));
        return lookup;
      }
        var result = fetchResult.result || {};
        lookup.succeeded = true;
        lookup.ritmNumber = cleanValue(displayValue(result.number)) || ritmNumber;
        lookup.catalogItem = cleanValue(displayValue(result.cat_item));
        lookup.shortDescription = cleanValue(displayValue(result.short_description));
        lookup.descriptionFound = !!cleanValue(displayValue(result.description));
        lookup.description = cleanValue(displayValue(result.description));
        lookup.requestedForDisplay = apiDisplay(result, "requested_for");
        lookup.requestedForSysId = isSysId(apiRaw(result, "requested_for")) ? apiRaw(result, "requested_for") : "";
        lookup.requestedForSource = lookup.requestedForDisplay || lookup.requestedForSysId ? "RITM response requested_for" : "";
        lookup.ritmStartDate = cleanValue(displayValue(result.start_date) || displayValue(result.requested_start_date) || displayValue(result.need_by) || displayValue(result.due_date) || displayValue(result.required_by));
        lookup.variables = extractVariablesFromRitmResult(result);
        return yieldToBrowser().then(function () {
          return fetchRitmVariables(ritmSysId, report);
        }).then(function (variableRows) {
          lookup.variables = mergeVariableRows(lookup.variables, variableRows);
          lookup.variablesFoundCount = lookup.variables.length;
          addPerf("ritmLookupMs", elapsed(ritmStart));
          return yieldToBrowser().then(function () {
            return resolveRitmReferences(lookup, report);
          }).then(function () {
            return lookup;
          });
        });
    }).catch(function (err) {
      lookup.errorMessage = err && err.message ? err.message : String(err);
      addPerf("ritmLookupMs", elapsed(ritmStart));
      return lookup;
    });
  }

  function fetchRitmVariables(ritmSysId, report) {
    var path = "/api/now/table/sc_item_option_mtom?sysparm_display_value=all&sysparm_query=request_item=" + encodeURIComponent(ritmSysId) + "&sysparm_fields=sc_item_option,sc_item_option.value,sc_item_option.item_option_new,sc_item_option.item_option_new.name,sc_item_option.item_option_new.question_text,sc_item_option.item_option_new.label,item_option_new";
    return serviceNowJsonFetch(path, report, 3000, "ritmvars-all:" + ritmSysId).then(function (result) {
      return result.ok ? parseVariableMtomRows(result.result || []) : [];
    }).catch(function () {
      return [];
    });
  }

  function serviceNowJsonFetch(path, report, timeoutMs, cacheKey) {
    cacheKey = cacheKey || cacheKeyForPath(path);
    var kind = apiKindForPath(path);
    apiAuthDebug.sharedFetchHelperUsed = true;
    apiAuthDebug.automaticSignInRedirectAttempted = false;
    var negativeKey = negativeCacheKeyForPath(path);
    var pendingKey = negativeKey || cacheKey || path;
    var cached = getCachedValue(cacheKey);
    var hitKey = cached ? cacheKey : "";
    if (!cached && negativeKey) {
      cached = getCachedValue(negativeKey);
      hitKey = cached ? negativeKey : "";
    }
    if (cached) {
      var cachedToken = getServiceNowToken(report, false);
      recordApiTokenUse(kind, cachedToken);
      recordCacheHit(hitKey);
      var cachedResult = Object.assign({}, cached, {
        fromCache: true,
        userToken: cachedToken.token || "",
        userTokenFound: !!cachedToken.token,
        tokenSource: cachedToken.source || ""
      });
      recordApiResult(kind, cachedResult, false);
      return Promise.resolve(cachedResult);
    }
    if (pendingApiFetches[pendingKey]) {
      return pendingApiFetches[pendingKey].then(function (result) {
        return Object.assign({}, result);
      });
    }
    recordCacheMiss(cacheKey);
    var firstToken = getServiceNowToken(report, false);
    recordApiTokenUse(kind, firstToken);

    function runFetch(tokenInfo) {
      var headers = { Accept: "application/json" };
      if (tokenInfo && tokenInfo.token) {
        headers["X-UserToken"] = tokenInfo.token;
      }
      if (currentPerf && currentPerf.active) {
        currentPerf.apiCallsMade += 1;
      }
      return queuedFetch(path, { credentials: "include", headers: headers }, timeoutMs || 2000).then(function (response) {
      return response.text().then(function (bodyText) {
        var contentType = response.headers.get("content-type") || "";
        var base = {
          ok: false,
          status: response.status,
          contentType: contentType,
          responseUrl: response.url || "",
          result: null,
          lookedLikeJson: looksLikeJson(contentType, bodyText),
          lookedLikeLoginHtml: looksLikeLoginHtml(contentType, response.url || "", bodyText),
          userToken: tokenInfo && tokenInfo.token || "",
          userTokenFound: !!(tokenInfo && tokenInfo.token),
          tokenSource: tokenInfo && tokenInfo.source || ""
        };
        if (looksLikeLoginHtml(contentType, response.url || "", bodyText) || !response.ok || !looksLikeJson(contentType, bodyText)) {
          if (response.status === 404) {
            setCachedValue(negativeKey || cacheKey, Object.assign({}, base, { userToken: "" }), NEGATIVE_CACHE_TTL);
          }
          return base;
        }
        try {
          var parsed = {
            ok: true,
            status: response.status,
            contentType: contentType,
            responseUrl: response.url || "",
            result: JSON.parse(bodyText).result,
            lookedLikeJson: true,
            lookedLikeLoginHtml: false,
            userTokenFound: !!(tokenInfo && tokenInfo.token),
            tokenSource: tokenInfo && tokenInfo.source || ""
          };
          setCachedValue(cacheKey, parsed, SUCCESS_CACHE_TTL);
          return Object.assign({}, parsed, { userToken: tokenInfo && tokenInfo.token || "" });
        } catch (err) {
          base.error = err && err.message ? err.message : String(err);
          return base;
        }
      });
      });
    }

    var fetchPromise = runFetch(firstToken).then(function (result) {
      recordApiResult(kind, result, false);
      if (result.status === 401) {
        var freshToken = getServiceNowToken(report, true);
        recordApiRetry(kind, freshToken);
        return runFetch(freshToken).then(function (retryResult) {
          recordApiResult(kind, retryResult, true);
          if (retryResult.status === 401) {
            apiAuthDebug.authWarningShown = true;
          }
          return retryResult;
        });
      }
      return result;
    }).catch(function (err) {
      return { ok: false, status: "", contentType: "", responseUrl: "", result: null, error: err && err.message ? err.message : String(err), userToken: firstToken.token || "", userTokenFound: !!firstToken.token, tokenSource: firstToken.source || "" };
    }).finally(function () {
      delete pendingApiFetches[pendingKey];
    });
    pendingApiFetches[pendingKey] = fetchPromise;
    return fetchPromise;
  }

  function recordCacheHit(key) {
    if (!currentPerf || !currentPerf.active) {
      return;
    }
    currentPerf.cacheHits += 1;
    currentPerf.apiCallsSkippedByCache += 1;
    currentPerf.cacheHitKeys.push(key || "");
  }

  function recordCacheMiss(key) {
    if (!currentPerf || !currentPerf.active) {
      return;
    }
    currentPerf.cacheMisses += 1;
    currentPerf.cacheMissKeys.push(key || "");
  }

  function queuedFetch(path, options, timeoutMs) {
    return new Promise(function (resolve, reject) {
      fetchQueue.push({ path: path, options: options, timeoutMs: timeoutMs, resolve: resolve, reject: reject });
      drainFetchQueue();
    });
  }

  function drainFetchQueue() {
    if (activeFetches >= MAX_CONCURRENT_API_CALLS || !fetchQueue.length) {
      return;
    }
    var item = fetchQueue.shift();
    activeFetches += 1;
    fetchWithTimeout(item.path, item.options, item.timeoutMs).then(item.resolve, item.reject).finally(function () {
      activeFetches -= 1;
      drainFetchQueue();
    });
  }

  function fetchWithTimeout(path, options, timeoutMs) {
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = null;
    var fetchOptions = Object.assign({}, options || {});
    if (controller) {
      fetchOptions.signal = controller.signal;
      timer = window.setTimeout(function () {
        controller.abort();
      }, timeoutMs || 2000);
    }
    return fetch(path, fetchOptions).finally(function () {
      if (timer) {
        window.clearTimeout(timer);
      }
    });
  }

  function cacheKeyForPath(path) {
    var tableMatch = String(path || "").match(/\/api\/now\/table\/([^/?]+)\/([0-9a-f]{32})/i);
    if (tableMatch) {
      var table = tableMatch[1];
      var sysId = tableMatch[2];
      if (table === "sc_req_item") { return "ritm:" + sysId; }
      if (table === "sys_user") { return "user:" + sysId; }
      if (table === "alm_hardware" || table === "cmdb_ci_computer") { return "asset:" + sysId; }
      if (table === "cmdb_model" || table === "cmdb_hardware_product_model") { return "model:" + sysId; }
      if (table === "cmn_location") { return "location:" + sysId; }
      return table + ":" + sysId;
    }
    var requestItemMatch = String(path || "").match(/request_item=([^&]+)/i);
    if (requestItemMatch) {
      return "ritmvars:" + decodeURIComponent(requestItemMatch[1]);
    }
    var userQueryMatch = String(path || "").match(/sys_id=([0-9a-f]{32})/i);
    if (/\/api\/now\/table\/sys_user\?/i.test(path || "") && userQueryMatch) {
      return "user:" + userQueryMatch[1] + ":query";
    }
    return "path:" + path;
  }

  function negativeCacheKeyForPath(path) {
    var tableMatch = String(path || "").match(/\/api\/now\/table\/([^/?]+)\/([0-9a-f]{32})/i);
    return tableMatch ? "negative:" + tableMatch[1] + ":" + tableMatch[2] : "";
  }

  function getCachedValue(key) {
    if (!key) {
      return null;
    }
    var now = Date.now();
    var item = memoryCache[key];
    if (!item) {
      try {
        item = JSON.parse(sessionStorage.getItem("sdlg-cache:" + key) || "null");
      } catch (ignoreParse) {
        item = null;
      }
    }
    if (!item || item.expires <= now) {
      delete memoryCache[key];
      try { sessionStorage.removeItem("sdlg-cache:" + key); } catch (ignoreRemove) {}
      return null;
    }
    memoryCache[key] = item;
    return item.value;
  }

  function setCachedValue(key, value, ttl) {
    if (!key) {
      return;
    }
    var item = { expires: Date.now() + ttl, value: value };
    memoryCache[key] = item;
    try {
      sessionStorage.setItem("sdlg-cache:" + key, JSON.stringify(item));
    } catch (ignoreStorage) {}
  }

  function clearCacheForCurrentTicket(state) {
    var keysToRemove = [];
    var fields = state && state.fields ? state.fields : {};
    var report = state && state.selectedReport ? state.selectedReport : selectedReport;
    var lookup = report && report.ritmLookup ? report.ritmLookup : {};
    var ids = [
      cleanValue(fieldValue(fields, "ritmSysId")),
      cleanValue(fieldValue(fields, "requestedForSysId")),
      cleanValue(lookup.ritmSysId)
    ];
    (lookup.resolvedReferences || []).forEach(function (row) {
      ids.push(cleanValue(row.rawSysId));
    });
    Object.keys(memoryCache).forEach(function (key) {
      if (ids.some(function (id) { return id && key.indexOf(id) !== -1; })) {
        keysToRemove.push(key);
      }
    });
    try {
      for (var i = 0; i < sessionStorage.length; i++) {
        var storageKey = sessionStorage.key(i);
        if (storageKey && storageKey.indexOf("sdlg-cache:") === 0 && ids.some(function (id) { return id && storageKey.indexOf(id) !== -1; })) {
          keysToRemove.push(storageKey.replace(/^sdlg-cache:/, ""));
        }
      }
    } catch (ignoreStorage) {}
    if (!keysToRemove.length) {
      keysToRemove = Object.keys(memoryCache);
      try {
        for (var j = 0; j < sessionStorage.length; j++) {
          var anyKey = sessionStorage.key(j);
          if (anyKey && anyKey.indexOf("sdlg-cache:") === 0) {
            keysToRemove.push(anyKey.replace(/^sdlg-cache:/, ""));
          }
        }
      } catch (ignoreAllStorage) {}
    }
    keysToRemove.forEach(function (key) {
      delete memoryCache[key];
      try { sessionStorage.removeItem("sdlg-cache:" + key); } catch (ignoreRemove) {}
    });
  }

  function resolveRitmReferences(lookup, report) {
    var refStart = performance.now();
    lookup.resolvedReferences = [];
    lookup.referenceAttemptCache = {};
    var requestedForSysId = cleanValue(fieldValue(report && report.fields, "requestedForSysId")) || cleanValue(lookup.requestedForSysId);
    var hasResolvedModelValue = (lookup.variables || []).some(function (variable) {
      return variableFieldKey(variable.label) === "model" && cleanValue(variable.value) && !isSysId(variable.value) && !isGenericDesktopType(variable.value);
    });
    var hasSerialValue = (lookup.variables || []).some(function (variable) {
      return variableFieldKey(variable.label) === "serialNumber" && cleanValue(variable.value) && !isSysId(variable.value);
    });
    var deliveryCandidates = buildDeliveryCandidates(lookup.variables || []);
    var remoteDeliveryDetected = deliveryCandidates.some(function (candidate) {
      return normalizeDeliveryMethod(candidate.value) === "Remote";
    });
    var deliveryNeedsBuilding = deliveryCandidates.some(function (candidate) {
      return candidate.priority <= 2 && normalizeDeliveryMethod(candidate.value) === "Onsite";
    }) && !deliveryCandidates.some(function (candidate) {
      return candidate.priority === 1 && normalizeDeliveryMethod(candidate.value) === "Remote";
    });
    lookup.remoteDeliveryShortCircuit = {
      deliveryTypeDetected: remoteDeliveryDetected ? "Remote" : "",
      remoteDetected: remoteDeliveryDetected,
      locationBuildingLookupsSkipped: remoteDeliveryDetected,
      cubeLookupSkipped: remoteDeliveryDetected,
      finalDeliveryLine: remoteDeliveryDetected ? "Remote: Ship To Home" : ""
    };
    var userTask = isSysId(requestedForSysId)
      ? resolveUserReference(requestedForSysId, lookup, report, { includeOnboardingFallback: deliveryNeedsBuilding })
      : Promise.resolve();
    return userTask.then(function () {
      var tasks = [];
      var onsiteFallbackAccepted = !!(deliveryNeedsBuilding && lookup.onsiteFallback && lookup.onsiteFallback.accepted && lookup.onsiteFallback.displayValue);
      (lookup.variables || []).forEach(function (variable) {
        var key = variableFieldKey(variable.label);
        if (!key) {
          return;
        }
        if (key === "os") {
          var osTask = resolveOsVariableIfNeeded(variable, lookup, report);
          if (osTask) {
            tasks.push(osTask);
          }
          return;
        }
        if (key === "deploymentType" || key === "primarySecondary") {
          variable.resolvedValue = cleanValue(variable.value);
          return;
        }
        if (key === "building") {
          if (!deliveryNeedsBuilding || (onsiteFallbackAccepted && isSysId(variable.value))) {
            return;
          }
          if (isSysId(variable.value)) {
            tasks.push(resolveBuildingVariable(variable, lookup, report));
          } else {
            variable.resolvedValue = cleanValue(variable.value);
          }
          return;
        }
        if (key === "cube") {
          if (!deliveryNeedsBuilding || (onsiteFallbackAccepted && isSysId(variable.value))) {
            if (!remoteDeliveryDetected && !isSysId(variable.value)) {
              variable.resolvedValue = cleanValue(variable.value);
            }
            return;
          }
          if (isSysId(variable.value)) {
            tasks.push(resolveLocationVariable(variable, lookup, report));
          } else {
            variable.resolvedValue = cleanValue(variable.value);
          }
          return;
        }
        if (isSysId(variable.value)) {
          if (key === "model" && !hasResolvedModelValue && normalizeLabel(variable.label) === "select model") {
            tasks.push(resolveModelOrAssetVariable(variable, lookup, report));
          } else if (key === "serialNumber" && !hasSerialValue) {
            tasks.push(resolveAssetVariable(variable, lookup, report));
          }
        } else {
          variable.resolvedValue = cleanValue(variable.value);
        }
      });
      return Promise.all(tasks);
    }).then(function () {
      addPerf("referenceResolutionMs", elapsed(refStart));
      return lookup;
    });
  }

  function resolveUserReference(sysId, lookup, report, options) {
    options = options || {};
    var userStart = performance.now();
    lookup.employeeStartDateLookup = lookup.employeeStartDateLookup || { requestedForSysId: sysId, attempts: [], candidates: [], acceptedRawStartDate: "", errorMessage: "" };
    lookup.employeeStartDateLookup.requestedForSysId = sysId;
    var path = "/api/now/table/sys_user/" + encodeURIComponent(sysId) + "?sysparm_display_value=true&sysparm_fields=name,user_name,email,manager,u_start_date,start_date,employee_start_date,u_employee_start_date,u_hire_date,hire_date,u_worker_start_date,u_guid,employee_number";
    return serviceNowJsonFetch(path, report).then(function (result) {
      lookup.employeeStartDateLookup.attempts.push({ source: "sys_user direct", path: path, httpStatus: result.status, ok: result.ok });
      var row = makeResolutionRow("requested_for", sysId, "sys_user", result.status);
      if (result.ok && result.result) {
        var userName = cleanValue(displayValue(result.result.user_name));
        var email = cleanValue(displayValue(result.result.email));
        row.resolvedDisplayValue = userName || emailPrefix(email);
        row.accepted = !!row.resolvedDisplayValue;
        collectEmployeeStartDateCandidates(result.result, "sys_user direct", lookup.employeeStartDateLookup);
      }
      if (!row.accepted) {
        row.reason = result.error || "user_name/email not found";
      }
      lookup.resolvedReferences.push(row);
      lookup.resolvedUsername = row.accepted ? row.resolvedDisplayValue : "";
      return fetchEmployeeProfileStartDates(sysId, lookup, report).then(function () {
        if (options.includeOnboardingFallback) {
          return fetchUserOnboardingFallback(sysId, lookup, report);
        }
      }).then(function () {
        addPerf("sysUserLookupMs", elapsed(userStart));
      });
    });
  }

  function resolveOsVariableIfNeeded(variable, lookup, report) {
    lookup.osDecision = lookup.osDecision || makeEmptyOsDecision();
    var raw = cleanValue(variable.rawValue || variable.value);
    var display = cleanValue(variable.displayValue || variable.value);
    var normalizedDisplay = normalizeOsValue(display);
    var label = normalizeLabel(variable.label);
    if (label === "select operating system") {
      lookup.osDecision.selectOperatingSystemRaw = raw;
      lookup.osDecision.selectOperatingSystemDisplay = display;
    }
    if (label === "os needed" || label === "operating system needed") {
      lookup.osDecision.osNeededRaw = raw;
      lookup.osDecision.osNeededDisplay = display;
    }
    if (display && !isNumericChoiceValue(display) && validateFieldValue("os", normalizedDisplay).valid) {
      variable.resolvedValue = normalizedDisplay;
      return null;
    }
    if (!isNumericChoiceValue(raw)) {
      variable.resolvedValue = normalizedDisplay;
      return null;
    }
    lookup.osDecision.numericOsChoiceLookupAttempted = true;
    if (isSysId(variable.questionSysId)) {
      return resolveOsChoiceByQuestion(variable, lookup, report, variable.questionSysId, raw, "");
    }
    if (isSysId(variable.optionSysId)) {
      var optionPath = "/api/now/table/sc_item_option/" + encodeURIComponent(variable.optionSysId) + "?sysparm_display_value=all&sysparm_fields=value,item_option_new";
      return serviceNowJsonFetch(optionPath, report, 2000, "os-option:" + variable.optionSysId).then(function (optionResult) {
        lookup.osDecision.numericOsChoiceLookupTableStatus = "sc_item_option / HTTP " + valueOrBlank(optionResult.status);
        if (!optionResult.ok || !optionResult.result) {
          return;
        }
        var questionSysId = apiRaw(optionResult.result, "item_option_new");
        if (!isSysId(questionSysId)) {
          return;
        }
        return resolveOsChoiceByQuestion(variable, lookup, report, questionSysId, raw, lookup.osDecision.numericOsChoiceLookupTableStatus + "; ");
      }).catch(function (err) {
        lookup.osDecision.numericOsChoiceLookupTableStatus = "sc_item_option / error: " + (err && err.message ? err.message : String(err));
      });
    }
    lookup.osDecision.numericOsChoiceLookupTableStatus = "not attempted - numeric OS variable did not include question or option sys_id";
    return null;
  }

  function resolveOsChoiceByQuestion(variable, lookup, report, questionSysId, raw, statusPrefix) {
    var query = "question=" + questionSysId + "^value=" + raw;
    var path = "/api/now/table/question_choice?sysparm_display_value=true&sysparm_query=" + encodeURIComponent(query) + "&sysparm_fields=value,text,label,question";
    return serviceNowJsonFetch(path, report, 2000, "os-choice:" + questionSysId + ":" + raw).then(function (result) {
      lookup.osDecision.numericOsChoiceLookupTableStatus = (statusPrefix || "") + "question_choice / HTTP " + valueOrBlank(result.status);
      if (!result.ok) {
        return;
      }
      var rows = Array.isArray(result.result) ? result.result : [];
      for (var i = 0; i < rows.length; i++) {
        var choiceValue = apiRaw(rows[i], "value") || apiDisplay(rows[i], "value");
        if (cleanValue(choiceValue) !== raw) {
          continue;
        }
        var choiceText = apiDisplay(rows[i], "text") || apiDisplay(rows[i], "label");
        var normalizedChoice = normalizeOsValue(choiceText);
        if (validateFieldValue("os", normalizedChoice).valid) {
          variable.resolvedValue = normalizedChoice;
          variable.displayValue = choiceText;
          return;
        }
      }
    }).catch(function (err) {
      lookup.osDecision.numericOsChoiceLookupTableStatus = (statusPrefix || "") + "question_choice / error: " + (err && err.message ? err.message : String(err));
    });
  }

  function isNumericChoiceValue(value) {
    return /^\d+$/.test(cleanValue(value));
  }

  function fetchUserOnboardingFallback(sysId, lookup, report) {
    lookup.onsiteFallback = lookup.onsiteFallback || { source: "none", rawValue: "", displayValue: "", accepted: false, reason: "" };
    lookup.onsiteFallback.lookupAttempted = true;
    var fields = [
      "name",
      "user_name",
      "u_start_date",
      "u_onboarding_hire_date",
      "u_onboarding_location",
      "u_onboarding_secondary_computer",
      "u_onboarding_seating_type",
      "u_onboarding_equipment_delivery_method",
      "u_onboarding_it_equipment_type",
      "u_onboarding_primary_computer",
      "u_onboarding_secondary_computer"
    ].join(",");
    var path = "/api/now/table/sys_user/" + encodeURIComponent(sysId) + "?sysparm_display_value=true&sysparm_fields=" + encodeURIComponent(fields);
    return serviceNowJsonFetch(path, report, 2000, "user-onboarding:" + sysId).then(function (result) {
      lookup.onsiteFallback.cacheHit = !!result.fromCache;
      lookup.onsiteFallback.httpStatus = result.status || "";
      if (result.ok && result.result) {
        collectOnsiteFallbackCandidates(result.result, "sys_user", lookup);
      } else if (!lookup.onsiteFallback.accepted) {
        lookup.onsiteFallback.reason = result.error || ("sys_user onboarding lookup failed HTTP " + valueOrBlank(result.status));
      }
    }).catch(function (err) {
      lookup.onsiteFallback.reason = err && err.message ? err.message : String(err);
    });
  }

  function fetchEmployeeProfileStartDates(sysId, lookup, report) {
    var searchPaths = [
      { source: "sys_user query", path: "/api/now/table/sys_user?sysparm_query=sys_id=" + encodeURIComponent(sysId) + "&sysparm_display_value=true" },
      { source: "hr_profile", path: "/api/now/table/hr_profile?sysparm_query=user=" + encodeURIComponent(sysId) + "&sysparm_display_value=true" },
      { source: "sn_hr_core_profile", path: "/api/now/table/sn_hr_core_profile?sysparm_query=user=" + encodeURIComponent(sysId) + "&sysparm_display_value=true" },
      { source: "u_employee_profile", path: "/api/now/table/u_employee_profile?sysparm_query=user=" + encodeURIComponent(sysId) + "&sysparm_display_value=true" }
    ];
    var chain = Promise.resolve();
    searchPaths.forEach(function (entry) {
      chain = chain.then(function () {
        if (lookup.employeeStartDateLookup.acceptedRawStartDate) {
          return;
        }
        return serviceNowJsonFetch(entry.path, report).then(function (result) {
          lookup.employeeStartDateLookup.attempts.push({ source: entry.source, path: entry.path, httpStatus: result.status, ok: result.ok });
          if (result.ok && result.result) {
            var records = Array.isArray(result.result) ? result.result : [result.result];
            records.forEach(function (record) {
              collectEmployeeStartDateCandidates(record, entry.source, lookup.employeeStartDateLookup);
            });
          }
        });
      });
    });
    return chain;
  }

  function collectEmployeeStartDateCandidates(record, source, debug) {
    Object.keys(record || {}).forEach(function (key) {
      var normalizedKey = key.toLowerCase();
      if (!/(start|hire|worker|employee|onboard)/i.test(normalizedKey)) {
        return;
      }
      var value = cleanValue(displayValue(record[key]));
      if (!value) {
        return;
      }
      var dateText = extractDateText(value);
      var allowed = /(start_date|u_start_date|hire_date|u_hire_date|employee_start_date|u_employee_start_date|worker_start_date|u_worker_start_date|onboarding_start_date)/i.test(key);
      var candidate = {
        source: source,
        field: key,
        rawValue: value,
        dateText: dateText,
        accepted: false,
        reason: ""
      };
      if (!dateText) {
        candidate.reason = "no date-looking value";
      } else if (!allowed) {
        candidate.reason = "field name is not clearly employee/start/hire date";
      } else if (hasTimeComponent(value)) {
        candidate.reason = "value includes a time component";
      } else {
        candidate.accepted = true;
        candidate.reason = "accepted employee start date";
        if (!debug.acceptedRawStartDate) {
          debug.acceptedRawStartDate = dateText;
          debug.acceptedSource = source + "." + key;
        }
      }
      debug.candidates.push(candidate);
    });
  }

  function collectOnsiteFallbackCandidates(record, source, lookup) {
    lookup.onsiteFallback = lookup.onsiteFallback || { source: "none", rawValue: "", displayValue: "", accepted: false, reason: "", lookupAttempted: false, cacheHit: false, httpStatus: "", uOnboardingLocationRaw: "", parsedDisplay: "" };
    if (lookup.onsiteFallback.accepted) {
      return;
    }
    var preferredKeys = [
      "u_onboarding_location",
      "onboarding_location",
      "u_location",
      "location",
      "u_site",
      "site",
      "city",
      "u_city"
    ];
    for (var i = 0; i < preferredKeys.length; i++) {
      var key = preferredKeys[i];
      if (!Object.prototype.hasOwnProperty.call(record || {}, key)) {
        continue;
      }
      var raw = cleanValue(displayValue(record[key]));
      if (!raw) {
        continue;
      }
      var display = cleanupOnsiteFallbackDisplay(raw);
      if (key === "u_onboarding_location") {
        lookup.onsiteFallback.uOnboardingLocationRaw = raw;
      }
      lookup.onsiteFallback.source = source + "." + key;
      lookup.onsiteFallback.rawValue = raw;
      lookup.onsiteFallback.displayValue = display;
      lookup.onsiteFallback.parsedDisplay = display;
      if (!display) {
        lookup.onsiteFallback.accepted = false;
        lookup.onsiteFallback.reason = isSysId(raw)
          ? "raw value was a sys_id"
          : "value was not a safe onsite building/site fallback";
        continue;
      }
      lookup.onsiteFallback.accepted = true;
      lookup.onsiteFallback.reason = "safe sys_user onboarding/location fallback";
      return;
    }
    if (!lookup.onsiteFallback.rawValue) {
      lookup.onsiteFallback.source = "none";
      lookup.onsiteFallback.reason = "no sys_user onboarding/location fallback found";
    }
  }

  function cleanupOnsiteFallbackDisplay(value) {
    var cleaned = cleanValue(value);
    if (!cleaned || isSysId(cleaned) || /installed\s+at\s+employee\s+desk/i.test(cleaned)) {
      return "";
    }
    return cleanupBuildingDisplay(cleaned);
  }

  function resolveAssetVariable(variable, lookup, report) {
    var sysId = cleanValue(variable.value);
    return resolveAgainstTables(variable.label, sysId, [
      { table: "alm_hardware", fields: "display_name,asset_tag,serial_number,model,model_category,assigned_to" },
      { table: "cmdb_ci_computer", fields: "name,serial_number,model_id,asset_tag,assigned_to" }
    ], lookup, report, function (record, table) {
      return {
        display: cleanValue(displayValue(record.display_name) || displayValue(record.name) || displayValue(record.asset_tag)),
        serial: cleanValue(displayValue(record.serial_number)),
        model: cleanValue(displayValue(record.model) || displayValue(record.model_id))
      };
    });
  }

  function resolveModelOrAssetVariable(variable, lookup, report) {
    var sysId = cleanValue(variable.value);
    return resolveAgainstTables(variable.label, sysId, [
      { table: "cmdb_model", fields: "name,display_name,model_number,manufacturer" },
      { table: "cmdb_hardware_product_model", fields: "name,display_name,model_number,manufacturer" },
      { table: "alm_hardware", fields: "display_name,asset_tag,serial_number,model,model_category,assigned_to" },
      { table: "cmdb_ci_computer", fields: "name,serial_number,model_id,asset_tag,assigned_to" }
    ], lookup, report, function (record, table) {
      return {
        display: cleanValue(displayValue(record.display_name) || displayValue(record.name) || displayValue(record.model_number) || displayValue(record.model) || displayValue(record.model_id) || displayValue(record.asset_tag)),
        serial: cleanValue(displayValue(record.serial_number)),
        model: cleanValue(displayValue(record.model) || displayValue(record.model_id))
      };
    }).then(function () {
      var accepted = latestAcceptedResolution(lookup, variable.label, sysId);
      if (accepted) {
        variable.resolvedValue = accepted.resolvedModel || accepted.resolvedDisplayValue;
      }
    });
  }

  function resolveLocationVariable(variable, lookup, report) {
    var sysId = cleanValue(variable.value);
    return resolveAgainstTables(variable.label, sysId, [
      { table: "cmn_location", fields: "name,full_name,u_name,u_cube,cube,street,city" },
      { table: "cmn_building", fields: "name,full_name,u_name,u_cube,cube,street,city" }
    ], lookup, report, function (record) {
      return {
        display: cleanValue(displayValue(record.u_cube) || displayValue(record.cube) || displayValue(record.full_name) || displayValue(record.name) || displayValue(record.u_name) || displayValue(record.street) || displayValue(record.city)),
        serial: "",
        model: ""
      };
    }).then(function () {
      var accepted = latestAcceptedResolution(lookup, variable.label, sysId);
      if (accepted) {
        variable.resolvedValue = accepted.resolvedDisplayValue;
      }
    });
  }

  function resolveBuildingVariable(variable, lookup, report) {
    var sysId = cleanValue(variable.value);
    return resolveAgainstTables(variable.label, sysId, [
      { table: "cmn_location", fields: "name,full_name,u_name,street,city" },
      { table: "cmn_building", fields: "name,full_name,u_name,street,city" }
    ], lookup, report, function (record) {
      return {
        display: cleanValue(displayValue(record.full_name) || displayValue(record.name) || displayValue(record.u_name) || displayValue(record.street) || displayValue(record.city)),
        serial: "",
        model: ""
      };
    }).then(function () {
      var accepted = latestAcceptedResolution(lookup, variable.label, sysId);
      if (accepted) {
        variable.resolvedValue = accepted.resolvedDisplayValue;
      }
    });
  }

  function resolveAgainstTables(label, sysId, tables, lookup, report, picker) {
    var chain = Promise.resolve(false);
    lookup.referenceAttemptCache = lookup.referenceAttemptCache || {};
    tables.forEach(function (tableInfo) {
      chain = chain.then(function (done) {
        if (done) {
          return true;
        }
        var attemptKey = tableInfo.table + ":" + cleanValue(sysId).toLowerCase();
        if (lookup.referenceAttemptCache[attemptKey]) {
          var cachedRow = Object.assign({}, lookup.referenceAttemptCache[attemptKey], {
            label: label,
            reason: lookup.referenceAttemptCache[attemptKey].accepted
              ? "reused same-run table/sys_id result"
              : "skipped duplicate failed lookup for table/sys_id"
          });
          lookup.resolvedReferences.push(cachedRow);
          return cachedRow.accepted;
        }
        var path = "/api/now/table/" + tableInfo.table + "/" + encodeURIComponent(sysId) + "?sysparm_display_value=true&sysparm_fields=" + encodeURIComponent(tableInfo.fields);
        return serviceNowJsonFetch(path, report).then(function (result) {
          var row = makeResolutionRow(label, sysId, tableInfo.table, result.status);
          if (result.ok && result.result) {
            var picked = picker(result.result, tableInfo.table);
            row.resolvedDisplayValue = picked.display || "";
            row.resolvedSerialNumber = picked.serial || "";
            row.resolvedModel = picked.model || "";
            row.accepted = !!(row.resolvedDisplayValue || row.resolvedSerialNumber || row.resolvedModel);
          }
          if (!row.accepted) {
            row.reason = result.error || "no useful display value found";
          }
          lookup.referenceAttemptCache[attemptKey] = Object.assign({}, row, { label: "" });
          lookup.resolvedReferences.push(row);
          return row.accepted;
        });
      });
    });
    return chain;
  }

  function makeResolutionRow(label, sysId, table, status) {
    return {
      label: label,
      rawSysId: sysId,
      table: table,
      httpStatus: status,
      resolvedDisplayValue: "",
      resolvedSerialNumber: "",
      resolvedModel: "",
      accepted: false,
      reason: ""
    };
  }

  function latestAcceptedResolution(lookup, label, sysId) {
    var rows = lookup.resolvedReferences || [];
    for (var i = rows.length - 1; i >= 0; i--) {
      if (rows[i].accepted && cleanValue(rows[i].label) === cleanValue(label) && cleanValue(rows[i].rawSysId) === cleanValue(sysId)) {
        return rows[i];
      }
    }
    return null;
  }

  function firstResolvedSerial(lookup, labels) {
    var normalized = labels.map(normalizeLabel);
    var rows = lookup.resolvedReferences || [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].resolvedSerialNumber && normalized.indexOf(normalizeLabel(rows[i].label)) !== -1) {
        return rows[i].resolvedSerialNumber;
      }
    }
    return "";
  }

  function firstResolvedModel(lookup, labels) {
    var normalized = labels.map(normalizeLabel);
    var rows = lookup.resolvedReferences || [];
    for (var i = 0; i < rows.length; i++) {
      if ((rows[i].resolvedModel || rows[i].resolvedDisplayValue) && normalized.indexOf(normalizeLabel(rows[i].label)) !== -1) {
        return rows[i].resolvedModel || rows[i].resolvedDisplayValue;
      }
    }
    return "";
  }

  function variableFieldKey(label) {
    var normalized = normalizeLabel(label);
    if (["select operating system", "os", "operating system", "os needed", "operating system needed"].indexOf(normalized) !== -1) {
      return "os";
    }
    if (["deployment type", "select deployed type", "select deploy type", "deployed type", "request type"].indexOf(normalized) !== -1) {
      return "deploymentType";
    }
    if (["primary / secondary", "primary or secondary"].indexOf(normalized) !== -1) {
      return "primarySecondary";
    }
    if (["select the secondary desktop location", "secondary desktop location", "delivery location", "select delivery method", "delivery method", "equipment delivery method", "ship to home", "shipping address", "remote", "onsite delivery"].indexOf(normalized) !== -1) {
      return "onSite";
    }
    if (["building", "selected building", "pickup building", "onsite building", "selected pickup site", "pickup site", "location", "secondary location"].indexOf(normalized) !== -1) {
      return "building";
    }
    if (["physical cube location", "cube", "cubicle", "allocated desk", "dedicated desk", "desk location"].indexOf(normalized) !== -1) {
      return "cube";
    }
    if (["select model", "model", "computer model", "hardware model", "product model details", "product model details:", "select desktop type"].indexOf(normalized) !== -1) {
      return "model";
    }
    if (["hardware asset assignment", "select the asset to be updated"].indexOf(normalized) !== -1) {
      return "serialNumber";
    }
    if (["serial number", "s/n"].indexOf(normalized) !== -1) {
      return "serialNumber";
    }
    return "";
  }

  function normalizeOsValue(value) {
    var cleaned = cleanValue(value);
    var normalized = cleaned.toLowerCase().replace(/[\s-]+/g, "_");
    if (normalized === "linux") {
      return "Linux";
    }
    if (normalized === "windows") {
      return "Windows";
    }
    if (normalized === "windows_10") {
      return "Windows 10";
    }
    if (normalized === "windows_11") {
      return "Windows 11";
    }
    if (normalized === "macos" || normalized === "mac_os") {
      return "macOS";
    }
    if (normalized === "ubuntu") {
      return "Ubuntu";
    }
    if (normalized === "rhel" || normalized === "red_hat") {
      return "RHEL";
    }
    return cleaned;
  }

  function normalizeDeliveryMethod(value) {
    var cleaned = cleanValue(value);
    var normalized = cleaned.toLowerCase().replace(/[\s-]+/g, "_");
    if (["onsite_pickup", "onsite_delivery", "onsite", "dedicated_desk"].indexOf(normalized) !== -1) {
      return "Onsite";
    }
    if (["ship_to_home", "ship_home", "ship_to_user", "home_delivery", "remote", "shipping_address"].indexOf(normalized) !== -1 || /^ship\s*to\s*home$/i.test(cleaned) || /^shipping\s*address$/i.test(cleaned)) {
      return "Remote";
    }
    return cleaned;
  }

  function emailPrefix(email) {
    var match = cleanValue(email).match(/^([^@]+)@/);
    return match ? match[1] : "";
  }

  function displayValue(value) {
    if (value && typeof value === "object") {
      return value.display_value || value.value || "";
    }
    return value;
  }

  function looksLikeJson(contentType, bodyText) {
    return /json/i.test(contentType || "") || /^[\s\r\n]*[\[{]/.test(bodyText || "");
  }

  function looksLikeLoginHtml(contentType, responseUrl, bodyText) {
    var text = String(bodyText || "").slice(0, 4000);
    return /html/i.test(contentType || "") ||
      /login|logout|session|navpage|welcome\.do|sysparm_login/i.test(responseUrl || "") ||
      /<html[\s>]/i.test(text) && /login|user_name|user_password|sysparm_login|session/i.test(text);
  }

  function extractVariablesFromRitmResult(result) {
    var rows = [];
    var variables = result && result.variables;
    if (!variables || typeof variables !== "object") {
      return rows;
    }
    Object.keys(variables).forEach(function (key) {
      var raw = variables[key];
      var label = key;
      var value = "";
      var rawValue = "";
      var displayVal = "";
      if (raw && typeof raw === "object") {
        label = raw.label || raw.question_text || raw.name || key;
        displayVal = cleanValue(raw.display_value);
        rawValue = cleanValue(raw.value);
        value = displayVal || rawValue || "";
      } else {
        value = raw;
        rawValue = raw;
      }
      addVariableRow(rows, label, value, {
        rawValue: rawValue,
        displayValue: displayVal
      });
    });
    return rows;
  }

  function parseVariableMtomRows(records) {
    var rows = [];
    (records || []).forEach(function (record) {
      var label = apiDisplay(record, "sc_item_option.item_option_new.question_text") ||
        apiDisplay(record, "sc_item_option.item_option_new.label") ||
        apiDisplay(record, "sc_item_option.item_option_new.name") ||
        apiDisplay(record, "item_option_new") ||
        apiDisplay(record, "sc_item_option.item_option_new");
      var valueDisplay = apiDisplay(record, "sc_item_option.value");
      var valueRaw = apiRaw(record, "sc_item_option.value") || apiRaw(record, "sc_item_option");
      var questionSysId = apiRaw(record, "sc_item_option.item_option_new") || apiRaw(record, "item_option_new");
      var optionSysId = apiRaw(record, "sc_item_option");
      addVariableRow(rows, label, valueDisplay || valueRaw, {
        rawValue: valueRaw,
        displayValue: valueDisplay,
        questionSysId: isSysId(questionSysId) ? questionSysId : "",
        optionSysId: isSysId(optionSysId) ? optionSysId : ""
      });
    });
    return rows;
  }

  function bestStartDateFromReports() {
    var reports = Object.keys(frameReports).map(function (key) { return frameReports[key]; });
    var selectedId = selectedReport && selectedReport.frameId;
    reports.sort(function (a, b) {
      if (a.frameId === selectedId) { return -1; }
      if (b.frameId === selectedId) { return 1; }
      return b.score - a.score;
    });
    for (var i = 0; i < reports.length; i++) {
      if (reports[i].startDateSearch && reports[i].startDateSearch.acceptedRawStartDate) {
        var copy = Object.assign({}, reports[i].startDateSearch);
        copy.frameUrl = reports[i].frameUrl;
        copy.isTop = reports[i].isTop;
        return copy;
      }
    }
    return null;
  }

  function findStartDateInDocument(doc) {
    var result = {
      frameUrl: location.href,
      isTop: isTopFrame(),
      labelFound: false,
      nearbyCandidates: [],
      acceptedRawStartDate: ""
    };
    var labels = ["Start Date", "Start date", "start date", "Hire Start Date", "New Hire Start Date", "Employee Start Date", "Worker Start Date"];
    findStartDateTextNodeElements(doc, labels).forEach(function (element) {
      var candidates = startDateCandidatesNear(element);
      result.labelFound = true;
      candidates.forEach(function (candidate) {
        if (result.nearbyCandidates.indexOf(candidate) === -1) {
          result.nearbyCandidates.push(candidate);
        }
      });
      if (!result.acceptedRawStartDate) {
        for (var c = 0; c < candidates.length; c++) {
          var textDate = extractDateText(candidates[c]);
          if (textDate) {
            result.acceptedRawStartDate = textDate;
            break;
          }
        }
      }
    });
    if (result.acceptedRawStartDate) {
      return result;
    }
    var elements = Array.prototype.slice.call(doc && doc.body ? doc.body.querySelectorAll("label, span, div, td, th, dt, strong") : []);
    for (var i = 0; i < elements.length; i++) {
      var element = elements[i];
      if (!isVisible(element)) {
        continue;
      }
      var text = labelElementText(element);
      if (!labels.some(function (label) { return normalizeLabel(text) === normalizeLabel(label); })) {
        continue;
      }
      result.labelFound = true;
      var candidates = startDateCandidatesNear(element);
      candidates.forEach(function (candidate) {
        if (result.nearbyCandidates.indexOf(candidate) === -1) {
          result.nearbyCandidates.push(candidate);
        }
      });
      for (var j = 0; j < candidates.length; j++) {
        var dateText = extractDateText(candidates[j]);
        if (dateText) {
          result.acceptedRawStartDate = dateText;
          return result;
        }
      }
    }
    return result;
  }

  function findStartDateTextNodeElements(doc, labels) {
    var elements = [];
    if (!doc || !doc.body || !doc.createTreeWalker) {
      return elements;
    }
    var walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var text = cleanValue(node.nodeValue);
        var match = labels.some(function (label) { return normalizeLabel(text) === normalizeLabel(label); });
        return match ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var node;
    while ((node = walker.nextNode())) {
      if (node.parentElement && isVisible(node.parentElement)) {
        elements.push(node.parentElement);
      }
    }
    return elements;
  }

  function startDateCandidatesNear(labelElement) {
    var candidates = [];
    function addText(value) {
      value = cleanValue(value);
      if (value && normalizeLabel(value) !== normalizeLabel(labelElementText(labelElement)) && candidates.indexOf(value) === -1) {
        candidates.push(value);
      }
    }
    var row = labelElement.closest ? labelElement.closest("tr, .form-group, .row, .sn-row, .form-field, .field, dl, .container, .section, .variable, .question") : null;
    if (row) {
      Array.prototype.slice.call(row.querySelectorAll("input:not([type='hidden']), textarea, select, [role='textbox'], [data-value], .form-control, .readonly, .disabled, span, div, td, dd")).forEach(function (candidate) {
        if (candidate !== labelElement && !labelElement.contains(candidate) && isVisible(candidate)) {
          addText(elementValue(candidate));
        }
      });
    }
    var next = labelElement.nextElementSibling;
    var steps = 0;
    while (next && steps < 8) {
      if (isVisible(next)) {
        addText(elementValue(next));
      }
      if (extractDateText(elementValue(next))) {
        break;
      }
      next = next.nextElementSibling;
      steps++;
    }
    var parentNext = labelElement.parentElement && labelElement.parentElement.nextElementSibling;
    steps = 0;
    while (parentNext && steps < 6) {
      if (isVisible(parentNext)) {
        addText(elementValue(parentNext));
      }
      if (extractDateText(elementValue(parentNext))) {
        break;
      }
      parentNext = parentNext.nextElementSibling;
      steps++;
    }
    return candidates;
  }

  function extractDateText(value) {
    var text = cleanValue(value);
    var match = text.match(/\b\d{1,2}\/\d{1,2}\/(?:\d{2}|\d{4})\b/) || text.match(/\b\d{4}-\d{1,2}-\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?\b/);
    return match ? match[0] : "";
  }

  function hasTimeComponent(value) {
    return /\b\d{1,2}:\d{2}(?::\d{2})?\b/.test(cleanValue(value));
  }

  function addVariableRow(rows, label, value, meta) {
    label = cleanValue(label);
    value = cleanValue(value);
    if (!label || !value || isIgnoredUiText(value)) {
      return;
    }
    meta = meta || {};
    rows.push({
      label: label,
      value: value,
      rawValue: cleanValue(meta.rawValue),
      displayValue: cleanValue(meta.displayValue),
      questionSysId: cleanValue(meta.questionSysId),
      optionSysId: cleanValue(meta.optionSysId)
    });
  }

  function mergeVariableRows(a, b) {
    var rows = [];
    (a || []).concat(b || []).forEach(function (row) {
      var key = normalizeLabel(row.label) + "::" + cleanValue(row.value).toLowerCase();
      var exists = rows.some(function (existing) {
        return normalizeLabel(existing.label) + "::" + cleanValue(existing.value).toLowerCase() === key;
      });
      if (!exists) {
        rows.push(row);
      }
    });
    return rows;
  }

  function applyRitmLookupToFields(fields, lookup) {
    if (!lookup || !lookup.succeeded) {
      return;
    }
    if (lookup.ritmNumber) {
      fields.ritmNumber = sourceValue(lookup.ritmNumber, "RITM lookup", "sc_req_item.number");
    }
    if (lookup.catalogItem && !isRitmNumber(lookup.catalogItem)) {
      fields.item = sourceValue(lookup.catalogItem, "RITM lookup", "sc_req_item.cat_item");
    } else {
      var desktopText = firstDesktopText([lookup.shortDescription, lookup.description]);
      if (desktopText) {
        fields.item = sourceValue(desktopText, "RITM lookup", "RITM description/short_description contains Desktop");
      }
    }
    applyRequestedForFallback(fields, lookup);
    var vars = lookup.variables || [];
    applyOsDecision(fields, lookup);
    applyDeploymentDecision(fields, lookup);
    applyVariableField(fields, vars, "primarySecondary", ["primary / secondary", "primary or secondary"], true);
    applyVariableField(fields, vars, "onSite", ["on-site", "on site"]);
    applyDeliveryMethod(fields, lookup);
    applyVariableField(fields, vars, "cube", ["physical cube location", "allocated desk", "cube", "cubicle", "dedicated desk", "desk location"]);
    syncDeliveryCubeDebug(fields, lookup);
    applyBestModel(fields, lookup);
    applyVariableField(fields, vars, "serialNumber", ["serial number", "s/n"]);
    var assetSerial = firstResolvedSerial(lookup, ["hardware asset assignment", "select the asset to be updated"]);
    if (assetSerial && validateFieldValue("serialNumber", assetSerial).valid) {
      fields.serialNumber = sourceValue(assetSerial, "resolved reference", "asset serial_number");
    }
    if (!fields.username.value && lookup.resolvedUsername && validateFieldValue("username", lookup.resolvedUsername).valid) {
      fields.username = sourceValue(lookup.resolvedUsername, "resolved reference", "sys_user.user_name");
    }
    applyDateDecision(fields, lookup);
  }

  function applyRequestedForFallback(fields, lookup) {
    if (!fields.userFullName.value && lookup.requestedForDisplay) {
      fields.userFullName = sourceValue(lookup.requestedForDisplay, "RITM lookup", lookup.requestedForSource || "requested_for display");
    }
    if (!fields.requestedForSysId.value && isSysId(lookup.requestedForSysId)) {
      fields.requestedForSysId = sourceValue(lookup.requestedForSysId, "RITM lookup", "requested_for sys_id");
    }
    if ((!fields.userFullName.value || !fields.requestedForSysId.value) && lookup.variables && lookup.variables.length) {
      var requestedForVariable = firstRequestedForVariable(lookup.variables);
      if (requestedForVariable && !fields.userFullName.value && !isSysId(requestedForVariable.value)) {
        fields.userFullName = sourceValue(cleanValue(requestedForVariable.resolvedValue || requestedForVariable.value), "RITM variable", requestedForVariable.label);
      }
      if (requestedForVariable && !fields.requestedForSysId.value && isSysId(requestedForVariable.value)) {
        fields.requestedForSysId = sourceValue(cleanValue(requestedForVariable.value), "RITM variable", requestedForVariable.label);
      }
    }
    if (scTaskFallbackDebug && scTaskFallbackDebug.accepted && (!scTaskFallbackDebug.requestedForSource || scTaskFallbackDebug.requestedForSource === "pending RITM lookup")) {
      scTaskFallbackDebug.requestedForSource = fields.userFullName.value || fields.requestedForSysId.value ? fields.userFullName.source || fields.requestedForSysId.source : "pending RITM lookup";
      scTaskFallbackDebug.requestedForDisplay = scTaskFallbackDebug.requestedForDisplay || fields.userFullName.value;
      scTaskFallbackDebug.requestedForSysId = scTaskFallbackDebug.requestedForSysId || fields.requestedForSysId.value;
    }
  }

  function firstRequestedForVariable(variables) {
    for (var i = 0; i < (variables || []).length; i++) {
      var label = normalizeLabel(variables[i].label);
      if (label === "requested for" || label.indexOf("requested for") !== -1 || label.indexOf("request for") !== -1) {
        return variables[i];
      }
    }
    return null;
  }

  function applyBestModel(fields, lookup) {
    var candidates = buildModelCandidates(lookup);
    candidates.sort(function (a, b) { return a.priority - b.priority; });
    var accepted = null;
    candidates.forEach(function (candidate) {
      candidate.value = cleanValue(candidate.value);
      candidate.status = "rejected";
      candidate.reason = "";
      if (!candidate.value) {
        candidate.reason = "empty";
      } else if (isSysId(candidate.value)) {
        candidate.reason = "raw sys_id";
      } else if (isGenericDesktopType(candidate.value) && hasBetterModelCandidate(candidates, candidate.priority)) {
        candidate.reason = "generic desktop type and better model exists";
      } else if (!validateFieldValue("model", candidate.value).valid) {
        candidate.reason = validateFieldValue("model", candidate.value).reason;
      } else if (!accepted) {
        accepted = candidate;
        candidate.status = "accepted";
        candidate.reason = "highest priority usable model";
      } else {
        candidate.reason = "lower priority than accepted model";
      }
    });
    lookup.modelDecision = {
      candidates: candidates,
      finalModel: accepted ? accepted.value : "",
      reason: accepted ? accepted.sourceLabel + " selected" : "no usable model found"
    };
    if (accepted) {
      fields.model = sourceValue(accepted.value, accepted.source, accepted.sourceLabel);
    } else if (fields.model && isGenericDesktopType(fields.model.value)) {
      fields.model = sourceValue("", "model selection", "generic desktop type rejected");
    }
  }

  function applyDeliveryMethod(fields, lookup) {
    var variables = lookup.variables || [];
    var candidates = buildDeliveryCandidates(variables);
    var accepted = null;
    candidates.forEach(function (candidate) {
      candidate.normalizedValue = normalizeDeliveryMethod(candidate.value);
      candidate.status = "rejected";
      candidate.reason = "value did not map to a delivery type";
      if (accepted) {
        candidate.reason = accepted.normalizedValue === "Remote" && candidate.normalizedValue === "Onsite"
          ? "remote/ship-to-home has higher priority"
          : "higher-priority delivery candidate already accepted";
        return;
      }
      if (candidate.normalizedValue === "Remote" || candidate.normalizedValue === "Onsite") {
        candidate.status = "accepted";
        candidate.reason = "matched delivery rule";
        accepted = candidate;
      }
    });
    var raw = accepted ? accepted.value : "";
    var normalized = accepted ? accepted.normalizedValue : "";
    var methodSource = accepted ? accepted.label : "";
    if (!normalized && /onsite/i.test((lookup.shortDescription || "") + " " + (lookup.description || ""))) {
      normalized = "Onsite";
      methodSource = "short_description/description contains Onsite";
      candidates.push({ label: methodSource, value: "Onsite", normalizedValue: "Onsite", priority: 4, status: "accepted", reason: "fallback text match" });
    } else if (!normalized && /ship/i.test((lookup.shortDescription || "") + " " + (lookup.description || ""))) {
      normalized = "Remote";
      methodSource = "short_description/description contains Ship";
      candidates.push({ label: methodSource, value: "Ship", normalizedValue: "Remote", priority: 5, status: "accepted", reason: "fallback text match" });
    }

    var buildingLabels = ["building", "selected building", "pickup building", "onsite building", "selected pickup site", "pickup site", "location", "secondary location", "allocated desk", "physical cube location"];
    var cubeLabels = ["physical cube location", "allocated desk", "cube", "dedicated desk", "desk location"];
    var building = firstVariableByPriorityLabels(variables, buildingLabels);
    var rawBuilding = building ? cleanValue(building.value) : "";
    var resolvedBuilding = building ? cleanValue(building.resolvedValue || building.value) : "";
    if (isSysId(resolvedBuilding)) {
      resolvedBuilding = "";
    }
    var buildingDisplay = cleanupBuildingDisplay(resolvedBuilding);
    var buildingResolution = building && rawBuilding ? latestAcceptedResolution(lookup, building.label, rawBuilding) : null;
    var cubeVariable = firstVariableByPriorityLabels(variables, cubeLabels);
    var rawCube = cubeVariable ? cleanValue(cubeVariable.value) : "";
    var resolvedCube = cubeVariable ? cleanValue(cubeVariable.resolvedValue || cubeVariable.value) : "";
    if (isSysId(resolvedCube)) {
      resolvedCube = "";
    }
    var cubeDisplay = cleanupCubeDisplay(resolvedCube);
    var cubeResolution = cubeVariable && rawCube ? latestAcceptedResolution(lookup, cubeVariable.label, rawCube) : null;
    var onsiteFallback = lookup.onsiteFallback || { source: "none", rawValue: "", displayValue: "", accepted: false, reason: "no sys_user onboarding/location fallback found", lookupAttempted: false, cacheHit: false, httpStatus: "", uOnboardingLocationRaw: "", parsedDisplay: "" };
    if (normalized === "Onsite" && !buildingDisplay && onsiteFallback.accepted && onsiteFallback.displayValue) {
      buildingDisplay = onsiteFallback.displayValue;
      resolvedBuilding = onsiteFallback.rawValue;
    }
    var finalLine = "";
    if (normalized === "Remote") {
      finalLine = "Remote: Ship To Home";
    } else if (normalized === "Onsite") {
      finalLine = "Onsite:" + (buildingDisplay ? " " + buildingDisplay : "");
    }
    lookup.deliveryMethodDecision = {
      candidates: candidates,
      rawLabel: accepted ? accepted.label : "",
      rawValue: raw,
      normalizedValue: normalized,
      methodSource: methodSource,
      rawBuildingLabel: building ? building.label : "",
      rawBuildingValue: rawBuilding,
      buildingResolutionTable: buildingResolution ? buildingResolution.table : "",
      buildingResolutionStatus: buildingResolution ? buildingResolution.httpStatus : "",
      resolvedBuildingDisplay: resolvedBuilding,
      finalBuildingDisplay: buildingDisplay,
      rawCubeLabel: cubeVariable ? cubeVariable.label : "",
      rawCubeValue: rawCube,
      cubeResolutionTable: cubeResolution ? cubeResolution.table : "",
      cubeResolutionStatus: cubeResolution ? cubeResolution.httpStatus : "",
      resolvedCubeDisplay: resolvedCube,
      finalCubeDisplay: cubeDisplay,
      finalLabelValue: finalLine,
      finalCubeLine: "Cube: " + cubeDisplay,
      onsiteLocationResolution: buildOnsiteLocationResolutionDebug(normalized, variables, lookup, finalLine, cubeDisplay, onsiteFallback),
      remoteShortCircuit: {
        deliveryTypeDetected: normalized,
        remoteDetected: normalized === "Remote",
        locationBuildingLookupsSkipped: normalized === "Remote",
        cubeLookupSkipped: normalized === "Remote",
        finalDeliveryLine: finalLine
      }
    };
    if (finalLine && validateFieldValue("onSite", finalLine).valid) {
      fields.onSite = sourceValue(finalLine, "delivery/location decision", methodSource);
    } else {
      fields.onSite = sourceValue("", "delivery/location decision", "delivery method missing or unresolved");
    }
    if (normalized === "Onsite" && cubeDisplay && validateFieldValue("cube", cubeDisplay).valid) {
      fields.cube = sourceValue(cubeDisplay, "onsite location resolution", cubeVariable ? cubeVariable.label : "");
    }
  }

  function syncDeliveryCubeDebug(fields, lookup) {
    var cubeValue = cleanValue(fieldValue(fields, "cube"));
    var decision = lookup && lookup.deliveryMethodDecision;
    if (!cubeValue || !decision) {
      return;
    }
    decision.finalCubeDisplay = cubeValue;
    decision.finalCubeLine = "Cube: " + cubeValue;
    if (decision.onsiteLocationResolution) {
      decision.onsiteLocationResolution.resolvedCube = cubeValue;
      decision.onsiteLocationResolution.finalCubeLine = "Cube: " + cubeValue;
    }
  }

  function buildDeliveryCandidates(variables) {
    var rankedLabels = [
      { labels: ["select the secondary desktop location", "secondary desktop location", "delivery location", "ship to home", "shipping address", "remote"], priority: 1 },
      { labels: ["select delivery method", "equipment delivery method", "delivery method", "home delivery"], priority: 2 }
    ];
    var candidates = [];
    rankedLabels.forEach(function (group) {
      group.labels.forEach(function (label) {
        var variable = firstVariableByLabels(variables, [label]);
        if (variable) {
          var value = cleanValue(variable.resolvedValue || variable.value);
          var normalizedLabel = normalizeLabel(variable.label);
          if ((normalizedLabel === "shipping address" || normalizedLabel === "ship to home") && value) {
            value = "ship_to_home";
          }
          candidates.push({
            label: variable.label,
            value: value,
            normalizedValue: "",
            priority: group.priority,
            status: "",
            reason: ""
          });
        }
      });
    });
    candidates.sort(function (a, b) { return a.priority - b.priority; });
    return candidates;
  }

  function cleanupBuildingDisplay(value) {
    var cleaned = cleanValue(value);
    if (!cleaned || isSysId(cleaned)) {
      return "";
    }
    var parts = cleaned.split(/\s+-\s+/);
    var dashCleaned = cleanValue(parts[parts.length - 1]);
    if (dashCleaned !== cleaned) {
      return dashCleaned;
    }
    var commaParts = cleaned.split(/\s*,\s*/);
    return cleanValue(commaParts[commaParts.length - 1]);
  }

  function cleanupCubeDisplay(value) {
    var cleaned = cleanValue(value);
    if (!cleaned || isSysId(cleaned)) {
      return "";
    }
    return cleaned;
  }

  function buildOnsiteLocationResolutionDebug(deliveryType, variables, lookup, finalLine, cubeDisplay, onsiteFallback) {
    var buildingDebugLabels = ["building", "selected building", "pickup building", "onsite building", "selected pickup site", "pickup site", "location", "secondary location"];
    var cubeDebugLabels = ["allocated desk", "physical cube location", "cube", "dedicated desk", "desk location"];
    var candidates = [];
    buildingDebugLabels.forEach(function (label) {
      var variable = firstVariableByLabels(variables, [label]);
      var raw = variable ? cleanValue(variable.value) : "";
      var attempts = raw ? resolutionRowsForSysId(lookup, raw) : [];
      candidates.push({
        kind: "building",
        label: variable ? variable.label : label,
        rawSysId: isSysId(raw) ? raw : "",
        rawValue: raw,
        tablesAttempted: attempts.map(function (row) { return row.table; }).join(", "),
        httpStatuses: attempts.map(function (row) { return row.table + " " + valueOrBlank(row.httpStatus); }).join(", "),
        resolvedDisplay: variable ? cleanValue(variable.resolvedValue || "") : ""
      });
    });
    cubeDebugLabels.forEach(function (label) {
      var variable = firstVariableByLabels(variables, [label]);
      var raw = variable ? cleanValue(variable.value) : "";
      var attempts = raw ? resolutionRowsForSysId(lookup, raw) : [];
      candidates.push({
        kind: "cube",
        label: variable ? variable.label : label,
        rawSysId: isSysId(raw) ? raw : "",
        rawValue: raw,
        tablesAttempted: attempts.map(function (row) { return row.table; }).join(", "),
        httpStatuses: attempts.map(function (row) { return row.table + " " + valueOrBlank(row.httpStatus); }).join(", "),
        resolvedDisplay: variable ? cleanValue(variable.resolvedValue || "") : ""
      });
    });
    var buildingRow = candidates.find(function (row) {
      return row.kind === "building" && row.resolvedDisplay && !isSysId(row.resolvedDisplay);
    });
    var cubeRow = candidates.find(function (row) {
      return row.kind === "cube" && row.resolvedDisplay && !isSysId(row.resolvedDisplay);
    });
    var fallbackDisplay = onsiteFallback && onsiteFallback.accepted ? cleanValue(onsiteFallback.displayValue) : "";
    var debugCubeDisplay = cubeDisplay || (cubeRow ? cleanupCubeDisplay(cubeRow.resolvedDisplay) : "");
    return {
      deliveryType: deliveryType,
      candidates: candidates,
      resolvedBuilding: buildingRow ? cleanupBuildingDisplay(buildingRow.resolvedDisplay) : fallbackDisplay,
      finalDeliveryLine: finalLine,
      resolvedCube: debugCubeDisplay,
      finalCubeLine: "Cube: " + (debugCubeDisplay || ""),
      sysUserOnboardingLookupAttempted: !!(onsiteFallback && onsiteFallback.lookupAttempted),
      userOnboardingCacheHit: !!(onsiteFallback && onsiteFallback.cacheHit),
      uOnboardingLocationRaw: onsiteFallback && onsiteFallback.uOnboardingLocationRaw || "",
      parsedOnsiteFallback: onsiteFallback && onsiteFallback.parsedDisplay || "",
      onsiteFallbackSource: onsiteFallback && onsiteFallback.source || "none",
      onsiteFallbackAccepted: !!(onsiteFallback && onsiteFallback.accepted),
      onsiteFallbackReason: onsiteFallback && onsiteFallback.reason || "no sys_user onboarding/location fallback found"
    };
  }

  function resolutionRowsForSysId(lookup, sysId) {
    sysId = cleanValue(sysId);
    if (!sysId) {
      return [];
    }
    return (lookup.resolvedReferences || []).filter(function (row) {
      return cleanValue(row.rawSysId) === sysId;
    });
  }

  function applyDeploymentDecision(fields, lookup) {
    var variables = lookup.variables || [];
    var candidates = [];
    addDeploymentCandidate(candidates, firstVariableByLabels(variables, ["select deployed type"]), 1);
    addDeploymentCandidate(candidates, firstVariableByLabels(variables, ["deployment type"]), 2);
    addDeploymentCandidate(candidates, firstVariableByLabels(variables, ["select deploy type", "deployed type", "request type"]), 3);
    addDeploymentCandidate(candidates, firstVariableByLabels(variables, ["primary or secondary", "primary / secondary"]), 4);
    var accepted = null;
    candidates.forEach(function (candidate) {
      if (accepted) {
        candidate.status = "rejected";
        candidate.reason = "better deployment candidate already accepted";
        return;
      }
      var normalized = normalizeDeploymentCandidate(candidate.value, candidate.label);
      candidate.normalizedValue = normalized;
      if (normalized) {
        candidate.status = "accepted";
        candidate.reason = "matched deployment rule";
        accepted = candidate;
      } else {
        candidate.status = "rejected";
        candidate.reason = "value did not map to a deployment title";
      }
    });
    if (!accepted) {
      var inferred = inferDeploymentTitle(fields);
      candidates.push({
        label: "inference",
        value: inferred.value,
        normalizedValue: inferred.value,
        priority: 5,
        status: "accepted",
        reason: inferred.reason
      });
      fields.deploymentType = sourceValue(inferred.value, "inferred", inferred.reason);
      lookup.deploymentDecision = { candidates: candidates, finalDeploymentType: inferred.value, reason: inferred.reason };
      return;
    }
    fields.deploymentType = sourceValue(accepted.normalizedValue, "RITM variable", accepted.label);
    lookup.deploymentDecision = { candidates: candidates, finalDeploymentType: accepted.normalizedValue, reason: accepted.reason };
  }

  function addDeploymentCandidate(candidates, variable, priority) {
    if (!variable) {
      return;
    }
    candidates.push({
      label: variable.label,
      value: cleanValue(variable.resolvedValue || variable.value),
      normalizedValue: "",
      priority: priority,
      status: "",
      reason: ""
    });
  }

  function normalizeDeploymentCandidate(value, label) {
    var canonical = canonicalDeployment(value);
    if (canonical) {
      return canonical;
    }
    if (/primary\s*(\/|or)\s*secondary/i.test(label || "") && /^secondary$/i.test(cleanValue(value))) {
      return "Additional System";
    }
    return "";
  }

  function buildModelCandidates(lookup) {
    var candidates = [];
    addModelCandidate(candidates, "Select the asset to be updated", firstResolvedModel(lookup, ["select the asset to be updated"]), 1, "resolved reference");
    addModelCandidate(candidates, "Select Model", resolvedVariableValue(lookup, ["select model"]), 2, "resolved RITM variable");
    addModelCandidate(candidates, "alm_hardware.model", firstResolvedModel(lookup, ["hardware asset assignment"]), 3, "resolved reference");
    addModelCandidate(candidates, "cmdb_model / product model", firstResolvedModel(lookup, ["select model", "product model details", "product model details:"]), 4, "resolved reference");
    addModelCandidate(candidates, "Product Model Details", resolvedVariableValue(lookup, ["product model details", "product model details:"]), 5, "RITM variable");
    addModelCandidate(candidates, "Select Desktop Type", variableRawValue(lookup, ["select desktop type"]), 6, "RITM variable");
    return candidates;
  }

  function addModelCandidate(candidates, label, value, priority, source) {
    candidates.push({ sourceLabel: label, value: cleanValue(value), priority: priority, source: source, status: "", reason: "" });
  }

  function hasBetterModelCandidate(candidates, currentPriority) {
    return candidates.some(function (candidate) {
      return candidate.priority < currentPriority && candidate.value && !isSysId(candidate.value) && !isGenericDesktopType(candidate.value) && validateFieldValue("model", candidate.value).valid;
    });
  }

  function isGenericDesktopType(value) {
    return /^(certified_desktop|desktop|physical_desktop|secondary_desktop)$/i.test(cleanValue(value));
  }

  function resolvedVariableValue(lookup, labels) {
    var normalized = labels.map(normalizeLabel);
    var variables = lookup.variables || [];
    for (var i = 0; i < variables.length; i++) {
      if (normalized.indexOf(normalizeLabel(variables[i].label)) !== -1 && variables[i].resolvedValue) {
        return variables[i].resolvedValue;
      }
    }
    return "";
  }

  function variableRawValue(lookup, labels) {
    var normalized = labels.map(normalizeLabel);
    var variables = lookup.variables || [];
    for (var i = 0; i < variables.length; i++) {
      if (normalized.indexOf(normalizeLabel(variables[i].label)) !== -1 && variables[i].value) {
        return variables[i].value;
      }
    }
    return "";
  }

  function firstVariableByPriorityLabels(variables, labels) {
    for (var i = 0; i < labels.length; i++) {
      var variable = firstVariableByLabels(variables, [labels[i]]);
      if (variable) {
        return variable;
      }
    }
    return null;
  }

  function firstVariableByLabels(variables, labels) {
    var normalized = labels.map(normalizeLabel);
    for (var i = 0; i < variables.length; i++) {
      if (normalized.indexOf(normalizeLabel(variables[i].label)) !== -1) {
        return variables[i];
      }
    }
    return null;
  }

  function firstDesktopText(values) {
    for (var i = 0; i < values.length; i++) {
      if (/desktop/i.test(values[i] || "")) {
        return cleanValue(values[i]);
      }
    }
    return "";
  }

  function applyOsDecision(fields, lookup) {
    var vars = lookup.variables || [];
    var decision = lookup.osDecision || makeEmptyOsDecision();
    decision.candidates = [];
    lookup.osDecision = decision;
    var priorities = [
      { labels: ["select operating system"], reason: "Select Operating System has highest priority" },
      { labels: ["os", "operating system"], reason: "explicit OS variable" },
      { labels: ["os needed", "operating system needed"], reason: "numeric OS choice variable" }
    ];
    for (var p = 0; p < priorities.length; p++) {
      var variable = firstVariableByLabels(vars, priorities[p].labels);
      if (!variable) {
        continue;
      }
      var raw = cleanValue(variable.rawValue || variable.value);
      var display = cleanValue(variable.displayValue || variable.value);
      var candidateValue = normalizeOsValue(variable.resolvedValue || display || raw);
      if (normalizeLabel(variable.label) === "select operating system") {
        decision.selectOperatingSystemRaw = raw;
        decision.selectOperatingSystemDisplay = display;
      }
      if (normalizeLabel(variable.label) === "os needed" || normalizeLabel(variable.label) === "operating system needed") {
        decision.osNeededRaw = raw;
        decision.osNeededDisplay = display;
      }
      var validation = validateFieldValue("os", candidateValue);
      var candidate = {
        label: variable.label,
        rawValue: raw,
        displayValue: display,
        resolvedValue: variable.resolvedValue || "",
        status: validation.valid ? "accepted" : "rejected",
        reason: validation.valid ? priorities[p].reason : validation.reason
      };
      decision.candidates.push(candidate);
      if (validation.valid) {
        fields.os = sourceValue(candidateValue, variable.resolvedValue ? "resolved RITM variable" : "RITM variable", variable.label);
        decision.finalOs = candidateValue;
        decision.reason = priorities[p].reason;
        return;
      }
    }
    decision.finalOs = "";
    decision.reason = "no usable OS variable value found";
  }

  function applyVariableField(fields, variables, key, labels, allowOverride) {
    if (fields[key] && fields[key].value && !allowOverride && !isSysId(fields[key].value)) {
      return;
    }
    for (var i = 0; i < variables.length; i++) {
      var label = normalizeLabel(variables[i].label);
      var matches = labels.some(function (candidate) { return label === normalizeLabel(candidate); });
      if (!matches) {
        continue;
      }
      var candidateValue = cleanValue(variables[i].resolvedValue || variables[i].value);
      if (key === "os") {
        candidateValue = normalizeOsValue(candidateValue);
      }
      if (isSysId(candidateValue)) {
        continue;
      }
      var validation = validateFieldValue(key, candidateValue);
      if (validation.valid) {
        fields[key] = sourceValue(candidateValue, variables[i].resolvedValue ? "resolved RITM variable" : "RITM variable", variables[i].label);
        return;
      }
    }
  }

  function applyDateDecision(fields, lookup) {
    var candidate = chooseEmployeeStartDateCandidate(fields, lookup);
    var raw = candidate.raw;
    var parsed = parseLocalDate(raw);
    var today = startOfLocalDay(new Date());
    var chosen = today;
    var reason = "no start date found, using current date";
    if (parsed) {
      if (parsed.getTime() > today.getTime()) {
        chosen = parsed;
        reason = "employee start date is future, using employee start date";
      } else if (parsed.getTime() === today.getTime()) {
        reason = "employee start date is today, using current date";
      } else {
        reason = "employee start date passed, using current date";
      }
    }
    if (raw && parsed) {
      fields.startDate = sourceValue(raw, "employee start date", candidate.source || "accepted employee/new-hire Start Date");
    }
    fields.date = sourceValue(formatDate(chosen), "date decision", reason);
    lookup.dateDecision = {
      rawStartDate: raw,
      rawEmployeeStartDate: raw,
      source: candidate.source,
      rejectedCandidates: candidate.rejected,
      parsedStartDate: parsed ? formatDate(parsed) : "",
      parsedEmployeeStartDate: parsed ? formatDate(parsed) : "",
      currentLocalDate: formatDate(today),
      chosenLabelDate: formatDate(chosen),
      reason: reason
    };
  }

  function chooseEmployeeStartDateCandidate(fields, lookup) {
    var rejected = [];
    var visible = cleanValue(fieldValue(fields, "startDate"));
    if (visible && sourceLooksLikeVisibleEmployeeDate(fields.startDate) && !hasTimeComponent(visible)) {
      return { raw: extractDateText(visible) || visible, source: fields.startDate.source + " - " + fields.startDate.detail, rejected: rejected };
    }
    rejectDateCandidate(rejected, "field startDate", visible, "not a visible employee/new-hire Start Date source or includes time");

    var employee = lookup.employeeStartDateLookup && lookup.employeeStartDateLookup.acceptedRawStartDate;
    if (employee) {
      return { raw: employee, source: lookup.employeeStartDateLookup.acceptedSource || "sys_user/profile lookup", rejected: rejected };
    }

    var variable = employeeStartDateVariable(lookup);
    if (variable.raw) {
      return { raw: variable.raw, source: variable.source, rejected: rejected };
    }

    if (lookup.ritmStartDate) {
      rejectDateCandidate(rejected, "generic RITM start_date", lookup.ritmStartDate, "generic RITM/system timestamp is not valid for label date");
    }
    return { raw: "", source: "", rejected: rejected };
  }

  function sourceLooksLikeVisibleEmployeeDate(field) {
    var text = ((field && field.source) || "") + " " + ((field && field.detail) || "");
    return /Start Date search|targeted Start Date DOM scan|visible label/i.test(text);
  }

  function employeeStartDateVariable(lookup) {
    var labels = ["start date", "hire start date", "new hire start date", "employee start date", "worker start date", "onboarding start date"];
    var variables = lookup.variables || [];
    for (var i = 0; i < variables.length; i++) {
      var label = normalizeLabel(variables[i].label);
      if (labels.map(normalizeLabel).indexOf(label) === -1) {
        continue;
      }
      var value = cleanValue(variables[i].resolvedValue || variables[i].value);
      if (value && !hasTimeComponent(value) && extractDateText(value)) {
        return { raw: extractDateText(value), source: "RITM variable " + variables[i].label };
      }
    }
    return { raw: "", source: "" };
  }

  function rejectDateCandidate(rejected, source, value, reason) {
    if (value) {
      rejected.push({ source: source, value: value, reason: reason });
    }
  }

  function parseLocalDate(value) {
    var text = cleanValue(value);
    if (!text) {
      return null;
    }
    var iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) {
      return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    }
    var us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (us) {
      var year = Number(us[3]);
      if (year < 100) {
        year += 2000;
      }
      return new Date(year, Number(us[1]) - 1, Number(us[2]));
    }
    var parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return startOfLocalDay(parsed);
  }

  function startOfLocalDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function buildWarnings(fields, ritmLookup) {
    var warnings = [];
    if (selectedReport && selectedReport.iframeWarning) {
      warnings.push(selectedReport.iframeWarning);
    }
    if (!/\bSCTASK\d+\b/i.test(fields.ticketNumber.value || "")) {
      warnings.push("This does not look like an SCTASK ticket.");
    }
    var desktopEvidence = [
      fieldValue(fields, "item"),
      fieldValue(fields, "shortDescription"),
      fieldValue(fields, "description"),
      ritmLookup && ritmLookup.catalogItem,
      ritmLookup && ritmLookup.shortDescription,
      ritmLookup && ritmLookup.description
    ].join(" ");
    if ((!fields.item.value || isRitmNumber(fields.item.value)) && ritmLookup && ritmLookup.attempted && !ritmLookup.succeeded) {
      warnings.push("Could not read the parent RITM details. Manual label generation is available.");
      if (String(ritmLookup.httpStatus || "") === "401") {
        warnings.push("ServiceNow API session expired or access denied for this record. Refresh ServiceNow and try again.");
      }
    }
    if (/desktop/i.test(desktopEvidence)) {
      // Desktop evidence found from SCTASK/RITM text; no desktop-task warning needed.
    } else if (!fields.item.value && /^NV IT Onboarding$/i.test(fields.assignmentGroup.value || "")) {
      warnings.push("Item was not found, but this appears to be an onboarding workflow. Review fields before printing.");
    } else if (!fields.item.value && /^SRO Site Support$/i.test(fields.assignmentGroup.value || "")) {
      warnings.push("Item was not found. Manual label generation is still available; review fields before printing.");
    } else if (!/desktop/i.test(fields.item.value || "")) {
      warnings.push("This does not look like a desktop task. Manual label generation is still available.");
    }
    if (fields.assignmentGroup.value && VALID_ASSIGNMENT_GROUPS.indexOf(fields.assignmentGroup.value) === -1) {
      warnings.push("Assignment group is not one of the expected groups. You can still generate the label manually.");
    }
    if (!fields.serialNumber.value) {
      warnings.push("Serial number is missing. Enter it before generating or printing the QR code.");
    }
    return warnings;
  }

  function normalizeBridgeReport(data) {
    var fields = {};
    Object.keys(FIELD_LABELS).forEach(function (key) {
      if (key === "date") {
        return;
      }
      var field = data.fields && data.fields[key];
      fields[key] = sourceValue(field && field.value, "g_form bridge", field && field.detail);
    });
    return {
      hasGForm: !!data.hasGForm,
      fields: fields,
      debug: data.debug || [],
      userToken: data.userToken || "",
      userTokenSource: data.userTokenSource || (data.userToken ? "g_form bridge" : ""),
      userTokenFound: !!data.userTokenFound
    };
  }

  function getValueNearLabel(labelText, key) {
    var target = normalizeLabel(labelText);
    var elements = getPotentialLabelElements();
    for (var i = 0; i < elements.length; i++) {
      var element = elements[i];
      if (normalizeLabel(labelElementText(element)) !== target) {
        continue;
      }
      var value = valueNearLabel(element, labelText, key);
      if (value) {
        return { value: value, detail: 'visible label "' + labelText + '"' };
      }
    }
    return { value: "", detail: 'visible label "' + labelText + '" not found' };
  }

  function valueNearLabel(labelElement, labelText, key) {
    if (labelElement.getAttribute("for")) {
      var byFor = document.getElementById(labelElement.getAttribute("for"));
      var forValue = cleanCandidateValue(elementValue(byFor), labelText, key);
      if (forValue) {
        return forValue;
      }
    }

    var ariaTarget = findAriaLabelTarget(labelElement);
    var ariaValue = cleanCandidateValue(elementValue(ariaTarget), labelText, key);
    if (ariaValue) {
      return ariaValue;
    }

    var rowValue = valueFromContainer(labelElement, labelText, labelElement.closest ? labelElement.closest("tr, .form-group, .row, .sn-row, .form-field, .field, dl") : null, key);
    if (rowValue) {
      return rowValue;
    }

    var next = labelElement.nextElementSibling;
    while (next) {
      var nextValue = cleanCandidateValue(elementValue(next), labelText, key);
      if (nextValue) {
        return nextValue;
      }
      if (next.matches && next.matches("tr, .form-group, .row, .sn-row, .form-field, .field")) {
        break;
      }
      next = next.nextElementSibling;
    }
    return "";
  }

  function valueFromContainer(labelElement, labelText, container, key) {
    if (!container) {
      return "";
    }
    var candidates = Array.prototype.slice.call(container.querySelectorAll("input:not([type='hidden']), textarea, select, [role='textbox'], [data-value], .form-control, .sn-field-reference, .sdlg-test-value, .readonly, .disabled, span, div, td, dd"));
    for (var i = 0; i < candidates.length; i++) {
      var candidate = candidates[i];
      if (candidate === labelElement || labelElement.contains(candidate) || !isVisible(candidate) || !appearsBefore(labelElement, candidate) || isIgnoredUiElement(candidate)) {
        continue;
      }
      var value = cleanCandidateValue(elementValue(candidate), labelText, key);
      if (value) {
        return value;
      }
    }
    return "";
  }

  function scanVisibleServiceNowLabels() {
    var labels = uniqueStrings(Object.keys(FIELD_MAPPINGS).reduce(function (acc, key) {
      return acc.concat(FIELD_MAPPINGS[key].labels || []);
    }, []).concat(FORM_LABEL_HINTS));
    var rows = [];
    labels.forEach(function (label) {
      var found = getValueNearLabel(label, labelKey(label));
      if (found.value) {
        rows.push({ label: label, value: found.value, detail: found.detail });
      }
    });
    return rows;
  }

  function scanCatalogVariables() {
    var rows = [];
    var elements = getPotentialCatalogLabelElements();
    elements.forEach(function (element) {
      var label = labelElementText(element);
      if (!isUsefulCatalogLabel(label)) {
        return;
      }
      var key = labelKey(label) || "catalogVariable";
      var value = valueNearLabel(element, label, key);
      if (!value || normalizeLabel(value) === normalizeLabel(label) || isIgnoredUiText(value)) {
        return;
      }
      if (key !== "ticketNumber" && isTicketNumber(value)) {
        return;
      }
      addUniqueLabelRow(rows, { label: label, value: value, detail: "catalog variable DOM scan" });
    });
    return rows;
  }

  function getPotentialCatalogLabelElements() {
    var selector = [
      "label",
      ".question-label",
      ".sc-variable-label",
      ".variable-label",
      ".label_text",
      ".form-field-label",
      ".sn-label",
      "dt",
      "td",
      "span",
      "div"
    ].join(",");
    return Array.prototype.slice.call(document.body ? document.body.querySelectorAll(selector) : []).filter(function (element) {
      if (!isVisible(element) || isIgnoredUiElement(element)) {
        return false;
      }
      var text = labelElementText(element);
      return isUsefulCatalogLabel(text);
    });
  }

  function isUsefulCatalogLabel(label) {
    var text = cleanValue(label);
    var normalized = normalizeLabel(text);
    if (!text || text.length > 80 || isIgnoredUiText(text)) {
      return false;
    }
    if (/mandatory|must be populated|preview this record|reference lookup/i.test(text)) {
      return false;
    }
    if (/^(item|catalog item|assignment group|deployment type|select deployed type|select deploy type|deployed type|request type|delivery method|select delivery method|equipment delivery method|select the secondary desktop location|secondary desktop location|delivery location|select pickup location|ship to home|onsite delivery|building|selected building|pickup building|onsite building|os|model|on-site|on site|cube|primary \/ secondary|primary or secondary|serial number|s\/n|requested for|user|user id|username|alias)$/i.test(text)) {
      return true;
    }
    return !!labelKey(text) && normalized !== "sctask";
  }

  function mergeLabelRows(primary, secondary) {
    var rows = [];
    (primary || []).forEach(function (row) {
      addUniqueLabelRow(rows, row);
    });
    (secondary || []).forEach(function (row) {
      addUniqueLabelRow(rows, row);
    });
    return rows;
  }

  function addUniqueLabelRow(rows, row) {
    var key = normalizeLabel(row.label) + "::" + cleanValue(row.value).toLowerCase();
    var exists = rows.some(function (existing) {
      return normalizeLabel(existing.label) + "::" + cleanValue(existing.value).toLowerCase() === key;
    });
    if (!exists) {
      rows.push(row);
    }
  }

  function findScanValue(label, scan) {
    var target = normalizeLabel(label);
    for (var i = 0; i < scan.length; i++) {
      if (normalizeLabel(scan[i].label) === target && scan[i].value) {
        return { value: scan[i].value, detail: scan[i].detail || 'visible label "' + label + '"' };
      }
    }
    return null;
  }

  function getPotentialLabelElements() {
    return Array.prototype.slice.call(document.body ? document.body.querySelectorAll("label, span, div, td, th, dt, strong") : []).filter(function (element) {
      if (!isVisible(element) || isIgnoredUiElement(element)) {
        return false;
      }
      var text = labelElementText(element);
      return text && text.length <= 80;
    });
  }

  function elementValue(element) {
    if (!element) {
      return "";
    }
    var tag = (element.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
      if (tag === "select" && element.selectedOptions && element.selectedOptions[0]) {
        return cleanValue(element.selectedOptions[0].textContent || element.value);
      }
      return cleanValue(element.value);
    }
    if (element.getAttribute && element.getAttribute("data-value")) {
      return cleanValue(element.getAttribute("data-value"));
    }
    if (element.getAttribute && element.getAttribute("aria-label") && !cleanValue(element.textContent)) {
      return cleanValue(element.getAttribute("aria-label"));
    }
    return cleanValue(element.innerText || element.textContent || "");
  }

  function findAriaLabelTarget(labelElement) {
    if (!labelElement.id) {
      return null;
    }
    return document.querySelector("[aria-labelledby~='" + cssEscape(labelElement.id) + "']");
  }

  function cleanCandidateValue(value, labelText, key) {
    var cleaned = cleanValue(value);
    if (!cleaned || cleaned.length > 180) {
      return "";
    }
    var labelNorm = normalizeLabel(labelText);
    var valueNorm = normalizeLabel(cleaned);
    if (!valueNorm || valueNorm === labelNorm || isIgnoredUiText(cleaned)) {
      return "";
    }
    if (valueNorm.indexOf(labelNorm + " ") === 0) {
      var withoutLabel = cleanValue(cleaned.slice(cleanValue(labelText).length)).replace(/^[:\-]+/, "").trim();
      return isIgnoredUiText(withoutLabel) ? "" : withoutLabel;
    }
    return cleaned;
  }

  function isIgnoredUiElement(element) {
    var text = cleanValue(elementValueShallow(element));
    var aria = cleanValue(element.getAttribute && (element.getAttribute("aria-label") || element.getAttribute("title")));
    return isIgnoredUiText(text) || isIgnoredUiText(aria);
  }

  function elementValueShallow(element) {
    if (!element) {
      return "";
    }
    var clone = element.cloneNode(true);
    while (clone.firstElementChild) {
      clone.removeChild(clone.firstElementChild);
    }
    return clone.textContent || "";
  }

  function isIgnoredUiText(value) {
    var normalized = normalizeLabel(value);
    if (!normalized || ["?", "i", "info", "preview this record", "reference lookup", "lookup using list", "open record", "select"].indexOf(normalized) !== -1) {
      return true;
    }
    return /mandatory|must be populated before submit|must be populated|help text/i.test(value);
  }

  function inferDeploymentTitle(fields) {
    var raw = cleanValue(fields.deploymentType && fields.deploymentType.value);
    var canonical = canonicalDeployment(raw);
    if (canonical) {
      return { value: canonical, reason: "deployment type field" };
    }
    var item = cleanValue(fields.item && fields.item.value);
    var assignmentGroup = cleanValue(fields.assignmentGroup && fields.assignmentGroup.value);
    var primarySecondary = cleanValue(fields.primarySecondary && fields.primarySecondary.value);
    if (/^secondary$/i.test(primarySecondary)) {
      return { value: "Additional System", reason: "Primary or Secondary is Secondary" };
    }
    if (/secondary/i.test(item)) {
      return { value: "Additional System", reason: "Item contains Secondary" };
    }
    if (/^NV IT Onboarding$/i.test(assignmentGroup)) {
      return { value: "New Hire", reason: "Assignment group is NV IT Onboarding" };
    }
    return { value: "Desktop", reason: "default fallback" };
  }

  function canonicalDeployment(value) {
    var cleaned = cleanValue(value).replace(/[_-]+/g, " ");
    if (/^new\s*hire$/i.test(cleaned)) {
      return "New Hire";
    }
    if (/^additional\s*system$/i.test(cleaned)) {
      return "Additional System";
    }
    if (/^replacement$/i.test(cleaned)) {
      return "Replacement";
    }
    if (/^desktop$/i.test(cleaned)) {
      return "Desktop";
    }
    return "";
  }

  function openPanel(state) {
    renderCompletedLabel(state, "Open Panel");
  }

  function extractCurrentTicket(options) {
    options = options || {};
    return collectBestState({
      refresh: !!options.forceRefresh,
      trigger: options.trigger || (options.forceRefresh ? "Refresh Data" : "Generate"),
      bypassReadinessGuard: !!options.bypassReadinessGuard
    });
  }

  function runExtractionFromUi(trigger, forceRefresh, options) {
    options = options || {};
    if (extractionInProgress) {
      if (options.bypassReadinessGuard) {
        retryHandlerDebug.oldExtractionAborted = abortCurrentExtractionForRetry();
      } else {
        duplicateClickIgnored = true;
        updateGenerateButtonText();
        return;
      }
    }
    clickIgnoredBecauseLoading = false;
    clickIgnoredBecauseRequiredFieldsMissing = false;
    duplicateClickIgnored = false;
    modalOpenedAfterFieldsReady = false;
    blankModalPrevented = true;
    extractionInProgress = true;
    extractionStartedAt = Date.now();
    firstModalUpdateAt = 0;
    finalLabelAt = 0;
    fallbackStartedAt = 0;
    frameScansCount = 0;
    gFormPollsCount = 0;
    duplicateChildReportsSkippedCount = 0;
    frameScansStoppedAfterFallback = false;
    gFormPollsStoppedAfterFallback = false;
    smoothPerfDebug = makeEmptySmoothPerfDebug();
    setUiState("extracting");
    updateGenerateButtonText();
    var loadingMessage = options.bypassReadinessGuard ? "Retrying with ServiceNow API..." : "Reading ServiceNow data...";
    renderInlineStatus(loadingMessage);
    renderStatusPanel("loading", loadingMessage, currentState);
    firstModalUpdateAt = Date.now();
    smoothPerfDebug.timeToFirstModalUpdateMs = firstModalUpdateAt - extractionStartedAt;
    yieldToBrowser().then(function () {
      return extractCurrentTicket({
        forceRefresh: !!forceRefresh,
        trigger: trigger || "Generate",
        bypassReadinessGuard: !!options.bypassReadinessGuard
      });
    }).then(function (state) {
      renderCompletedLabel(state, trigger || (forceRefresh ? "Refresh Data" : "Generate"));
      finalLabelAt = Date.now();
      smoothPerfDebug.timeToFinalLabelMs = finalLabelAt - extractionStartedAt;
      if (currentLabelData) {
        currentLabelData.smoothPerformance = cloneObject(refreshSmoothPerfDebug());
      }
      if (forceRefresh) {
        showToast("Label data refreshed.");
      }
    }).catch(function (err) {
      blankModalPrevented = true;
      setUiState("error");
      renderStatusPanel("error", "Could not generate label: " + (err && err.message ? err.message : String(err)), currentState);
      showToast("Could not generate label: " + (err && err.message ? err.message : String(err)), true);
    }).finally(function () {
      extractionInProgress = false;
      cleanupAfterExtraction();
      updateGenerateButtonText();
    });
  }

  function stateReadyForPreview(state) {
    var report = state && state.selectedReport ? state.selectedReport : {};
    var fields = state && state.fields ? state.fields : {};
    var readiness = state && state.formReadiness ? state.formReadiness : report.formReadiness;
    var validFrame = !!(report && (
      (!report.isTop && cleanValue(report.windowName) === "gsft_main") ||
      (report.isTop && isDirectClassicScTaskPage(report.frameUrl || (state && state.ticketContext && state.ticketContext.topUrl) || location.href))
    ));
    return !!(
      readiness && readiness.ready &&
      validFrame &&
      fieldValue(fields, "ticketNumber") &&
      isSysId(fieldValue(fields, "ritmSysId")) &&
      fieldValue(fields, "assignmentGroup") &&
      fieldValue(fields, "userFullName") &&
      isSysId(fieldValue(fields, "requestedForSysId"))
    );
  }

  function stateReadyForCompletedLabel(state) {
    var fields = state && state.fields ? state.fields : {};
    var pipeline = state && state.extractionPipeline ? state.extractionPipeline : {};
    var finalExtractionCompleted = !!pipeline.finalExtractionCompleted || stateReadyForPreview(state);
    return !!(
      finalExtractionCompleted &&
      fieldValue(fields, "ticketNumber") &&
      fieldValue(fields, "userFullName") &&
      fieldValue(fields, "date") &&
      hasEditableField(fields, "model") &&
      hasEditableField(fields, "deploymentType")
    );
  }

  function hasEditableField(fields, key) {
    return Object.prototype.hasOwnProperty.call(fields || {}, key);
  }

  function renderCompletedLabel(state, trigger) {
    var renderTrigger = trigger || "Generate";
    modalDataBindingDebug = makeEmptyModalDataBindingDebug();
    modalDataBindingDebug.trigger = renderTrigger;
    modalDataBindingDebug.renderSource = renderTrigger;
    modalDataBindingDebug.modalModeBeforeExtraction = currentModalMode();
    modalDataBindingDebug.finalExtractionCompleted = !!(state && state.extractionPipeline && state.extractionPipeline.finalExtractionCompleted);
    currentState = state;
    if (stateReadyForCompletedLabel(state)) {
      currentLabelData = state;
      modalDataBindingDebug.currentLabelDataAssigned = true;
      modalOpenedAfterFieldsReady = true;
      blankModalPrevented = false;
      setUiState("ready");
      renderInlineStatus("");
      renderPanel(currentLabelData);
      modalDataBindingDebug.modalModeAfterExtraction = currentModalMode();
      captureRenderedLabelRows();
      currentLabelData.modalDataBinding = cloneObject(modalDataBindingDebug);
      currentState = currentLabelData;
      return true;
    }
    blankModalPrevented = true;
    setUiState("error");
    renderStatusPanel("error", "Could not read ServiceNow form data yet. Try Refresh Data after the ticket finishes loading.", state);
    modalDataBindingDebug.modalModeAfterExtraction = currentModalMode();
    if (currentState) {
      currentState.modalDataBinding = cloneObject(modalDataBindingDebug);
    }
    return false;
  }

  function currentModalMode() {
    var panel = document.getElementById(UI_MODAL_ID);
    return panel ? (panel.dataset.sdlgMode || "") : "";
  }

  function captureRenderedLabelRows() {
    modalDataBindingDebug.renderedSctaskNumber = getFormValue("ticketNumber");
    modalDataBindingDebug.renderedUser = getFormValue("userFullName");
    modalDataBindingDebug.renderedModel = getFormValue("model");
    modalDataBindingDebug.renderedSerial = getFormValue("serialNumber");
    modalDataBindingDebug.labelRowsRenderedAfterFinalData = !!(
      modalDataBindingDebug.renderedSctaskNumber &&
      modalDataBindingDebug.renderedUser &&
      document.getElementById(APP_ID + "-field-model") &&
      document.getElementById(APP_ID + "-field-deploymentType") &&
      document.getElementById(APP_ID + "-field-date")
    );
  }

  function ensureModal() {
    var panel = document.getElementById(UI_MODAL_ID);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = UI_MODAL_ID;
      document.body.appendChild(panel);
      modalCreatedCount += 1;
    }
    panel.hidden = false;
    panel.setAttribute("aria-hidden", "false");
    return panel;
  }

  function closePanel() {
    var panel = document.getElementById(UI_MODAL_ID);
    if (panel) {
      panel.hidden = true;
      panel.setAttribute("aria-hidden", "true");
      if (!extractionInProgress) {
        cleanupAfterExtraction();
      }
      rememberCurrentUIViewModel();
    }
  }

  function markOpenModalStale() {
    var panel = document.getElementById(UI_MODAL_ID);
    if (panel && !panel.hidden) {
      renderStatusPanel("loading", "Waiting for ServiceNow data...", currentState);
    }
  }

  function renderStatusPanel(kind, message, state) {
    var panel = ensureModal();
    var showRetry = kind !== "loading";
    var modeKey = "status:" + kind + ":" + (state ? "state" : "no-state");
    if (panel.dataset.sdlgMode === modeKey) {
      setDomText(panel.querySelector(".sdlg-status-subtitle"), kind === "loading" ? "Loading" : "Needs attention");
      setDomText(panel.querySelector(".sdlg-status-message"), message || "Waiting for ServiceNow form data...");
      rememberCurrentUIViewModel();
      return;
    }
    panel.dataset.sdlgMode = modeKey;
    uiRenderCount += 1;
    actualRenderCount += 1;
    panel.innerHTML = [
      '<div class="sdlg-panel-shell sdlg-status-shell" role="dialog" aria-label="Desktop label generator">',
      '<div class="sdlg-panel-header">',
      '<div><strong>Desktop Label</strong><span class="sdlg-status-subtitle">' + escapeHtml(kind === "loading" ? "Loading" : "Needs attention") + "</span></div>",
      '<button type="button" class="sdlg-icon-button" data-sdlg-action="close" aria-label="Close">x</button>',
      "</div>",
      '<div class="sdlg-panel-body sdlg-status-body">',
      '<div class="sdlg-debug-placeholder sdlg-status-message">' + escapeHtml(message || "Waiting for ServiceNow form data...") + "</div>",
      '<div class="sdlg-actions">',
      showRetry ? '<button type="button" data-sdlg-action="refresh-data">Retry / Refresh Data</button>' : "",
      '<button type="button" data-sdlg-action="close">Close</button>',
      state ? '<button type="button" data-sdlg-action="debug">Toggle Debug</button>' : "",
      state ? '<button type="button" data-sdlg-action="copy-debug">Copy Debug Report</button>' : "",
      state ? '<button type="button" data-sdlg-action="download-debug">Download Debug Report</button>' : "",
      "</div>",
      state ? '<div id="sdlg-debug" class="sdlg-debug" hidden><div class="sdlg-debug-placeholder">Debug report is built when requested.</div></div>' : "",
      "</div>",
      "</div>"
    ].join("");
    bindPanelEvents(panel);
    rememberCurrentUIViewModel();
  }

  function showRitmPageMessage(message) {
    var state = makeRitmPageState(message || "Open a Catalog Task/SCTASK to generate a desktop label. This page is a RITM.");
    currentState = state;
    currentLabelData = null;
    extractionInProgress = false;
    clickIgnoredBecauseLoading = false;
    clickIgnoredBecauseRequiredFieldsMissing = false;
    setUiState("error");
    var panel = ensureModal();
    panel.dataset.sdlgMode = "ritm-page";
    uiRenderCount += 1;
    actualRenderCount += 1;
    panel.innerHTML = [
      '<div class="sdlg-panel-shell sdlg-status-shell" role="dialog" aria-label="Desktop label generator">',
      '<div class="sdlg-panel-header">',
      '<div><strong>Desktop Label</strong><span class="sdlg-status-subtitle">RITM page</span></div>',
      '<button type="button" class="sdlg-icon-button" data-sdlg-action="close" aria-label="Close">x</button>',
      "</div>",
      '<div class="sdlg-panel-body sdlg-status-body">',
      '<div class="sdlg-debug-placeholder sdlg-status-message">' + escapeHtml(message || "Open a Catalog Task/SCTASK to generate a desktop label. This page is a RITM.") + "</div>",
      '<div class="sdlg-actions">',
      '<button type="button" data-sdlg-action="find-related-sctask">Find related SCTASK</button>',
      '<button type="button" data-sdlg-action="close">Close</button>',
      '<button type="button" data-sdlg-action="debug">Toggle Debug</button>',
      '<button type="button" data-sdlg-action="copy-debug">Copy Debug Report</button>',
      '<button type="button" data-sdlg-action="download-debug">Download Debug Report</button>',
      "</div>",
      '<div id="sdlg-debug" class="sdlg-debug" hidden><div class="sdlg-debug-placeholder">Debug report is built when requested.</div></div>',
      "</div>",
      "</div>"
    ].join("");
    rememberCurrentUIViewModel();
    updateGenerateButtonText();
  }

  function makeRitmPageState(message) {
    var context = ticketContext || buildTicketContext();
    var fields = {};
    Object.keys(FIELD_LABELS).forEach(function (key) {
      fields[key] = sourceValue("", "missing", message || "RITM page");
    });
    var report = normalizeExternalExtractionReport({
      frameId: "ritm-page-" + (context.expectedRitmSysId || context.currentSysId || Date.now()),
      frameUrl: context.topUrl || location.href,
      isTop: isTopFrame(),
      windowName: window.name || "",
      hasGForm: !!(bridgeReport && bridgeReport.hasGForm),
      bridgeLoaded: !!bridgeReport,
      score: 0,
      title: document.title || "",
      requestId: latestRequestId || "",
      frameTaskSysId: "",
      reportTimestamp: Date.now(),
      fields: fields,
      debugRows: makeDebugRows(fields),
      iframeWarning: message || "Open a Catalog Task/SCTASK to generate a desktop label. This page is a RITM.",
      collectedAt: new Date().toISOString()
    });
    var state = makeStateFromReport(report);
    state.ticketContext = context;
    state.warnings = [message || "Open a Catalog Task/SCTASK to generate a desktop label. This page is a RITM."];
    state.retryHandler = cloneObject(retryHandlerDebug);
    return state;
  }

  function renderPanel(state) {
    lastDebugRenderedForState = null;
    var renderStart = performance.now();
    if (!stateReadyForCompletedLabel(state)) {
      blankModalPrevented = true;
      renderStatusPanel("error", "Could not read ServiceNow form data yet. Try Refresh Data after the ticket finishes loading.", state);
      return;
    }
    renderInlineStatus("");
    var panel = ensureModal();
    var previewKey = buildPanelRenderKey(state);
    if (panel.dataset.sdlgMode === "preview" && panel.dataset.sdlgPreviewKey === previewKey) {
      noOpDomWriteSkippedCount += 1;
      rememberCurrentUIViewModel();
      return;
    }
    panel.dataset.sdlgMode = "preview";
    panel.dataset.sdlgPreviewKey = previewKey;
    uiRenderCount += 1;
    actualRenderCount += 1;
    panel.innerHTML = panelTemplate(state);
    bindPanelEvents(panel);
    rememberCurrentUIViewModel();
    if (!(state.formReadiness && state.formReadiness.result === "timed out")) {
      yieldToBrowser().then(updateLabelFromForm);
    }
    if (state.performance) {
      state.performance.modalRenderMs = elapsed(renderStart);
    }
    if (!getFormValue("serialNumber")) {
      var serialInput = document.getElementById(APP_ID + "-field-serialNumber");
      if (serialInput) {
        serialInput.focus();
      }
    }
  }

  function buildPanelRenderKey(state) {
    var fields = state && state.fields ? state.fields : {};
    return Object.keys(FIELD_LABELS).map(function (key) {
      return key + "=" + fieldValue(fields, key);
    }).join("|");
  }

  function panelTemplate(state) {
    if (state.formReadiness && state.formReadiness.result === "timed out") {
      return [
        '<div class="sdlg-panel-shell" role="dialog" aria-label="Desktop label generator">',
        '<div class="sdlg-panel-header">',
        '<div><strong>Desktop Label</strong><span>Waiting for ServiceNow form data</span></div>',
        '<button type="button" class="sdlg-icon-button" data-sdlg-action="close" aria-label="Close">x</button>',
        "</div>",
        warningsTemplate(state.warnings.concat(["Could not read ServiceNow form data yet. Try Refresh Data after the ticket finishes loading."])),
        '<div class="sdlg-panel-body">',
        '<div class="sdlg-preview-column">',
        '<div class="sdlg-debug-placeholder">Waiting for ServiceNow form data...</div>',
        '<div class="sdlg-actions">',
        '<button type="button" data-sdlg-action="refresh-data">Retry / Refresh Data</button>',
        '<button type="button" data-sdlg-action="retry-iframe">Retry iframe detection</button>',
        '<button type="button" data-sdlg-action="debug">Toggle Debug</button>',
        '<button type="button" data-sdlg-action="copy-debug">Copy Debug Report</button>',
        '<button type="button" data-sdlg-action="download-debug">Download Debug Report</button>',
        "</div>",
        '<div id="sdlg-debug" class="sdlg-debug" hidden>',
        '<div class="sdlg-debug-placeholder">Debug report is built when requested.</div>',
        "</div>",
        "</div>",
        "</div>",
        "</div>"
      ].join("");
    }
    return [
      '<div class="sdlg-panel-shell" role="dialog" aria-label="Desktop label generator">',
      '<div class="sdlg-panel-header">',
      '<div><strong>Desktop Label</strong><span>Review fields before printing</span></div>',
      '<button type="button" class="sdlg-icon-button" data-sdlg-action="close" aria-label="Close">x</button>',
      "</div>",
      warningsTemplate(state.warnings),
      '<div class="sdlg-panel-body">',
      '<form class="sdlg-form" autocomplete="off">',
      fieldTemplate("ticketNumber", state),
      fieldTemplate("userFullName", state),
      fieldTemplate("username", state),
      fieldTemplate("os", state),
      fieldTemplate("model", state),
      fieldTemplate("onSite", state),
      fieldTemplate("cube", state),
      fieldTemplate("deploymentType", state),
      fieldTemplate("primarySecondary", state),
      fieldTemplate("serialNumber", state),
      fieldTemplate("date", state),
      '<details class="sdlg-field-details"><summary>Ticket classification fields</summary>',
      fieldTemplate("item", state),
      fieldTemplate("assignmentGroup", state),
      "</details>",
      "</form>",
      '<div class="sdlg-preview-column">',
      '<div id="sdlg-label-preview"></div>',
      '<div class="sdlg-actions">',
      '<button type="button" data-sdlg-action="preview">Preview Label</button>',
      '<button type="button" data-sdlg-action="print">Print Label</button>',
      '<button type="button" data-sdlg-action="copy">Copy Label Text</button>',
      '<button type="button" data-sdlg-action="qr">Regenerate QR</button>',
      '<button type="button" data-sdlg-action="debug">Toggle Debug</button>',
      '<button type="button" data-sdlg-action="refresh-data">Refresh Data</button>',
      '<button type="button" data-sdlg-action="retry-iframe">Retry iframe detection</button>',
      '<button type="button" data-sdlg-action="refresh-debug">Refresh Debug</button>',
      '<button type="button" data-sdlg-action="copy-debug">Copy Debug Report</button>',
      '<button type="button" data-sdlg-action="download-debug">Download Debug Report</button>',
      '<button type="button" data-sdlg-action="open-ritm">Open RITM in new tab</button>',
      "</div>",
      '<div id="sdlg-debug" class="sdlg-debug" hidden>',
      '<div class="sdlg-debug-placeholder">Debug report is built when requested.</div>',
      "</div>",
      "</div>",
      "</div>",
      "</div>"
    ].join("");
  }

  function warningsTemplate(warnings) {
    if (!warnings || !warnings.length) {
      return "";
    }
    return '<div class="sdlg-warnings">' + warnings.map(function (warning) {
      return "<div>" + escapeHtml(warning) + "</div>";
    }).join("") + "</div>";
  }

  function fieldTemplate(key, state) {
    var field = state.fields[key] || sourceValue("", "missing", "");
    var value = escapeHtml(field.value || "");
    var label = escapeHtml(FIELD_LABELS[key] || key);
    if (key === "deploymentType") {
      return [
        '<label class="sdlg-field">',
        "<span>" + label + "</span>",
        '<select id="sdlg-field-' + key + '" data-sdlg-field="' + key + '">',
        optionTemplate("", value, ""),
        optionTemplate("New Hire", value, "New Hire"),
        optionTemplate("Additional System", value, "Additional System"),
        optionTemplate("Replacement", value, "Replacement"),
        optionTemplate("Desktop", value, "Desktop"),
        "</select>",
        "</label>"
      ].join("");
    }
    return [
      '<label class="sdlg-field">',
      "<span>" + label + "</span>",
      '<input id="sdlg-field-' + key + '" data-sdlg-field="' + key + '" value="' + value + '">',
      "</label>"
    ].join("");
  }

  function optionTemplate(value, selectedValue, label) {
    var selected = value === selectedValue ? " selected" : "";
    return '<option value="' + escapeHtml(value) + '"' + selected + ">" + escapeHtml(label) + "</option>";
  }

  function debugTemplate(state) {
    var selected = state.selectedReport || {};
    var reports = state.frameReports || [];
    var bootRows = state.bootReports || [];
    var scan = selected.visibleScan || [];
    var catalogVariables = selected.catalogVariables || [];
    var ritmLookup = selected.ritmLookup || {};
    var osDecision = ritmLookup.osDecision || {};
    var modelDecision = ritmLookup.modelDecision || {};
    var deliveryDecision = ritmLookup.deliveryMethodDecision || {};
    var deploymentDecision = ritmLookup.deploymentDecision || {};
    var dateDecision = ritmLookup.dateDecision || {};
    var employeeLookup = ritmLookup.employeeStartDateLookup || {};
    var startSearches = (state.frameReports || []).map(function (report) { return report.startDateSearch || { frameUrl: report.frameUrl, isTop: report.isTop, labelFound: false, nearbyCandidates: [], acceptedRawStartDate: "" }; });
    var bridgeRows = selected.gFormDebug || [];
    var rejections = selected.rejections || [];
    var perf = state.performance || selected.performance || {};
    var phaseCache = phaseCacheSummary(perf);
    var nav = navigationGuardSummary(state);
    var readiness = state.formReadiness || selected.formReadiness || {};
    var ui = getUiDiagnostics();
    var fallback = scTaskFallbackDebug || {};
    var pipeline = state.extractionPipeline || extractionPipelineDebug || {};
    var modalBinding = state.modalDataBinding || modalDataBindingDebug || {};
    var retry = state.retryHandler || retryHandlerDebug || {};
    var selectionDiagnostics = selectionDiagnosticsForDisplay(selected, nav);
    var pageType = pageTypeDetectionSummary(state);
    var relatedLookup = relatedSctaskLookupDebug || {};
    var directClassic = directClassicHandlingSummary(state);
    var remoteShortCircuit = (deliveryDecision && deliveryDecision.remoteShortCircuit) || (ritmLookup && ritmLookup.remoteDeliveryShortCircuit) || {};
    var smooth = refreshSmoothPerfDebug();
    return [
      '<strong>Debug</strong>',
      '<h4>Page type detection</h4>',
      '<table><tbody>',
      debugPair("top pathname", pageType.topPathname),
      debugPair("decoded target pathname", pageType.decodedTargetPathname),
      debugPair("pageType", pageType.pageType),
      debugPair("current sys_id", pageType.currentSysId),
      debugPair("sys_id table assumption", pageType.sysIdTableAssumption),
      debugPair("SCTASK fallback allowed", yesNo(pageType.sctaskFallbackAllowed)),
      debugPair("RITM page detected", yesNo(pageType.ritmPageDetected)),
      debugPair("related SCTASK lookup attempted", yesNo(pageType.relatedSctaskLookupAttempted)),
      "</tbody></table>",
      '<h4>Related SCTASK lookup</h4>',
      '<table><tbody>',
      debugPair("attempted", yesNo(relatedLookup.attempted)),
      debugPair("RITM sys_id", relatedLookup.ritmSysId),
      debugPair("API path", relatedLookup.apiPath),
      debugPair("HTTP status", relatedLookup.httpStatus),
      debugPair("content-type", relatedLookup.contentType),
      debugPair("response looked like JSON", yesNo(relatedLookup.responseLookedLikeJson)),
      debugPair("results count", relatedLookup.resultsCount),
      debugPair("desktop candidates count", relatedLookup.desktopCandidatesCount),
      debugPair("selected SCTASK number", relatedLookup.selectedSctaskNumber),
      debugPair("selected SCTASK sys_id", relatedLookup.selectedSctaskSysId),
      debugPair("error message", relatedLookup.errorMessage),
      "</tbody></table>",
      '<h4>Extraction pipeline</h4>',
      '<table><tbody>',
      debugPair("trigger", pipeline.trigger),
      debugPair("forceRefresh", yesNo(pipeline.forceRefresh)),
      debugPair("pipeline step used", pipeline.pipelineStepUsed),
      debugPair("bridgeLoaded", yesNo(pipeline.bridgeLoaded)),
      debugPair("bridge values present", yesNo(pipeline.bridgeValuesPresent)),
      debugPair("sc_task fallback attempted", yesNo(pipeline.scTaskFallbackAttempted)),
      debugPair("sc_task fallback accepted", yesNo(pipeline.scTaskFallbackAccepted)),
      debugPair("RITM lookup attempted", yesNo(pipeline.ritmLookupAttempted)),
      debugPair("final extraction completed", yesNo(pipeline.finalExtractionCompleted)),
      debugPair("reason if not completed", pipeline.reasonIfNotCompleted),
      "</tbody></table>",
      '<h4>Retry handler</h4>',
      '<table><tbody>',
      debugPair("retry clicked", yesNo(retry.retryClicked)),
      debugPair("retry bypassed readiness guard", yesNo(retry.bypassedReadinessGuard)),
      debugPair("old extraction aborted", yesNo(retry.oldExtractionAborted)),
      debugPair("task sys_id found", yesNo(retry.taskSysIdFound)),
      debugPair("task sys_id source", retry.taskSysIdSource),
      debugPair("task sys_id", retry.taskSysId),
      debugPair("sc_task fallback attempted from retry", yesNo(retry.scTaskFallbackAttemptedFromRetry)),
      debugPair("retry stopped by loading guard", yesNo(retry.retryStoppedByLoadingGuard)),
      debugPair("retry error reason", retry.retryErrorReason),
      "</tbody></table>",
      '<h4>Modal data binding</h4>',
      '<table><tbody>',
      debugPair("trigger", modalBinding.trigger),
      debugPair("final extraction completed", yesNo(modalBinding.finalExtractionCompleted)),
      debugPair("currentLabelData assigned", yesNo(modalBinding.currentLabelDataAssigned)),
      debugPair("modal mode before extraction", modalBinding.modalModeBeforeExtraction),
      debugPair("modal mode after extraction", modalBinding.modalModeAfterExtraction),
      debugPair("label rows rendered after final data", yesNo(modalBinding.labelRowsRenderedAfterFinalData)),
      debugPair("rendered SCTASK number", modalBinding.renderedSctaskNumber),
      debugPair("rendered user", modalBinding.renderedUser),
      debugPair("rendered model", modalBinding.renderedModel),
      debugPair("rendered serial", modalBinding.renderedSerial),
      debugPair("render source", modalBinding.renderSource),
      "</tbody></table>",
      '<h4>Direct classic page handling</h4>',
      '<table><tbody>',
      debugPair("page mode", directClassic.pageMode),
      debugPair("decoded target is sc_task.do", yesNo(directClassic.decodedTargetIsScTaskDo)),
      debugPair("direct classic page", yesNo(directClassic.directClassicPage)),
      debugPair("top frame is form frame", yesNo(directClassic.topFrameIsFormFrame)),
      debugPair("top g_form exists", yesNo(directClassic.topGFormExists)),
      debugPair("gsft_main required", yesNo(directClassic.gsftMainRequired)),
      debugPair("skipped gsft_main wait because direct classic page", yesNo(directClassic.skippedGsftMainWaitBecauseDirectClassic)),
      debugPair("task sys_id from URL", directClassic.taskSysIdFromUrl),
      debugPair("sc_task fallback available from decoded target sys_id", yesNo(directClassic.scTaskFallbackAvailableFromDecodedTargetSysId)),
      debugPair("sc_task fallback started immediately", yesNo(directClassic.scTaskFallbackStartedImmediately)),
      "</tbody></table>",
      '<h4>Navigation / stale data guard</h4>',
      '<table><tbody>',
      debugPair("current top SCTASK number", nav.expectedSctaskNumber),
      debugPair("current top task sys_id", nav.expectedTaskSysId),
      debugPair("latest requestId", nav.latestRequestId),
      debugPair("latest navigation timestamp", nav.latestNavigationTimestamp),
      debugPair("previous ticket context", formatTicketContext(nav.previousTicketContext)),
      debugPair("new ticket context", formatTicketContext(nav.newTicketContext)),
      debugPair("context updated before child validation", yesNo(nav.contextUpdatedBeforeChildValidation)),
      debugPair("stale expected context corrected", yesNo(nav.staleExpectedContextCorrected)),
      debugPair("context correction reason", nav.staleExpectedContextCorrectionReason),
      debugPair("selected frame SCTASK number", nav.selectedSctaskNumber),
      debugPair("selected frame task sys_id", nav.selectedTaskSysId),
      debugPair("selected frame matched current ticket", yesNo(nav.match)),
      debugPair("stale reports ignored", nav.ignoredCount),
      debugPair("ignored report reasons", nav.ignoredReasons.join("; ")),
      debugPair("raw child extraction reports received", nav.rawChildExtractionReports),
      debugPair("accepted child extraction reports", nav.acceptedChildExtractionReports),
      debugPair("accepted child report inserted into frameReports", yesNo(nav.acceptedChildInsertedIntoFrameReports)),
      debugPair("selected accepted child report", yesNo(nav.selectedAcceptedChildReport)),
      debugPair("accepted child selection reason", nav.selectedAcceptedChildReason),
      "</tbody></table>",
      '<table><thead><tr><th>Request ID</th><th>Report SCTASK</th><th>Report sys_id</th><th>Expected SCTASK</th><th>Expected sys_id</th><th>Accepted</th><th>Reason</th></tr></thead><tbody>',
      nav.childReportDecisions.map(function (row) {
        return "<tr><td>" + escapeHtml(row.requestId) + "</td><td>" + escapeHtml(row.reportSctask) + "</td><td>" + escapeHtml(row.reportTaskSysId) + "</td><td>" + escapeHtml(row.expectedSctask) + "</td><td>" + escapeHtml(row.expectedTaskSysId) + "</td><td>" + yesNo(row.accepted) + "</td><td>" + escapeHtml(row.reason) + "</td></tr>";
      }).join("") || '<tr><td colspan="7">No child extraction report decisions recorded.</td></tr>',
      "</tbody></table>",
      '<h4>Form data readiness</h4>',
      '<table><tbody>',
      debugPair("selected frame", readiness.selectedFrame),
      debugPair("selected frame URL", readiness.selectedFrameUrl),
      debugPair("g_form exists", yesNo(readiness.hasGForm)),
      debugPair("readiness retries attempted", readiness.retriesAttempted),
      debugPair("elapsed wait time", readiness.elapsedWaitMs),
      debugPair("number found", yesNo(readiness.numberFound)),
      debugPair("request_item display found", yesNo(readiness.requestItemDisplayFound)),
      debugPair("request_item sys_id found", yesNo(readiness.requestItemSysIdFound)),
      debugPair("assignment_group found", yesNo(readiness.assignmentGroupFound)),
      debugPair("requested_for found", yesNo(readiness.requestedForFound)),
      debugPair("requested_for sys_id found", yesNo(readiness.requestedForSysIdFound)),
      debugPair("readiness result", readiness.result),
      debugPair("final reason", readiness.finalReason),
      "</tbody></table>",
      '<h4>UI readiness / freeze guard</h4>',
      '<table><tbody>',
      debugPair("current UI state", ui.currentUiState),
      debugPair("serviceNowSpinnerVisible", yesNo(ui.serviceNowSpinnerVisible)),
      debugPair("gsft_mainReady", yesNo(ui.gsftMainReady)),
      debugPair("g_formReady", yesNo(ui.gFormReady)),
      debugPair("gFormRequiredFieldsReady", yesNo(ui.gFormRequiredFieldsReady)),
      debugPair("tableApiFallbackAttempted", yesNo(ui.tableApiFallbackAttempted)),
      debugPair("tableApiFallbackSucceeded", yesNo(ui.tableApiFallbackSucceeded)),
      debugPair("generateEnabledBecause", ui.generateEnabledBecause),
      debugPair("gsft_main document ready", yesNo(ui.frameDocumentReady)),
      debugPair("selected frame URL ready", yesNo(ui.selectedFrameUrlReady)),
      debugPair("minimum readiness met", yesNo(ui.minimumReady)),
      debugPair("can generate", yesNo(ui.canGenerate)),
      debugPair("loading elapsed ms", ui.loadingElapsedMs),
      debugPair("button instances found", ui.buttonInstancesFound),
      debugPair("legacy button instances found", ui.legacyButtonInstancesFound),
      debugPair("root instances found", ui.rootInstancesFound),
      debugPair("modal instances found", ui.modalInstancesFound),
      debugPair("buttonDisabled", yesNo(ui.buttonDisabled)),
      debugPair("clickIgnoredBecauseLoading", yesNo(ui.clickIgnoredBecauseLoading)),
      debugPair("clickIgnoredBecauseRequiredFieldsMissing", yesNo(ui.clickIgnoredBecauseRequiredFieldsMissing)),
      debugPair("extractionInProgress", yesNo(ui.extractionInProgress)),
      debugPair("last click timestamp", ui.lastClickTimestamp),
      debugPair("duplicate click ignored", yesNo(ui.duplicateClickIgnored)),
      debugPair("longTaskAvoidanceYields", ui.longTaskAvoidanceYields),
      debugPair("observer events debounced", ui.observerEventsDebounced),
      debugPair("modalOpenedAfterReady", yesNo(ui.modalOpenedAfterFieldsReady)),
      debugPair("blank modal prevented", yesNo(ui.blankModalPrevented)),
      debugPair("rootCreatedCount", ui.rootCreatedCount),
      debugPair("buttonCreatedCount", ui.buttonCreatedCount),
      debugPair("modalCreatedCount", ui.modalCreatedCount),
      debugPair("uiStateChangeCount", ui.uiStateChangeCount),
      debugPair("uiRenderCount", ui.uiRenderCount),
      debugPair("scheduledRenderCount", ui.scheduledRenderCount),
      debugPair("actualRenderCount", ui.actualRenderCount),
      debugPair("skippedRenderScheduleCount", ui.skippedRenderScheduleCount),
      debugPair("buttonStateNoOpSkippedCount", ui.buttonStateNoOpSkippedCount),
      debugPair("viewModelNoOpSkippedCount", ui.viewModelNoOpSkippedCount),
      debugPair("renderCoalescedCount", ui.renderCoalescedCount),
      debugPair("loadingRenderSuppressedCount", ui.loadingRenderSuppressedCount),
      debugPair("lastRenderDelayMs", ui.lastRenderDelayMs),
      debugPair("domWriteCount", ui.domWriteCount),
      debugPair("noOpDomWriteSkippedCount", ui.noOpDomWriteSkippedCount),
      debugPair("renderReasonsLastRun", ui.renderReasonsLastRun),
      debugPair("duplicateStateUpdateSkippedCount", ui.duplicateStateUpdateSkippedCount),
      debugPair("throttledUiUpdateCount", ui.throttledUiUpdateCount),
      debugPair("modalUnmountCount", ui.modalUnmountCount),
      debugPair("buttonUnmountCount", ui.buttonUnmountCount),
      "</tbody></table>",
      '<h4>API auth/session</h4>',
      '<table><tbody>',
      debugPair("shared fetch helper used", yesNo(apiAuthDebug.sharedFetchHelperUsed)),
      debugPair("token source for sc_task fallback", apiAuthDebug.scTaskTokenSource),
      debugPair("token source for RITM lookup", apiAuthDebug.ritmTokenSource),
      debugPair("same token reused", yesNo(apiAuthDebug.sameTokenReused)),
      debugPair("RITM first attempt status", apiAuthDebug.ritmFirstAttemptStatus),
      debugPair("RITM retry attempted", yesNo(apiAuthDebug.ritmRetryAttempted)),
      debugPair("RITM retry status", apiAuthDebug.ritmRetryStatus),
      debugPair("response looked like login HTML", yesNo(apiAuthDebug.responseLookedLikeLoginHtml)),
      debugPair("auth warning shown", yesNo(apiAuthDebug.authWarningShown)),
      debugPair("automatic sign-in/redirect attempted", yesNo(apiAuthDebug.automaticSignInRedirectAttempted)),
      "</tbody></table>",
      '<h4>sc_task Table API fallback</h4>',
      '<table><tbody>',
      debugPair("attempted", yesNo(fallback.attempted)),
      debugPair("trigger", fallback.trigger),
      debugPair("task sys_id", fallback.taskSysId),
      debugPair("API path", fallback.apiPath),
      debugPair("credentials include used", yesNo(fallback.credentialsIncludeUsed)),
      debugPair("X-UserToken found", yesNo(fallback.userTokenFound)),
      debugPair("X-UserToken source", fallback.userTokenSource),
      debugPair("HTTP status", fallback.httpStatus),
      debugPair("content-type", fallback.contentType),
      debugPair("response looked like JSON", yesNo(fallback.responseLookedLikeJson)),
      debugPair("number", fallback.number),
      debugPair("request_item display", fallback.requestItemDisplay),
      debugPair("request_item sys_id", fallback.requestItemSysId),
      debugPair("assignment_group display", fallback.assignmentGroupDisplay),
      debugPair("requested_for display", fallback.requestedForDisplay),
      debugPair("requested_for sys_id", fallback.requestedForSysId),
      debugPair("fallback accepted", yesNo(fallback.accepted)),
      debugPair("fallback accepted reason", fallback.acceptedReason),
      debugPair("requested_for source", fallback.requestedForSource),
      debugPair("fallback rejection reason", fallback.rejectionReason),
      debugPair("error message", fallback.errorMessage),
      "</tbody></table>",
      '<h4>Performance timing</h4>',
      '<table><tbody>',
      debugPair("timing run complete", yesNo(perf.active === false)),
      debugPair("frame selection ms", perf.frameSelectionMs),
      debugPair("g_form extraction ms", perf.gFormExtractionMs),
      debugPair("RITM lookup ms", perf.ritmLookupMs),
      debugPair("RITM lookup cached", yesNo(phaseCache.ritm)),
      debugPair("RITM variables cached", yesNo(phaseCache.ritmVariables)),
      debugPair("sys_user lookup ms", perf.sysUserLookupMs),
      debugPair("sys_user cached", yesNo(phaseCache.user)),
      debugPair("reference resolution ms", perf.referenceResolutionMs),
      debugPair("model/reference cached", yesNo(phaseCache.reference)),
      debugPair("negative lookup cached", yesNo(phaseCache.negative)),
      debugPair("QR render ms", perf.qrRenderMs),
      debugPair("modal render ms", perf.modalRenderMs),
      debugPair("total extraction ms", perf.totalExtractionMs),
      debugPair("cache hits", perf.cacheHits),
      debugPair("cache misses", perf.cacheMisses),
      debugPair("cache hit keys", (perf.cacheHitKeys || []).join(", ")),
      debugPair("cache miss keys", (perf.cacheMissKeys || []).join(", ")),
      debugPair("API calls made", perf.apiCallsMade),
      debugPair("API calls skipped by cache", perf.apiCallsSkippedByCache),
      "</tbody></table>",
      '<h4>Performance smooth mode</h4>',
      '<table><tbody>',
      debugPair("smoothMode enabled", yesNo(smooth.smoothModeEnabled)),
      debugPair("idle observers active count", smooth.idleObserversActiveCount),
      debugPair("readiness timers active count", smooth.readinessTimersActiveCount),
      debugPair("mutation observers active count", smooth.mutationObserversActiveCount),
      debugPair("frame scans count", smooth.frameScansCount),
      debugPair("g_form polls count", smooth.gFormPollsCount),
      debugPair("old frame reports cleared on navigation", yesNo(smooth.oldFrameReportsClearedOnNavigation)),
      debugPair("duplicate child reports skipped count", smooth.duplicateChildReportsSkippedCount),
      debugPair("historical child reports retained count", smooth.historicalChildReportsRetainedCount),
      debugPair("frame scans stopped after fallback", yesNo(smooth.frameScansStoppedAfterFallback)),
      debugPair("g_form polls stopped after fallback", yesNo(smooth.gFormPollsStoppedAfterFallback)),
      debugPair("current-ticket child reports count", smooth.currentTicketChildReportsCount),
      debugPair("old-ticket child reports count", smooth.oldTicketChildReportsCount),
      debugPair("debug verbose mode", yesNo(smooth.debugVerboseMode)),
      debugPair("debug text built during extraction", yesNo(smooth.debugTextBuiltDuringExtraction)),
      debugPair("cleanup completed", yesNo(smooth.cleanupCompleted)),
      debugPair("active timers after extraction", smooth.activeTimersAfterExtraction),
      debugPair("active observers after extraction", smooth.activeObserversAfterExtraction),
      debugPair("fallback started immediately", yesNo(smooth.fallbackStartedImmediately)),
      debugPair("fallback delayed by ms", smooth.fallbackDelayedByMs),
      debugPair("time to first modal update", smooth.timeToFirstModalUpdateMs),
      debugPair("time to final label", smooth.timeToFinalLabelMs),
      "</tbody></table>",
      '<h4>Frame BOOT reports</h4>',
      '<table><thead><tr><th>Frame URL</th><th>isTop</th><th>window.name</th><th>Title</th><th>Has parent</th><th>g_form at boot</th><th>Continuing</th><th>Exiting</th></tr></thead><tbody>',
      bootRows.map(function (boot) {
        return "<tr><td>" + escapeHtml(boot.frameUrl) + "</td><td>" + yesNo(boot.isTop) + "</td><td>" + escapeHtml(boot.windowName) + "</td><td>" + escapeHtml(boot.documentTitle) + "</td><td>" + yesNo(boot.hasParent) + "</td><td>" + yesNo(boot.hasGFormAtBoot) + "</td><td>" + escapeHtml(boot.reasonForContinuing) + "</td><td>" + escapeHtml(boot.reasonForExiting) + "</td></tr>";
      }).join("") || '<tr><td colspan="8">No BOOT reports received.</td></tr>',
      "</tbody></table>",
      '<h4>Frame reports received</h4>',
      '<table><thead><tr><th>Frame URL</th><th>isTop</th><th>window.name</th><th>Extraction report</th><th>hasGForm</th><th>score</th><th>SCTASK</th><th>Request item</th><th>Assignment group</th><th>Selected</th></tr></thead><tbody>',
      reports.map(function (report) {
        var isSelected = selected.frameId === report.frameId;
        return "<tr><td>" + escapeHtml(report.frameUrl) + "</td><td>" + yesNo(report.isTop) + "</td><td>" + escapeHtml(report.windowName) + "</td><td>" + yesNo(report.extractionReport) + "</td><td>" + yesNo(report.hasGForm) + "</td><td>" + escapeHtml(report.score) + "</td><td>" + yesNo(report.ticketFound) + "</td><td>" + yesNo(fieldValue(report.fields, "ritmSysId") || fieldValue(report.fields, "ritmNumber")) + "</td><td>" + yesNo(fieldValue(report.fields, "assignmentGroup")) + "</td><td>" + yesNo(isSelected) + "</td></tr>";
      }).join("") || '<tr><td colspan="10">No frame reports received yet.</td></tr>',
      "</tbody></table>",
      '<h4>Selected extraction frame</h4>',
      '<table><tbody>',
      debugPair("selected frame URL", selected.frameUrl),
      debugPair("isTop", yesNo(selected.isTop)),
      debugPair("window.name", selected.windowName),
      debugPair("g_form exists", yesNo(selected.hasGForm)),
      debugPair("bridge loaded", yesNo(selected.bridgeLoaded)),
      debugPair("selected frame score", selected.score),
      debugPair("reason selected", selected.selectionReason),
      "</tbody></table>",
      '<h4>Selection diagnostics</h4>',
      '<table><tbody>',
      debugPair("SN_DESKTOP_LABEL_REQUEST_EXTRACTION sent", yesNo(selectionDiagnostics.requestExtractionSent)),
      debugPair("child BOOT received", yesNo(selectionDiagnostics.childBootReceived)),
      debugPair("top received raw child extraction report", yesNo(selectionDiagnostics.topRawChildExtractionReportReceived)),
      debugPair("top accepted child extraction report", yesNo(selectionDiagnostics.topAcceptedChildExtractionReport)),
      debugPair("accepted child inserted into frameReports", yesNo(selectionDiagnostics.acceptedChildInsertedIntoFrameReports)),
      debugPair("selected accepted child report", yesNo(selectionDiagnostics.selectedAcceptedChildReport)),
      debugPair("selected accepted child reason", selectionDiagnostics.selectedAcceptedChildReason),
      debugPair("child extraction rejection reason", selectionDiagnostics.childExtractionRejectReason),
      debugPair("extraction report wait time", selectionDiagnostics.extractionReportWaitMs),
      debugPair("child accepted/rejected", selectionDiagnostics.childDecision),
      debugPair("child received request extraction", yesNo(selectionDiagnostics.childReceivedRequestExtraction)),
      debugPair("child extraction attempted", yesNo(selectionDiagnostics.childExtractionAttempted)),
      debugPair("child extraction error", selectionDiagnostics.childExtractionError),
      debugPair("child extraction fields count", selectionDiagnostics.childExtractionFieldsCount),
      debugPair("child extraction report sent", yesNo(selectionDiagnostics.childExtractionReportSent)),
      debugPair("top received child extraction report", yesNo(selectionDiagnostics.topReceivedChildExtractionReport)),
      debugPair("child BOOT frame URL", selectionDiagnostics.childBootFrameUrl),
      debugPair("why top frame was not selected", selectionDiagnostics.topFrameDecision),
      "</tbody></table>",
      '<h4>g_form bridge results</h4>',
      '<table><tbody>',
      debugPair("bridge loaded", yesNo(selected.bridgeLoaded)),
      debugPair("g_form exists", yesNo(selected.hasGForm)),
      "</tbody></table>",
      '<table><thead><tr><th>Field</th><th>Candidate</th><th>Field exists</th><th>Method</th><th>Raw value</th><th>Status</th><th>Reason</th></tr></thead><tbody>',
      bridgeRows.map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.candidate || "") + "</td><td>" + yesNo(row.fieldExists) + "</td><td>" + escapeHtml(row.method || "") + "</td><td>" + escapeHtml(row.rawValue || row.value || "") + "</td><td>" + escapeHtml(row.status || "") + "</td><td>" + escapeHtml(row.reason || "") + "</td></tr>";
      }).join("") || '<tr><td colspan="7">No g_form bridge values reported for the selected frame.</td></tr>',
      "</tbody></table>",
      '<h4>RITM lookup</h4>',
      '<table><tbody>',
      debugPair("RITM display number", ritmLookup.ritmNumber),
      debugPair("RITM sys_id", ritmLookup.ritmSysId),
      debugPair("RITM API URL path", ritmLookup.apiPath),
      debugPair("RITM fetch started", ritmLookup.fetchStartedAt),
      debugPair("RITM response received", ritmLookup.responseReceivedAt),
      debugPair("RITM timing source", ritmLookup.fetchTimingSource),
      debugPair("blocked by previous wait", yesNo(ritmLookup.blockedByPreviousWait)),
      debugPair("browser main thread blocked", ritmLookup.browserMainThreadBlocked),
      debugPair("credentials: include used", yesNo(ritmLookup.credentialsIncludeUsed)),
      debugPair("X-UserToken found", yesNo(ritmLookup.userTokenFound)),
      debugPair("X-UserToken source", ritmLookup.userTokenSource),
      debugPair("fetch succeeded", yesNo(ritmLookup.succeeded)),
      debugPair("HTTP status", ritmLookup.httpStatus),
      debugPair("response content-type", ritmLookup.responseContentType),
      debugPair("response URL", ritmLookup.responseUrl),
      debugPair("response looked like JSON", yesNo(ritmLookup.responseLookedLikeJson)),
      debugPair("response looked like login HTML", yesNo(ritmLookup.responseLookedLikeLoginHtml)),
      debugPair("catalog item display value", ritmLookup.catalogItem),
      debugPair("short_description", ritmLookup.shortDescription),
      debugPair("description found", yesNo(ritmLookup.descriptionFound)),
      debugPair("variables found count", ritmLookup.variablesFoundCount),
      debugPair("error message", ritmLookup.errorMessage),
      "</tbody></table>",
      '<h4>RITM variables found</h4>',
      '<table><thead><tr><th>Label</th><th>Value</th></tr></thead><tbody>',
      ((ritmLookup && ritmLookup.variables) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.value) + "</td></tr>";
      }).join("") || '<tr><td colspan="2">No RITM variables found.</td></tr>',
      "</tbody></table>",
      '<h4>OS decision</h4>',
      '<table><tbody>',
      debugPair("Select Operating System raw/display", [osDecision.selectOperatingSystemRaw, osDecision.selectOperatingSystemDisplay].filter(Boolean).join(" / ")),
      debugPair("OS Needed raw/display", [osDecision.osNeededRaw, osDecision.osNeededDisplay].filter(Boolean).join(" / ")),
      debugPair("numeric OS choice lookup attempted", yesNo(osDecision.numericOsChoiceLookupAttempted)),
      debugPair("numeric OS choice lookup table/status", osDecision.numericOsChoiceLookupTableStatus),
      debugPair("final OS", osDecision.finalOs),
      debugPair("reason", osDecision.reason),
      "</tbody></table>",
      '<table><thead><tr><th>Candidate</th><th>Raw</th><th>Display</th><th>Resolved</th><th>Status</th><th>Reason</th></tr></thead><tbody>',
      ((osDecision && osDecision.candidates) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.rawValue) + "</td><td>" + escapeHtml(row.displayValue) + "</td><td>" + escapeHtml(row.resolvedValue) + "</td><td>" + escapeHtml(row.status) + "</td><td>" + escapeHtml(row.reason) + "</td></tr>";
      }).join("") || '<tr><td colspan="6">No OS candidates found.</td></tr>',
      "</tbody></table>",
      '<h4>Resolved references</h4>',
      '<table><thead><tr><th>Source variable label</th><th>Raw sys_id</th><th>Table attempted</th><th>HTTP status</th><th>Resolved display value</th><th>Resolved serial number</th><th>Accepted</th><th>Reason</th></tr></thead><tbody>',
      ((ritmLookup && ritmLookup.resolvedReferences) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.rawSysId) + "</td><td>" + escapeHtml(row.table) + "</td><td>" + escapeHtml(row.httpStatus) + "</td><td>" + escapeHtml(row.resolvedModel || row.resolvedDisplayValue) + "</td><td>" + escapeHtml(row.resolvedSerialNumber) + "</td><td>" + yesNo(row.accepted) + "</td><td>" + escapeHtml(row.reason) + "</td></tr>";
      }).join("") || '<tr><td colspan="8">No references resolved.</td></tr>',
      "</tbody></table>",
      '<h4>Model selection decision</h4>',
      '<table><thead><tr><th>Candidate</th><th>Value</th><th>Priority</th><th>Status</th><th>Reason</th></tr></thead><tbody>',
      ((modelDecision && modelDecision.candidates) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.sourceLabel) + "</td><td>" + escapeHtml(row.value) + "</td><td>" + escapeHtml(row.priority) + "</td><td>" + escapeHtml(row.status) + "</td><td>" + escapeHtml(row.reason) + "</td></tr>";
      }).join("") || '<tr><td colspan="5">No model decision recorded.</td></tr>',
      "</tbody></table>",
      '<table><tbody>' + debugPair("final model", modelDecision.finalModel) + debugPair("reason", modelDecision.reason) + "</tbody></table>",
      '<h4>Delivery/location decision</h4>',
      '<table><tbody>',
      debugPair("raw Select Delivery Method value", deliveryDecision.rawValue),
      debugPair("normalized delivery type", deliveryDecision.normalizedValue),
      debugPair("raw Building value", deliveryDecision.rawBuildingValue),
      debugPair("building resolution table/status", [deliveryDecision.buildingResolutionTable, deliveryDecision.buildingResolutionStatus].filter(Boolean).join(" / ")),
      debugPair("resolved building display", deliveryDecision.resolvedBuildingDisplay),
      debugPair("final building display", deliveryDecision.finalBuildingDisplay),
      debugPair("resolved cube display", deliveryDecision.resolvedCubeDisplay),
      debugPair("final cube line", deliveryDecision.finalCubeLine),
      debugPair("final delivery label line", deliveryDecision.finalLabelValue),
      "</tbody></table>",
      '<table><thead><tr><th>Candidate</th><th>Value</th><th>Normalized</th><th>Priority</th><th>Status</th><th>Reason</th></tr></thead><tbody>',
      ((deliveryDecision && deliveryDecision.candidates) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.value) + "</td><td>" + escapeHtml(row.normalizedValue) + "</td><td>" + escapeHtml(row.priority) + "</td><td>" + escapeHtml(row.status) + "</td><td>" + escapeHtml(row.reason) + "</td></tr>";
      }).join("") || '<tr><td colspan="6">No delivery candidates found.</td></tr>',
      "</tbody></table>",
      '<h4>Onsite location resolution</h4>',
      '<table><tbody>',
      debugPair("delivery type", ((deliveryDecision.onsiteLocationResolution || {}).deliveryType || "")),
      debugPair("resolved building", ((deliveryDecision.onsiteLocationResolution || {}).resolvedBuilding || "")),
      debugPair("final delivery line", ((deliveryDecision.onsiteLocationResolution || {}).finalDeliveryLine || "")),
      debugPair("resolved cube", ((deliveryDecision.onsiteLocationResolution || {}).resolvedCube || "")),
      debugPair("final cube line", ((deliveryDecision.onsiteLocationResolution || {}).finalCubeLine || "")),
      debugPair("sys_user onboarding lookup attempted", yesNo((deliveryDecision.onsiteLocationResolution || {}).sysUserOnboardingLookupAttempted)),
      debugPair("user-onboarding cache hit", yesNo((deliveryDecision.onsiteLocationResolution || {}).userOnboardingCacheHit)),
      debugPair("u_onboarding_location raw value", ((deliveryDecision.onsiteLocationResolution || {}).uOnboardingLocationRaw || "")),
      debugPair("parsed onsite fallback city/site", ((deliveryDecision.onsiteLocationResolution || {}).parsedOnsiteFallback || "")),
      debugPair("onsite fallback source", ((deliveryDecision.onsiteLocationResolution || {}).onsiteFallbackSource || "none")),
      debugPair("onsite fallback accepted", yesNo((deliveryDecision.onsiteLocationResolution || {}).onsiteFallbackAccepted)),
      debugPair("onsite fallback reason", ((deliveryDecision.onsiteLocationResolution || {}).onsiteFallbackReason || "")),
      "</tbody></table>",
      '<table><thead><tr><th>Candidate</th><th>Raw value</th><th>Raw sys_id</th><th>Tables attempted</th><th>HTTP statuses</th><th>Resolved display</th></tr></thead><tbody>',
      (((deliveryDecision.onsiteLocationResolution || {}).candidates) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.rawValue) + "</td><td>" + escapeHtml(row.rawSysId) + "</td><td>" + escapeHtml(row.tablesAttempted) + "</td><td>" + escapeHtml(row.httpStatuses) + "</td><td>" + escapeHtml(row.resolvedDisplay) + "</td></tr>";
      }).join("") || '<tr><td colspan="6">No onsite location candidates found.</td></tr>',
      "</tbody></table>",
      '<h4>Remote delivery short-circuit</h4>',
      '<table><tbody>',
      debugPair("delivery type detected", remoteShortCircuit.deliveryTypeDetected),
      debugPair("remote detected", yesNo(remoteShortCircuit.remoteDetected)),
      debugPair("location/building lookups skipped", yesNo(remoteShortCircuit.locationBuildingLookupsSkipped)),
      debugPair("cube lookup skipped", yesNo(remoteShortCircuit.cubeLookupSkipped)),
      debugPair("final delivery line", remoteShortCircuit.finalDeliveryLine),
      "</tbody></table>",
      '<h4>Deployment type decision</h4>',
      '<table><thead><tr><th>Candidate</th><th>Value</th><th>Normalized</th><th>Priority</th><th>Status</th><th>Reason</th></tr></thead><tbody>',
      ((deploymentDecision && deploymentDecision.candidates) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.value) + "</td><td>" + escapeHtml(row.normalizedValue) + "</td><td>" + escapeHtml(row.priority) + "</td><td>" + escapeHtml(row.status) + "</td><td>" + escapeHtml(row.reason) + "</td></tr>";
      }).join("") || '<tr><td colspan="6">No deployment decision recorded.</td></tr>',
      "</tbody></table>",
      '<table><tbody>' + debugPair("final deployment type", deploymentDecision.finalDeploymentType) + debugPair("reason", deploymentDecision.reason) + "</tbody></table>",
      '<h4>User label format</h4>',
      '<table><tbody>',
      debugPair("full name", fieldValue(state.fields, "userFullName")),
      debugPair("username", fieldValue(state.fields, "username")),
      debugPair("rendered format", "Name line + User: username line"),
      "</tbody></table>",
      '<h4>Date selection decision</h4>',
      '<table><tbody>',
      debugPair("raw start date", dateDecision.rawStartDate),
      debugPair("parsed start date", dateDecision.parsedStartDate),
      debugPair("current local date", dateDecision.currentLocalDate),
      debugPair("chosen label date", dateDecision.chosenLabelDate),
      debugPair("reason", dateDecision.reason),
      "</tbody></table>",
      '<h4>Employee Start Date lookup</h4>',
      '<table><tbody>',
      debugPair("requested_for sys_id", employeeLookup.requestedForSysId),
      debugPair("accepted employeeStartDate", employeeLookup.acceptedRawStartDate),
      debugPair("final label date", dateDecision.chosenLabelDate),
      "</tbody></table>",
      '<table><thead><tr><th>Source/table</th><th>HTTP status</th><th>OK</th></tr></thead><tbody>',
      ((employeeLookup && employeeLookup.attempts) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.source) + "</td><td>" + escapeHtml(row.httpStatus) + "</td><td>" + yesNo(row.ok) + "</td></tr>";
      }).join("") || '<tr><td colspan="3">No employee/profile lookups attempted.</td></tr>',
      "</tbody></table>",
      '<table><thead><tr><th>Source</th><th>Field</th><th>Raw candidate</th><th>Accepted</th><th>Reason</th></tr></thead><tbody>',
      ((employeeLookup && employeeLookup.candidates) || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.source) + "</td><td>" + escapeHtml(row.field) + "</td><td>" + escapeHtml(row.rawValue) + "</td><td>" + yesNo(row.accepted) + "</td><td>" + escapeHtml(row.reason) + "</td></tr>";
      }).join("") || '<tr><td colspan="5">No employee start date candidates found.</td></tr>',
      "</tbody></table>",
      '<h4>Start Date search</h4>',
      '<table><thead><tr><th>Frame</th><th>label found</th><th>nearby candidates</th><th>accepted raw start date</th></tr></thead><tbody>',
      startSearches.map(function (row) {
        return "<tr><td>" + escapeHtml((row.isTop ? "top frame: " : "iframe: ") + (row.frameUrl || "")) + "</td><td>" + yesNo(row.labelFound) + "</td><td>" + escapeHtml((row.nearbyCandidates || []).join(", ")) + "</td><td>" + escapeHtml(row.acceptedRawStartDate || "") + "</td></tr>";
      }).join("") || '<tr><td colspan="4">No frames checked.</td></tr>',
      "</tbody></table>",
      '<h4>Catalog variables found</h4>',
      '<table><thead><tr><th>Label</th><th>Value</th></tr></thead><tbody>',
      catalogVariables.map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.value) + "</td></tr>";
      }).join("") || '<tr><td colspan="2">No catalog variables found in the selected frame.</td></tr>',
      "</tbody></table>",
      '<h4>Visible ServiceNow label scan</h4>',
      '<table><thead><tr><th>Label</th><th>Value</th></tr></thead><tbody>',
      scan.map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.value) + "</td></tr>";
      }).join("") || '<tr><td colspan="2">No label/value pairs found in the selected frame.</td></tr>',
      "</tbody></table>",
      '<h4>Rejected candidate values</h4>',
      '<table><thead><tr><th>Field</th><th>Candidate value</th><th>Reason rejected</th><th>Source</th></tr></thead><tbody>',
      rejections.map(function (row) {
        return "<tr><td>" + escapeHtml(row.field) + "</td><td>" + escapeHtml(row.value) + "</td><td>" + escapeHtml(row.reason) + "</td><td>" + escapeHtml(row.source + (row.detail ? " - " + row.detail : "")) + "</td></tr>";
      }).join("") || '<tr><td colspan="4">No rejected candidate values.</td></tr>',
      "</tbody></table>",
      '<h4>Extracted fields</h4>',
      '<table><thead><tr><th>Field</th><th>Value</th><th>Source</th><th>Detail</th></tr></thead><tbody>',
      (selected.debugRows || []).map(function (row) {
        return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(row.value) + "</td><td>" + escapeHtml(row.source) + "</td><td>" + escapeHtml(row.detail) + "</td></tr>";
      }).join(""),
      "</tbody></table>"
    ].join("");
  }

  function bindPanelEvents(panel) {
    if (panel.dataset.sdlgEventsBound) {
      return;
    }
    panel.dataset.sdlgEventsBound = "true";
    panel.addEventListener("input", updateLabelFromForm);
    panel.addEventListener("change", updateLabelFromForm);
    panel.addEventListener("click", function (event) {
      var actionButton = event.target.closest("[data-sdlg-action]");
      if (!actionButton) {
        return;
      }
      var action = actionButton.getAttribute("data-sdlg-action");
      if (action === "close") {
        closePanel();
      } else if (action === "preview") {
        updateLabelFromForm();
      } else if (action === "print") {
        updateLabelFromForm();
        var serialValue = getFormValue("serialNumber");
        var serialValidation = validateFieldValue("serialNumber", serialValue);
        if (!serialValue || !serialValidation.valid) {
          showToast(serialValue ? "Enter a valid serial number before printing." : "Enter a serial number before printing the QR code.", true);
          document.getElementById(APP_ID + "-field-serialNumber").focus();
          return;
        }
        window.print();
      } else if (action === "copy") {
        copyLabelText();
      } else if (action === "qr") {
        updateQr();
      } else if (action === "debug") {
        var debug = document.getElementById(APP_ID + "-debug");
        if (debug && !lastDebugRenderedForState) {
          updateDebugPanel(currentLabelData || currentState || makeStateFromReport(selectedReport || collectFrameReport()));
        }
        if (debug) {
          debug.hidden = !debug.hidden;
        }
      } else if (action === "refresh-data") {
        refreshDataPanel();
      } else if (action === "find-related-sctask") {
        findRelatedSctask();
      } else if (action === "retry-iframe") {
        retryIframeDetection();
      } else if (action === "refresh-debug") {
        refreshDebugPanel();
      } else if (action === "copy-debug") {
        copyDebugReport();
      } else if (action === "download-debug") {
        downloadDebugReport();
      } else if (action === "open-ritm") {
        openRitmInNewTab();
      }
    });
  }

  function openRitmInNewTab() {
    var state = currentState || makeStateFromReport(selectedReport || collectFrameReport());
    var fields = state.fields || {};
    var ritmSysId = cleanValue(fieldValue(fields, "ritmSysId") || (state.selectedReport && state.selectedReport.ritmLookup && state.selectedReport.ritmLookup.ritmSysId));
    if (!ritmSysId || isRitmNumber(ritmSysId)) {
      showToast("RITM sys_id is not available yet. Click Refresh Debug and try again.", true);
      return;
    }
    window.open("/sc_req_item.do?sys_id=" + encodeURIComponent(ritmSysId), "_blank", "noopener");
  }

  function refreshDebugPanel() {
    collectBestState().then(function (state) {
      currentState = state;
      updateDebugPanel(state);
      var debug = document.getElementById(APP_ID + "-debug");
      if (debug) {
        debug.hidden = false;
      }
      showToast("Debug report refreshed.");
    }).catch(function () {
      if ((ticketContext || buildTicketContext()).pageType === "sc_req_item") {
        showRitmPageMessage("Open a Catalog Task/SCTASK to generate a desktop label. This page is a RITM.");
      }
    });
  }

  function refreshDataPanel() {
    retryHandlerDebug = makeEmptyRetryHandlerDebug();
    retryHandlerDebug.retryClicked = true;
    retryHandlerDebug.bypassedReadinessGuard = true;
    var task = findCurrentTaskSysIdForRetry();
    retryHandlerDebug.taskSysIdFound = !!task.sysId;
    retryHandlerDebug.taskSysIdSource = task.source || "";
    retryHandlerDebug.taskSysId = task.sysId || "";
    retryHandlerDebug.oldExtractionAborted = abortCurrentExtractionForRetry();
    tableApiFallbackAttempted = false;
    tableApiFallbackSucceeded = false;
    tableApiFallbackInProgress = false;
    if (ticketContext && ticketContext.pageType === "sc_req_item") {
      retryHandlerDebug.retryStoppedByLoadingGuard = false;
      retryHandlerDebug.retryErrorReason = "current page is a RITM; sc_task fallback is not allowed for this sys_id";
      showRitmPageMessage("Open a Catalog Task/SCTASK to generate a desktop label. This page is a RITM.");
      return;
    }
    if (!task.sysId && !(bridgeReport && bridgeReport.hasGForm)) {
      retryHandlerDebug.retryStoppedByLoadingGuard = true;
      retryHandlerDebug.retryErrorReason = "no current SCTASK sys_id or g_form was available for retry";
      clickIgnoredBecauseLoading = true;
      clickIgnoredBecauseRequiredFieldsMissing = true;
      setUiState("error");
      renderStatusPanel("error", "Could not generate label: Still loading SCTASK data", currentState);
      updateGenerateButtonText();
      return;
    }
    if (task.sysId && ticketContext) {
      ticketContext.expectedTaskSysId = task.sysId;
    }
    setUiState("extracting");
    renderInlineStatus("Retrying with ServiceNow API...");
    renderStatusPanel("loading", "Retrying with ServiceNow API...", currentState);
    runExtractionFromUi("Refresh Data", true, { bypassReadinessGuard: true });
  }

  function findRelatedSctask() {
    ticketContext = reconcileTicketContext(buildTicketContext(), ticketContext, "Find related SCTASK clicked");
    var ritmSysId = ticketContext.expectedRitmSysId || parseRitmSysIdFromUrl(location.href);
    relatedSctaskLookupDebug = makeEmptyRelatedSctaskLookupDebug();
    relatedSctaskLookupDebug.attempted = true;
    relatedSctaskLookupDebug.ritmSysId = ritmSysId || "";
    if (!ritmSysId) {
      relatedSctaskLookupDebug.errorMessage = "Current RITM sys_id was not available.";
      showRitmPageMessage("No related SCTASK found for this RITM.");
      return;
    }
    var query = "request_item=" + ritmSysId;
    var fields = "number,sys_id,short_description,assignment_group,state,u_task_requested_for,request_item";
    var apiPath = "/api/now/table/sc_task?sysparm_display_value=all&sysparm_query=" + encodeURIComponent(query) + "&sysparm_fields=" + encodeURIComponent(fields);
    relatedSctaskLookupDebug.apiPath = apiPath;
    setUiState("extracting");
    renderStatusPanel("loading", "Finding related SCTASK...", currentState || makeRitmPageState());
    serviceNowJsonFetch(apiPath, bestTokenReport(), 3000, "related-sctask:" + ritmSysId).then(function (result) {
      relatedSctaskLookupDebug.httpStatus = result.status || "";
      relatedSctaskLookupDebug.contentType = result.contentType || "";
      relatedSctaskLookupDebug.responseLookedLikeJson = !!result.lookedLikeJson;
      if (!result.ok || !Array.isArray(result.result)) {
        relatedSctaskLookupDebug.errorMessage = result.error || "Related SCTASK lookup did not return a list.";
        showRitmPageMessage("No related SCTASK found for this RITM.");
        return;
      }
      var rows = result.result;
      relatedSctaskLookupDebug.resultsCount = rows.length;
      var desktopRows = rows.filter(function (row) {
        return /desktop|setup|deployment/i.test([
          apiDisplay(row, "number"),
          apiDisplay(row, "short_description"),
          apiDisplay(row, "assignment_group")
        ].join(" "));
      });
      relatedSctaskLookupDebug.desktopCandidatesCount = desktopRows.length;
      if (desktopRows.length === 1) {
        var row = desktopRows[0];
        var taskSysId = apiRaw(row, "sys_id");
        relatedSctaskLookupDebug.selectedSctaskNumber = apiDisplay(row, "number");
        relatedSctaskLookupDebug.selectedSctaskSysId = taskSysId;
        extractRelatedSctask(taskSysId, relatedSctaskLookupDebug.selectedSctaskNumber);
        return;
      }
      if (desktopRows.length > 1) {
        renderRelatedSctaskPicker(desktopRows);
        return;
      }
      showRitmPageMessage("No related SCTASK found for this RITM.");
    }).catch(function (err) {
      relatedSctaskLookupDebug.errorMessage = err && err.message ? err.message : String(err);
      showRitmPageMessage("No related SCTASK found for this RITM.");
    }).finally(function () {
      extractionInProgress = false;
      updateGenerateButtonText();
    });
  }

  function extractRelatedSctask(taskSysId, taskNumber) {
    if (!isSysId(taskSysId)) {
      showRitmPageMessage("No related SCTASK found for this RITM.");
      return;
    }
    extractionInProgress = true;
    currentPerf = newPerf();
    apiAuthDebug = makeEmptyApiAuthDebug();
    extractionPipelineDebug = makeEmptyExtractionPipelineDebug();
    extractionPipelineDebug.trigger = "Find related SCTASK";
    extractionPipelineDebug.forceRefresh = true;
    extractionPipelineDebug.pipelineStepUsed = "related SCTASK sc_task fallback";
    extractionPipelineDebug.scTaskFallbackAttempted = true;
    latestRequestId = makeRequestId();
    ticketContext = {
      topUrl: "/sc_task.do?sys_id=" + taskSysId,
      topDocumentTitle: taskNumber || "",
      expectedSctaskNumber: taskNumber || "",
      expectedTaskSysId: taskSysId,
      expectedRitmSysId: "",
      pageType: "sc_task",
      currentSysId: taskSysId,
      topPathname: "/sc_task.do",
      decodedTargetPathname: "/sc_task.do",
      createdAt: new Date().toISOString()
    };
    activeExtractionRequest = {
      requestId: latestRequestId,
      expectedSctaskNumber: taskNumber || "",
      expectedTaskSysId: taskSysId,
      topUrl: ticketContext.topUrl,
      navigationTimestamp: latestNavigationAt,
      requestedAt: Date.now()
    };
    renderStatusPanel("loading", "Reading related SCTASK...", currentState || makeRitmPageState());
    fetchScTaskFallback(taskSysId, "Find related SCTASK").then(function (report) {
      if (!report) {
        throw new Error(fallbackErrorSummary());
      }
      selectedReport = report;
      return enrichStateWithRitm(makeStateFromReport(report));
    }).then(function (state) {
      extractionPipelineDebug.ritmLookupAttempted = !!(state.selectedReport && state.selectedReport.ritmLookup && state.selectedReport.ritmLookup.attempted);
      extractionPipelineDebug.finalExtractionCompleted = stateReadyForPreview(state);
      state.extractionPipeline = cloneObject(extractionPipelineDebug);
      currentPerf.active = false;
      state.performance = currentPerf;
      renderCompletedLabel(state, "Find related SCTASK");
    }).catch(function (err) {
      setUiState("error");
      renderStatusPanel("error", "Could not read related SCTASK: " + (err && err.message ? err.message : String(err)), currentState || makeRitmPageState());
    }).finally(function () {
      extractionInProgress = false;
      updateGenerateButtonText();
    });
  }

  function renderRelatedSctaskPicker(rows) {
    var panel = ensureModal();
    panel.dataset.sdlgMode = "related-sctask-picker";
    panel.innerHTML = [
      '<div class="sdlg-panel-shell sdlg-status-shell" role="dialog" aria-label="Desktop label generator">',
      '<div class="sdlg-panel-header">',
      '<div><strong>Desktop Label</strong><span class="sdlg-status-subtitle">Related SCTASKs</span></div>',
      '<button type="button" class="sdlg-icon-button" data-sdlg-action="close" aria-label="Close">x</button>',
      "</div>",
      '<div class="sdlg-panel-body sdlg-status-body">',
      '<div class="sdlg-debug-placeholder sdlg-status-message">Multiple related SCTASKs were found. Open the correct catalog task, then generate the label there.</div>',
      '<table><thead><tr><th>Number</th><th>Short description</th><th>State</th><th>Assignment group</th></tr></thead><tbody>',
      rows.map(function (row) {
        var sysId = apiRaw(row, "sys_id");
        return "<tr><td><a href='/sc_task.do?sys_id=" + encodeURIComponent(sysId) + "'>" + escapeHtml(apiDisplay(row, "number")) + "</a></td><td>" + escapeHtml(apiDisplay(row, "short_description")) + "</td><td>" + escapeHtml(apiDisplay(row, "state")) + "</td><td>" + escapeHtml(apiDisplay(row, "assignment_group")) + "</td></tr>";
      }).join(""),
      "</tbody></table>",
      '<div class="sdlg-actions"><button type="button" data-sdlg-action="close">Close</button><button type="button" data-sdlg-action="debug">Toggle Debug</button></div>',
      '<div id="sdlg-debug" class="sdlg-debug" hidden><div class="sdlg-debug-placeholder">Debug report is built when requested.</div></div>',
      "</div>",
      "</div>"
    ].join("");
  }

  function retryIframeDetection() {
    var readiness = getUiReadiness();
    if (!readiness.minimumReady) {
      clickIgnoredBecauseLoading = true;
      clickIgnoredBecauseRequiredFieldsMissing = !readiness.gFormRequiredFieldsReady && !readiness.tableApiFallbackSucceeded;
      if (readiness.loadingTimedOut) {
        readinessPollingStartedAt = Date.now();
        loadingGuardStartedAt = Date.now();
        loadingTimedOut = false;
        tableApiFallbackAttempted = false;
      }
      setUiState(readiness.loadingTimedOut ? "error" : "waitingForFrame");
      renderInlineStatus(readiness.loadingTimedOut
        ? "ServiceNow is still loading. Try again after the form appears."
        : "Waiting for ServiceNow to finish loading...");
      updateGenerateButtonText();
      return;
    }
    if (extractionInProgress) {
      duplicateClickIgnored = true;
      updateGenerateButtonText();
      return;
    }
    extractionInProgress = true;
    blankModalPrevented = true;
    setUiState("waitingForFrame");
    frameReports = {};
    bootReports = {};
    selectedReport = null;
    showToast("Waiting for ServiceNow form iframe...");
    renderStatusPanel("loading", "Waiting for ServiceNow form iframe...", currentState);
    collectBestState().then(function (state) {
      renderCompletedLabel(state, "Retry iframe detection");
      var debug = document.getElementById(APP_ID + "-debug");
      if (debug) {
        debug.hidden = false;
        updateDebugPanel(state);
      }
      showToast("Iframe detection retried.");
    }).catch(function (err) {
      setUiState("error");
      renderStatusPanel("error", "Could not retry iframe detection: " + (err && err.message ? err.message : String(err)), currentState);
      showToast("Could not retry iframe detection: " + (err && err.message ? err.message : String(err)), true);
    }).finally(function () {
      extractionInProgress = false;
      updateGenerateButtonText();
    });
  }

  function updateDebugPanel(state) {
    var debug = document.getElementById(APP_ID + "-debug");
    if (debug) {
      state.ui = getUiDiagnostics();
      state.modalDataBinding = state.modalDataBinding || cloneObject(modalDataBindingDebug);
      debug.innerHTML = debugTemplate(state);
      lastDebugRenderedForState = state;
    }
  }

  function copyDebugReport() {
    var text = buildDebugReportText(currentLabelData || currentState || makeStateFromReport(selectedReport || collectFrameReport()));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast("Debug report copied.");
      }).catch(function () {
        fallbackCopy(text, "Debug report copied.");
      });
    } else {
      fallbackCopy(text, "Debug report copied.");
    }
  }

  function downloadDebugReport() {
    var text = buildDebugReportText(currentLabelData || currentState || makeStateFromReport(selectedReport || collectFrameReport()));
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "servicenow-label-debug.txt";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
      link.remove();
    }, 0);
    showToast("Debug report downloaded.");
  }

  function buildDebugReportText(state) {
    if (extractionInProgress) {
      debugTextBuiltDuringExtraction = true;
    }
    refreshSmoothPerfDebug();
    var selected = state && state.selectedReport ? state.selectedReport : {};
    var reports = state && state.frameReports ? state.frameReports : [];
    var lines = [];
    lines.push("ServiceNow Desktop Label Generator Debug Report");
    lines.push("Generated: " + new Date().toISOString());
    lines.push("");
    lines.push("Current page");
    lines.push("URL: " + location.href);
    lines.push("document.title: " + document.title);
    lines.push("Frame context: " + (isTopFrame() ? "top frame" : "iframe"));
    lines.push("Top-frame g_form exists: " + yesNo(bridgeReport && bridgeReport.hasGForm));
    lines.push("");
    var perf = (state && state.performance) || selected.performance || {};
    var phaseCache = phaseCacheSummary(perf);
    var nav = navigationGuardSummary(state);
    var readiness = (state && state.formReadiness) || selected.formReadiness || {};
    var ui = getUiDiagnostics();
    var fallback = scTaskFallbackDebug || {};
    var pipeline = state && state.extractionPipeline || extractionPipelineDebug || {};
    var modalBinding = state && state.modalDataBinding || modalDataBindingDebug || {};
    var retry = state && state.retryHandler || retryHandlerDebug || {};
    var pageType = pageTypeDetectionSummary(state);
    var relatedLookup = relatedSctaskLookupDebug || {};
    var directClassic = directClassicHandlingSummary(state);
    var smooth = refreshSmoothPerfDebug();
    lines.push("Page type detection");
    lines.push("top pathname: " + (pageType.topPathname || ""));
    lines.push("decoded target pathname: " + (pageType.decodedTargetPathname || ""));
    lines.push("pageType: " + (pageType.pageType || ""));
    lines.push("current sys_id: " + (pageType.currentSysId || ""));
    lines.push("sys_id table assumption: " + (pageType.sysIdTableAssumption || ""));
    lines.push("SCTASK fallback allowed: " + yesNo(pageType.sctaskFallbackAllowed));
    lines.push("RITM page detected: " + yesNo(pageType.ritmPageDetected));
    lines.push("related SCTASK lookup attempted: " + yesNo(pageType.relatedSctaskLookupAttempted));
    lines.push("");
    lines.push("Related SCTASK lookup");
    lines.push("attempted: " + yesNo(relatedLookup.attempted));
    lines.push("RITM sys_id: " + (relatedLookup.ritmSysId || ""));
    lines.push("API path: " + (relatedLookup.apiPath || ""));
    lines.push("HTTP status: " + valueOrBlank(relatedLookup.httpStatus));
    lines.push("content-type: " + (relatedLookup.contentType || ""));
    lines.push("response looked like JSON: " + yesNo(relatedLookup.responseLookedLikeJson));
    lines.push("results count: " + valueOrBlank(relatedLookup.resultsCount));
    lines.push("desktop candidates count: " + valueOrBlank(relatedLookup.desktopCandidatesCount));
    lines.push("selected SCTASK number: " + (relatedLookup.selectedSctaskNumber || ""));
    lines.push("selected SCTASK sys_id: " + (relatedLookup.selectedSctaskSysId || ""));
    lines.push("error message: " + (relatedLookup.errorMessage || ""));
    lines.push("");
    lines.push("Extraction pipeline");
    lines.push("trigger: " + (pipeline.trigger || ""));
    lines.push("forceRefresh: " + yesNo(pipeline.forceRefresh));
    lines.push("pipeline step used: " + (pipeline.pipelineStepUsed || ""));
    lines.push("bridgeLoaded: " + yesNo(pipeline.bridgeLoaded));
    lines.push("bridge values present: " + yesNo(pipeline.bridgeValuesPresent));
    lines.push("sc_task fallback attempted: " + yesNo(pipeline.scTaskFallbackAttempted));
    lines.push("sc_task fallback accepted: " + yesNo(pipeline.scTaskFallbackAccepted));
    lines.push("RITM lookup attempted: " + yesNo(pipeline.ritmLookupAttempted));
    lines.push("final extraction completed: " + yesNo(pipeline.finalExtractionCompleted));
    lines.push("reason if not completed: " + (pipeline.reasonIfNotCompleted || ""));
    lines.push("");
    lines.push("Retry handler");
    lines.push("retry clicked: " + yesNo(retry.retryClicked));
    lines.push("retry bypassed readiness guard: " + yesNo(retry.bypassedReadinessGuard));
    lines.push("old extraction aborted: " + yesNo(retry.oldExtractionAborted));
    lines.push("task sys_id found: " + yesNo(retry.taskSysIdFound));
    lines.push("task sys_id source: " + (retry.taskSysIdSource || ""));
    lines.push("task sys_id: " + (retry.taskSysId || ""));
    lines.push("sc_task fallback attempted from retry: " + yesNo(retry.scTaskFallbackAttemptedFromRetry));
    lines.push("retry stopped by loading guard: " + yesNo(retry.retryStoppedByLoadingGuard));
    lines.push("retry error reason: " + (retry.retryErrorReason || ""));
    lines.push("");
    lines.push("Modal data binding");
    lines.push("trigger: " + (modalBinding.trigger || ""));
    lines.push("final extraction completed: " + yesNo(modalBinding.finalExtractionCompleted));
    lines.push("currentLabelData assigned: " + yesNo(modalBinding.currentLabelDataAssigned));
    lines.push("modal mode before extraction: " + (modalBinding.modalModeBeforeExtraction || ""));
    lines.push("modal mode after extraction: " + (modalBinding.modalModeAfterExtraction || ""));
    lines.push("label rows rendered after final data: " + yesNo(modalBinding.labelRowsRenderedAfterFinalData));
    lines.push("rendered SCTASK number: " + (modalBinding.renderedSctaskNumber || ""));
    lines.push("rendered user: " + (modalBinding.renderedUser || ""));
    lines.push("rendered model: " + (modalBinding.renderedModel || ""));
    lines.push("rendered serial: " + (modalBinding.renderedSerial || ""));
    lines.push("render source: " + (modalBinding.renderSource || ""));
    lines.push("");
    lines.push("Direct classic page handling");
    lines.push("page mode: " + (directClassic.pageMode || ""));
    lines.push("decoded target is sc_task.do: " + yesNo(directClassic.decodedTargetIsScTaskDo));
    lines.push("direct classic page: " + yesNo(directClassic.directClassicPage));
    lines.push("top frame is form frame: " + yesNo(directClassic.topFrameIsFormFrame));
    lines.push("top g_form exists: " + yesNo(directClassic.topGFormExists));
    lines.push("gsft_main required: " + yesNo(directClassic.gsftMainRequired));
    lines.push("skipped gsft_main wait because direct classic page: " + yesNo(directClassic.skippedGsftMainWaitBecauseDirectClassic));
    lines.push("task sys_id from URL: " + (directClassic.taskSysIdFromUrl || ""));
    lines.push("sc_task fallback available from decoded target sys_id: " + yesNo(directClassic.scTaskFallbackAvailableFromDecodedTargetSysId));
    lines.push("sc_task fallback started immediately: " + yesNo(directClassic.scTaskFallbackStartedImmediately));
    lines.push("");
    lines.push("Navigation / stale data guard");
    lines.push("current top SCTASK number: " + (nav.expectedSctaskNumber || ""));
    lines.push("current top task sys_id: " + (nav.expectedTaskSysId || ""));
    lines.push("latest requestId: " + (nav.latestRequestId || ""));
    lines.push("latest navigation timestamp: " + valueOrBlank(nav.latestNavigationTimestamp));
    lines.push("previous ticket context: " + formatTicketContext(nav.previousTicketContext));
    lines.push("new ticket context: " + formatTicketContext(nav.newTicketContext));
    lines.push("context updated before child validation: " + yesNo(nav.contextUpdatedBeforeChildValidation));
    lines.push("stale expected context corrected: " + yesNo(nav.staleExpectedContextCorrected));
    lines.push("context correction reason: " + (nav.staleExpectedContextCorrectionReason || ""));
    lines.push("selected frame SCTASK number: " + (nav.selectedSctaskNumber || ""));
    lines.push("selected frame task sys_id: " + (nav.selectedTaskSysId || ""));
    lines.push("selected frame matched current ticket: " + yesNo(nav.match));
    lines.push("stale reports ignored: " + valueOrBlank(nav.ignoredCount));
    lines.push("ignored report reasons: " + nav.ignoredReasons.join("; "));
    lines.push("raw child extraction reports received: " + valueOrBlank(nav.rawChildExtractionReports));
    lines.push("accepted child extraction reports: " + valueOrBlank(nav.acceptedChildExtractionReports));
    lines.push("accepted child report inserted into frameReports: " + yesNo(nav.acceptedChildInsertedIntoFrameReports));
    lines.push("selected accepted child report: " + yesNo(nav.selectedAcceptedChildReport));
    lines.push("accepted child selection reason: " + (nav.selectedAcceptedChildReason || ""));
    nav.childReportDecisions.forEach(function (row) {
      lines.push("child report accepted: " + yesNo(row.accepted) + " | requestId: " + row.requestId + " | report SCTASK: " + row.reportSctask + " | report sys_id: " + row.reportTaskSysId + " | expected SCTASK: " + row.expectedSctask + " | expected sys_id: " + row.expectedTaskSysId + " | reason: " + row.reason);
    });
    lines.push("");
    lines.push("Form data readiness");
    lines.push("selected frame: " + (readiness.selectedFrame || ""));
    lines.push("selected frame URL: " + (readiness.selectedFrameUrl || ""));
    lines.push("g_form exists: " + yesNo(readiness.hasGForm));
    lines.push("readiness retries attempted: " + valueOrBlank(readiness.retriesAttempted));
    lines.push("elapsed wait time: " + valueOrBlank(readiness.elapsedWaitMs));
    lines.push("number found: " + yesNo(readiness.numberFound));
    lines.push("request_item display found: " + yesNo(readiness.requestItemDisplayFound));
    lines.push("request_item sys_id found: " + yesNo(readiness.requestItemSysIdFound));
    lines.push("assignment_group found: " + yesNo(readiness.assignmentGroupFound));
    lines.push("requested_for found: " + yesNo(readiness.requestedForFound));
    lines.push("requested_for sys_id found: " + yesNo(readiness.requestedForSysIdFound));
    lines.push("readiness result: " + (readiness.result || ""));
    lines.push("final reason: " + (readiness.finalReason || ""));
    lines.push("");
    lines.push("UI readiness / freeze guard");
    lines.push("current UI state: " + (ui.currentUiState || ""));
    lines.push("serviceNowSpinnerVisible: " + yesNo(ui.serviceNowSpinnerVisible));
    lines.push("gsft_mainReady: " + yesNo(ui.gsftMainReady));
    lines.push("g_formReady: " + yesNo(ui.gFormReady));
    lines.push("gFormRequiredFieldsReady: " + yesNo(ui.gFormRequiredFieldsReady));
    lines.push("tableApiFallbackAttempted: " + yesNo(ui.tableApiFallbackAttempted));
    lines.push("tableApiFallbackSucceeded: " + yesNo(ui.tableApiFallbackSucceeded));
    lines.push("generateEnabledBecause: " + (ui.generateEnabledBecause || ""));
    lines.push("gsft_main document ready: " + yesNo(ui.frameDocumentReady));
    lines.push("selected frame URL ready: " + yesNo(ui.selectedFrameUrlReady));
    lines.push("minimum readiness met: " + yesNo(ui.minimumReady));
    lines.push("can generate: " + yesNo(ui.canGenerate));
    lines.push("loading elapsed ms: " + valueOrBlank(ui.loadingElapsedMs));
    lines.push("button instances found: " + valueOrBlank(ui.buttonInstancesFound));
    lines.push("legacy button instances found: " + valueOrBlank(ui.legacyButtonInstancesFound));
    lines.push("root instances found: " + valueOrBlank(ui.rootInstancesFound));
    lines.push("modal instances found: " + valueOrBlank(ui.modalInstancesFound));
    lines.push("buttonDisabled: " + yesNo(ui.buttonDisabled));
    lines.push("clickIgnoredBecauseLoading: " + yesNo(ui.clickIgnoredBecauseLoading));
    lines.push("clickIgnoredBecauseRequiredFieldsMissing: " + yesNo(ui.clickIgnoredBecauseRequiredFieldsMissing));
    lines.push("extractionInProgress: " + yesNo(ui.extractionInProgress));
    lines.push("last click timestamp: " + (ui.lastClickTimestamp || ""));
    lines.push("duplicate click ignored: " + yesNo(ui.duplicateClickIgnored));
    lines.push("longTaskAvoidanceYields: " + valueOrBlank(ui.longTaskAvoidanceYields));
    lines.push("observer events debounced: " + valueOrBlank(ui.observerEventsDebounced));
    lines.push("modalOpenedAfterReady: " + yesNo(ui.modalOpenedAfterFieldsReady));
    lines.push("blank modal prevented: " + yesNo(ui.blankModalPrevented));
    lines.push("rootCreatedCount: " + valueOrBlank(ui.rootCreatedCount));
    lines.push("buttonCreatedCount: " + valueOrBlank(ui.buttonCreatedCount));
    lines.push("modalCreatedCount: " + valueOrBlank(ui.modalCreatedCount));
    lines.push("uiStateChangeCount: " + valueOrBlank(ui.uiStateChangeCount));
    lines.push("uiRenderCount: " + valueOrBlank(ui.uiRenderCount));
    lines.push("scheduledRenderCount: " + valueOrBlank(ui.scheduledRenderCount));
    lines.push("actualRenderCount: " + valueOrBlank(ui.actualRenderCount));
    lines.push("skippedRenderScheduleCount: " + valueOrBlank(ui.skippedRenderScheduleCount));
    lines.push("buttonStateNoOpSkippedCount: " + valueOrBlank(ui.buttonStateNoOpSkippedCount));
    lines.push("viewModelNoOpSkippedCount: " + valueOrBlank(ui.viewModelNoOpSkippedCount));
    lines.push("renderCoalescedCount: " + valueOrBlank(ui.renderCoalescedCount));
    lines.push("loadingRenderSuppressedCount: " + valueOrBlank(ui.loadingRenderSuppressedCount));
    lines.push("lastRenderDelayMs: " + valueOrBlank(ui.lastRenderDelayMs));
    lines.push("domWriteCount: " + valueOrBlank(ui.domWriteCount));
    lines.push("noOpDomWriteSkippedCount: " + valueOrBlank(ui.noOpDomWriteSkippedCount));
    lines.push("renderReasonsLastRun: " + (ui.renderReasonsLastRun || ""));
    lines.push("duplicateStateUpdateSkippedCount: " + valueOrBlank(ui.duplicateStateUpdateSkippedCount));
    lines.push("throttledUiUpdateCount: " + valueOrBlank(ui.throttledUiUpdateCount));
    lines.push("modalUnmountCount: " + valueOrBlank(ui.modalUnmountCount));
    lines.push("buttonUnmountCount: " + valueOrBlank(ui.buttonUnmountCount));
    lines.push("");
    lines.push("API auth/session");
    lines.push("shared fetch helper used: " + yesNo(apiAuthDebug.sharedFetchHelperUsed));
    lines.push("token source for sc_task fallback: " + (apiAuthDebug.scTaskTokenSource || ""));
    lines.push("token source for RITM lookup: " + (apiAuthDebug.ritmTokenSource || ""));
    lines.push("same token reused: " + yesNo(apiAuthDebug.sameTokenReused));
    lines.push("RITM first attempt status: " + valueOrBlank(apiAuthDebug.ritmFirstAttemptStatus));
    lines.push("RITM retry attempted: " + yesNo(apiAuthDebug.ritmRetryAttempted));
    lines.push("RITM retry status: " + valueOrBlank(apiAuthDebug.ritmRetryStatus));
    lines.push("response looked like login HTML: " + yesNo(apiAuthDebug.responseLookedLikeLoginHtml));
    lines.push("auth warning shown: " + yesNo(apiAuthDebug.authWarningShown));
    lines.push("automatic sign-in/redirect attempted: " + yesNo(apiAuthDebug.automaticSignInRedirectAttempted));
    lines.push("");
    lines.push("sc_task Table API fallback");
    lines.push("attempted: " + yesNo(fallback.attempted));
    lines.push("trigger: " + (fallback.trigger || ""));
    lines.push("task sys_id: " + (fallback.taskSysId || ""));
    lines.push("API path: " + (fallback.apiPath || ""));
    lines.push("credentials include used: " + yesNo(fallback.credentialsIncludeUsed));
    lines.push("X-UserToken found: " + yesNo(fallback.userTokenFound));
    lines.push("X-UserToken source: " + (fallback.userTokenSource || ""));
    lines.push("HTTP status: " + valueOrBlank(fallback.httpStatus));
    lines.push("content-type: " + (fallback.contentType || ""));
    lines.push("response looked like JSON: " + yesNo(fallback.responseLookedLikeJson));
    lines.push("number: " + (fallback.number || ""));
    lines.push("request_item display: " + (fallback.requestItemDisplay || ""));
    lines.push("request_item sys_id: " + (fallback.requestItemSysId || ""));
    lines.push("assignment_group display: " + (fallback.assignmentGroupDisplay || ""));
    lines.push("requested_for display: " + (fallback.requestedForDisplay || ""));
    lines.push("requested_for sys_id: " + (fallback.requestedForSysId || ""));
    lines.push("fallback accepted: " + yesNo(fallback.accepted));
    lines.push("fallback accepted reason: " + (fallback.acceptedReason || ""));
    lines.push("requested_for source: " + (fallback.requestedForSource || ""));
    lines.push("fallback rejection reason: " + (fallback.rejectionReason || ""));
    lines.push("error message: " + (fallback.errorMessage || ""));
    lines.push("");
    lines.push("Performance timing");
    lines.push("timing run complete: " + yesNo(perf.active === false));
    lines.push("frame selection ms: " + valueOrBlank(perf.frameSelectionMs));
    lines.push("g_form extraction ms: " + valueOrBlank(perf.gFormExtractionMs));
    lines.push("RITM lookup ms: " + valueOrBlank(perf.ritmLookupMs));
    lines.push("RITM lookup cached: " + yesNo(phaseCache.ritm));
    lines.push("RITM variables cached: " + yesNo(phaseCache.ritmVariables));
    lines.push("sys_user lookup ms: " + valueOrBlank(perf.sysUserLookupMs));
    lines.push("sys_user cached: " + yesNo(phaseCache.user));
    lines.push("reference resolution ms: " + valueOrBlank(perf.referenceResolutionMs));
    lines.push("model/reference cached: " + yesNo(phaseCache.reference));
    lines.push("negative lookup cached: " + yesNo(phaseCache.negative));
    lines.push("QR render ms: " + valueOrBlank(perf.qrRenderMs));
    lines.push("modal render ms: " + valueOrBlank(perf.modalRenderMs));
    lines.push("total extraction ms: " + valueOrBlank(perf.totalExtractionMs));
    lines.push("cache hits: " + valueOrBlank(perf.cacheHits));
    lines.push("cache misses: " + valueOrBlank(perf.cacheMisses));
    lines.push("cache hit keys: " + ((perf.cacheHitKeys || []).join(", ")));
    lines.push("cache miss keys: " + ((perf.cacheMissKeys || []).join(", ")));
    lines.push("API calls made: " + valueOrBlank(perf.apiCallsMade));
    lines.push("API calls skipped by cache: " + valueOrBlank(perf.apiCallsSkippedByCache));
    lines.push("");
    lines.push("Performance smooth mode");
    lines.push("smoothMode enabled: " + yesNo(smooth.smoothModeEnabled));
    lines.push("idle observers active count: " + valueOrBlank(smooth.idleObserversActiveCount));
    lines.push("readiness timers active count: " + valueOrBlank(smooth.readinessTimersActiveCount));
    lines.push("mutation observers active count: " + valueOrBlank(smooth.mutationObserversActiveCount));
    lines.push("frame scans count: " + valueOrBlank(smooth.frameScansCount));
    lines.push("g_form polls count: " + valueOrBlank(smooth.gFormPollsCount));
    lines.push("old frame reports cleared on navigation: " + yesNo(smooth.oldFrameReportsClearedOnNavigation));
    lines.push("duplicate child reports skipped count: " + valueOrBlank(smooth.duplicateChildReportsSkippedCount));
    lines.push("historical child reports retained count: " + valueOrBlank(smooth.historicalChildReportsRetainedCount));
    lines.push("frame scans stopped after fallback: " + yesNo(smooth.frameScansStoppedAfterFallback));
    lines.push("g_form polls stopped after fallback: " + yesNo(smooth.gFormPollsStoppedAfterFallback));
    lines.push("current-ticket child reports count: " + valueOrBlank(smooth.currentTicketChildReportsCount));
    lines.push("old-ticket child reports count: " + valueOrBlank(smooth.oldTicketChildReportsCount));
    lines.push("debug verbose mode: " + yesNo(smooth.debugVerboseMode));
    lines.push("debug text built during extraction: " + yesNo(smooth.debugTextBuiltDuringExtraction));
    lines.push("cleanup completed: " + yesNo(smooth.cleanupCompleted));
    lines.push("active timers after extraction: " + valueOrBlank(smooth.activeTimersAfterExtraction));
    lines.push("active observers after extraction: " + valueOrBlank(smooth.activeObserversAfterExtraction));
    lines.push("fallback started immediately: " + yesNo(smooth.fallbackStartedImmediately));
    lines.push("fallback delayed by ms: " + valueOrBlank(smooth.fallbackDelayedByMs));
    lines.push("time to first modal update: " + valueOrBlank(smooth.timeToFirstModalUpdateMs));
    lines.push("time to final label: " + valueOrBlank(smooth.timeToFinalLabelMs));
    lines.push("");
    lines.push("Frame BOOT reports");
    var bootRows = state && state.bootReports ? state.bootReports : [];
    if (bootRows.length) {
      bootRows.forEach(function (boot, index) {
        lines.push("[" + (index + 1) + "]");
        lines.push("frameUrl: " + (boot.frameUrl || ""));
        lines.push("isTop: " + yesNo(boot.isTop));
        lines.push("windowName: " + (boot.windowName || ""));
        lines.push("documentTitle: " + (boot.documentTitle || ""));
        lines.push("hasParent: " + yesNo(boot.hasParent));
        lines.push("hasGFormAtBoot: " + yesNo(boot.hasGFormAtBoot));
        lines.push("reasonForContinuing: " + (boot.reasonForContinuing || ""));
        lines.push("reasonForExiting: " + (boot.reasonForExiting || ""));
        lines.push("");
      });
    } else {
      lines.push("No BOOT reports received.");
      lines.push("");
    }
    lines.push("Selected extraction frame");
    lines.push("URL: " + (selected.frameUrl || ""));
    lines.push("Score: " + valueOrBlank(selected.score));
    lines.push("Reason selected: " + (selected.selectionReason || ""));
    lines.push("isTop: " + yesNo(selected.isTop));
    lines.push("windowName: " + (selected.windowName || ""));
    lines.push("g_form exists: " + yesNo(selected.hasGForm));
    lines.push("Bridge loaded: " + yesNo(selected.bridgeLoaded));
    lines.push("");
    lines.push("Selection diagnostics");
    var diagnostics = selectionDiagnosticsForDisplay(selected, nav);
    lines.push("SN_DESKTOP_LABEL_REQUEST_EXTRACTION sent: " + yesNo(diagnostics.requestExtractionSent));
    lines.push("child BOOT received: " + yesNo(diagnostics.childBootReceived));
    lines.push("top received raw child extraction report: " + yesNo(diagnostics.topRawChildExtractionReportReceived));
    lines.push("top accepted child extraction report: " + yesNo(diagnostics.topAcceptedChildExtractionReport));
    lines.push("accepted child inserted into frameReports: " + yesNo(diagnostics.acceptedChildInsertedIntoFrameReports));
    lines.push("selected accepted child report: " + yesNo(diagnostics.selectedAcceptedChildReport));
    lines.push("selected accepted child reason: " + (diagnostics.selectedAcceptedChildReason || ""));
    lines.push("child extraction rejection reason: " + (diagnostics.childExtractionRejectReason || ""));
    lines.push("extraction report wait time: " + valueOrBlank(diagnostics.extractionReportWaitMs));
    lines.push("child accepted/rejected: " + (diagnostics.childDecision || ""));
    lines.push("child received request extraction: " + yesNo(diagnostics.childReceivedRequestExtraction));
    lines.push("child extraction attempted: " + yesNo(diagnostics.childExtractionAttempted));
    lines.push("child extraction error: " + (diagnostics.childExtractionError || ""));
    lines.push("child extraction fields count: " + valueOrBlank(diagnostics.childExtractionFieldsCount));
    lines.push("child extraction report sent: " + yesNo(diagnostics.childExtractionReportSent));
    lines.push("top received child extraction report: " + yesNo(diagnostics.topReceivedChildExtractionReport));
    lines.push("child BOOT frame URL: " + (diagnostics.childBootFrameUrl || ""));
    lines.push("why top frame was not selected: " + (diagnostics.topFrameDecision || ""));
    lines.push("");
    lines.push("Frame reports received");
    if (reports.length) {
      reports.forEach(function (report, index) {
        lines.push("[" + (index + 1) + "]");
        lines.push("URL: " + report.frameUrl);
        lines.push("isTop: " + yesNo(report.isTop));
        lines.push("windowName: " + (report.windowName || ""));
        lines.push("extraction report: " + yesNo(report.extractionReport));
        lines.push("hasGForm: " + yesNo(report.hasGForm));
        lines.push("score: " + valueOrBlank(report.score));
        lines.push("SCTASK found: " + yesNo(report.ticketFound));
        lines.push("request_item found: " + yesNo(fieldValue(report.fields, "ritmSysId") || fieldValue(report.fields, "ritmNumber")));
        lines.push("Item found: " + yesNo(fieldValue(report.fields, "item")));
        lines.push("Assignment group found: " + yesNo(fieldValue(report.fields, "assignmentGroup")));
        lines.push("Selected: " + yesNo(selected.frameId === report.frameId));
        lines.push("");
      });
    } else {
      lines.push("No frame reports received.");
      lines.push("");
    }
    lines.push("g_form bridge results");
    if (selected.gFormDebug && selected.gFormDebug.length) {
      selected.gFormDebug.forEach(function (row) {
        lines.push(
          row.label +
          " / " + (row.method || row.candidate || "") +
          " / field exists: " + yesNo(row.fieldExists) +
          " / raw value: " + (row.rawValue || row.value || "") +
          " / " + (row.status || "") +
          (row.reason ? ": " + row.reason : "")
        );
      });
    } else {
      lines.push("No g_form bridge values reported for the selected frame.");
    }
    lines.push("");
    lines.push("RITM lookup");
    var ritmLookup = selected.ritmLookup || {};
    lines.push("RITM display number: " + (ritmLookup.ritmNumber || ""));
    lines.push("RITM sys_id: " + (ritmLookup.ritmSysId || ""));
    lines.push("RITM API URL path: " + (ritmLookup.apiPath || ""));
    lines.push("RITM fetch started: " + (ritmLookup.fetchStartedAt || ""));
    lines.push("RITM response received: " + (ritmLookup.responseReceivedAt || ""));
    lines.push("RITM timing source: " + (ritmLookup.fetchTimingSource || ""));
    lines.push("blocked by previous wait: " + yesNo(ritmLookup.blockedByPreviousWait));
    lines.push("browser main thread blocked: " + (ritmLookup.browserMainThreadBlocked || ""));
    lines.push("credentials: include used: " + yesNo(ritmLookup.credentialsIncludeUsed));
    lines.push("X-UserToken found: " + yesNo(ritmLookup.userTokenFound));
    lines.push("X-UserToken source: " + (ritmLookup.userTokenSource || ""));
    lines.push("fetch succeeded: " + yesNo(ritmLookup.succeeded));
    lines.push("HTTP status: " + valueOrBlank(ritmLookup.httpStatus));
    lines.push("response content-type: " + (ritmLookup.responseContentType || ""));
    lines.push("response URL: " + (ritmLookup.responseUrl || ""));
    lines.push("response looked like JSON: " + yesNo(ritmLookup.responseLookedLikeJson));
    lines.push("response looked like login HTML: " + yesNo(ritmLookup.responseLookedLikeLoginHtml));
    lines.push("catalog item display value: " + (ritmLookup.catalogItem || ""));
    lines.push("short_description: " + (ritmLookup.shortDescription || ""));
    lines.push("description found: " + yesNo(ritmLookup.descriptionFound));
    lines.push("variables found count: " + valueOrBlank(ritmLookup.variablesFoundCount));
    lines.push("error message: " + (ritmLookup.errorMessage || ""));
    lines.push("");
    lines.push("RITM variables found");
    if (ritmLookup.variables && ritmLookup.variables.length) {
      ritmLookup.variables.forEach(function (row) {
        lines.push(row.label + " => " + row.value);
      });
    } else {
      lines.push("No RITM variables found.");
    }
    lines.push("");
    lines.push("OS decision");
    var osDecision = ritmLookup.osDecision || {};
    lines.push("Select Operating System raw/display: " + [osDecision.selectOperatingSystemRaw, osDecision.selectOperatingSystemDisplay].filter(Boolean).join(" / "));
    lines.push("OS Needed raw/display: " + [osDecision.osNeededRaw, osDecision.osNeededDisplay].filter(Boolean).join(" / "));
    lines.push("numeric OS choice lookup attempted: " + yesNo(osDecision.numericOsChoiceLookupAttempted));
    lines.push("numeric OS choice lookup table/status: " + (osDecision.numericOsChoiceLookupTableStatus || ""));
    lines.push("final OS: " + (osDecision.finalOs || ""));
    lines.push("reason: " + (osDecision.reason || ""));
    (osDecision.candidates || []).forEach(function (row) {
      lines.push("candidate: " + row.label + " raw=" + (row.rawValue || "") + " display=" + (row.displayValue || "") + " resolved=" + (row.resolvedValue || "") + " " + (row.status || "") + (row.reason ? " reason=" + row.reason : ""));
    });
    if (!(osDecision.candidates || []).length) {
      lines.push("No OS candidates found.");
    }
    lines.push("");
    lines.push("Resolved references");
    if (ritmLookup.resolvedReferences && ritmLookup.resolvedReferences.length) {
      ritmLookup.resolvedReferences.forEach(function (row) {
        lines.push(row.label + " => " + row.rawSysId + " via " + row.table + " HTTP " + valueOrBlank(row.httpStatus) + " display=" + (row.resolvedModel || row.resolvedDisplayValue || "") + " serial=" + (row.resolvedSerialNumber || "") + " accepted=" + yesNo(row.accepted) + (row.reason ? " reason=" + row.reason : ""));
      });
    } else {
      lines.push("No references resolved.");
    }
    lines.push("");
    lines.push("Model selection decision");
    var modelDecision = ritmLookup.modelDecision || {};
    if (modelDecision.candidates && modelDecision.candidates.length) {
      modelDecision.candidates.forEach(function (row) {
        lines.push("candidate: " + row.sourceLabel + " = " + row.value + ", priority " + row.priority + ", " + row.status + (row.reason ? " because " + row.reason : ""));
      });
      lines.push("final model = " + (modelDecision.finalModel || ""));
      lines.push("reason = " + (modelDecision.reason || ""));
    } else {
      lines.push("No model decision recorded.");
    }
    lines.push("");
    lines.push("Delivery/location decision");
    var deliveryDecision = ritmLookup.deliveryMethodDecision || {};
    lines.push("raw Select Delivery Method value: " + (deliveryDecision.rawValue || ""));
    lines.push("normalized delivery type: " + (deliveryDecision.normalizedValue || ""));
    lines.push("raw Building value: " + (deliveryDecision.rawBuildingValue || ""));
    lines.push("building resolution table/status: " + [deliveryDecision.buildingResolutionTable, deliveryDecision.buildingResolutionStatus].filter(Boolean).join(" / "));
    lines.push("resolved building display: " + (deliveryDecision.resolvedBuildingDisplay || ""));
    lines.push("final building display: " + (deliveryDecision.finalBuildingDisplay || ""));
    lines.push("resolved cube display: " + (deliveryDecision.resolvedCubeDisplay || ""));
    lines.push("final cube line: " + (deliveryDecision.finalCubeLine || ""));
    lines.push("final delivery label line: " + (deliveryDecision.finalLabelValue || ""));
    (deliveryDecision.candidates || []).forEach(function (row) {
      lines.push("candidate: " + row.label + " = " + row.value + ", priority " + row.priority + ", " + row.status + (row.reason ? " because " + row.reason : ""));
    });
    lines.push("");
    lines.push("Onsite location resolution");
    var onsiteResolution = deliveryDecision.onsiteLocationResolution || {};
    lines.push("delivery type: " + (onsiteResolution.deliveryType || ""));
    (onsiteResolution.candidates || []).forEach(function (row) {
      lines.push("candidate " + row.label + ": raw=" + (row.rawValue || "") + " sys_id=" + (row.rawSysId || "") + " tables=" + (row.tablesAttempted || "") + " statuses=" + (row.httpStatuses || "") + " resolved=" + (row.resolvedDisplay || ""));
    });
    lines.push("resolved building: " + (onsiteResolution.resolvedBuilding || ""));
    lines.push("final delivery line: " + (onsiteResolution.finalDeliveryLine || ""));
    lines.push("resolved cube: " + (onsiteResolution.resolvedCube || ""));
    lines.push("final cube line: " + (onsiteResolution.finalCubeLine || ""));
    lines.push("sys_user onboarding lookup attempted: " + yesNo(onsiteResolution.sysUserOnboardingLookupAttempted));
    lines.push("user-onboarding cache hit: " + yesNo(onsiteResolution.userOnboardingCacheHit));
    lines.push("u_onboarding_location raw value: " + (onsiteResolution.uOnboardingLocationRaw || ""));
    lines.push("parsed onsite fallback city/site: " + (onsiteResolution.parsedOnsiteFallback || ""));
    lines.push("onsite fallback source: " + (onsiteResolution.onsiteFallbackSource || "none"));
    lines.push("onsite fallback accepted: " + yesNo(onsiteResolution.onsiteFallbackAccepted));
    lines.push("onsite fallback reason: " + (onsiteResolution.onsiteFallbackReason || ""));
    lines.push("");
    lines.push("Remote delivery short-circuit");
    var remoteShortCircuit = deliveryDecision.remoteShortCircuit || ritmLookup.remoteDeliveryShortCircuit || {};
    lines.push("delivery type detected: " + (remoteShortCircuit.deliveryTypeDetected || ""));
    lines.push("remote detected: " + yesNo(remoteShortCircuit.remoteDetected));
    lines.push("location/building lookups skipped: " + yesNo(remoteShortCircuit.locationBuildingLookupsSkipped));
    lines.push("cube lookup skipped: " + yesNo(remoteShortCircuit.cubeLookupSkipped));
    lines.push("final delivery line: " + (remoteShortCircuit.finalDeliveryLine || ""));
    lines.push("");
    lines.push("Deployment type decision");
    var deploymentDecision = ritmLookup.deploymentDecision || {};
    if (deploymentDecision.candidates && deploymentDecision.candidates.length) {
      deploymentDecision.candidates.forEach(function (row) {
        lines.push("candidate: " + row.label + " = " + row.value + ", normalized " + (row.normalizedValue || "") + ", priority " + row.priority + ", " + row.status + (row.reason ? " because " + row.reason : ""));
      });
      lines.push("final deployment type = " + (deploymentDecision.finalDeploymentType || ""));
      lines.push("reason = " + (deploymentDecision.reason || ""));
    } else {
      lines.push("No deployment decision recorded.");
    }
    lines.push("");
    lines.push("User label format");
    lines.push("full name = " + fieldValue(state.fields || {}, "userFullName"));
    lines.push("username = " + fieldValue(state.fields || {}, "username"));
    lines.push("rendered format = Name line + User: username line");
    lines.push("");
    lines.push("Date selection decision");
    var dateDecision = ritmLookup.dateDecision || {};
    lines.push("raw employee start date: " + (dateDecision.rawEmployeeStartDate || dateDecision.rawStartDate || ""));
    lines.push("source: " + (dateDecision.source || ""));
    lines.push("parsed employee start date: " + (dateDecision.parsedEmployeeStartDate || dateDecision.parsedStartDate || ""));
    lines.push("current local date: " + (dateDecision.currentLocalDate || ""));
    lines.push("final label date: " + (dateDecision.chosenLabelDate || ""));
    lines.push("reason: " + (dateDecision.reason || ""));
    lines.push("");
    lines.push("Employee Start Date lookup");
    var employeeLookup = ritmLookup.employeeStartDateLookup || {};
    lines.push("requested_for sys_id: " + (employeeLookup.requestedForSysId || ""));
    lines.push("accepted employeeStartDate: " + (employeeLookup.acceptedRawStartDate || ""));
    (employeeLookup.attempts || []).forEach(function (row) {
      lines.push("attempt: " + row.source + " HTTP " + valueOrBlank(row.httpStatus) + " ok=" + yesNo(row.ok));
    });
    (employeeLookup.candidates || []).forEach(function (row) {
      lines.push("candidate: " + row.source + "." + row.field + " = " + row.rawValue + " accepted=" + yesNo(row.accepted) + " reason=" + row.reason);
    });
    lines.push("");
    lines.push("Start Date search");
    (reports || []).forEach(function (report) {
      var row = report.startDateSearch || {};
      lines.push("Frame: " + (report.isTop ? "top frame " : "iframe ") + report.frameUrl);
      lines.push("label found: " + yesNo(row.labelFound));
      lines.push("nearby candidates: " + ((row.nearbyCandidates || []).join(", ")));
      lines.push("accepted raw start date: " + (row.acceptedRawStartDate || ""));
      lines.push("");
    });
    lines.push("Catalog variables found");
    if (selected.catalogVariables && selected.catalogVariables.length) {
      selected.catalogVariables.forEach(function (row) {
        lines.push(row.label + " => " + row.value);
      });
    } else {
      lines.push("No catalog variables found in the selected frame.");
    }
    lines.push("");
    lines.push("Rejected candidate values");
    if (selected.rejections && selected.rejections.length) {
      selected.rejections.forEach(function (row) {
        lines.push(row.field + " candidate " + row.value + " rejected: " + row.reason + ". Source: " + row.source + (row.detail ? " - " + row.detail : ""));
      });
    } else {
      lines.push("No rejected candidate values.");
    }
    lines.push("");
    lines.push("Extracted fields");
    (selected.debugRows || []).forEach(function (row) {
      lines.push(row.label + ": " + row.value + " | Source: " + row.source + " | Detail: " + row.detail);
    });
    lines.push("");
    lines.push("Visible label/value pairs found");
    if (reports.length) {
      reports.forEach(function (report, index) {
        lines.push("Frame " + (index + 1) + ": " + report.frameUrl);
        if (report.visibleScan && report.visibleScan.length) {
          report.visibleScan.forEach(function (row) {
            lines.push(row.label + " => " + row.value);
          });
        } else {
          lines.push("No visible label/value pairs found.");
        }
        lines.push("");
      });
    } else {
      lines.push("No visible label/value pairs found.");
    }
    return lines.join("\n");
  }

  function valueOrBlank(value) {
    return value == null ? "" : String(value);
  }

  function navigationGuardSummary(state) {
    var context = (state && state.ticketContext) || ticketContext || buildTicketContext();
    var selected = state && state.selectedReport ? state.selectedReport : {};
    var selectedSctask = fieldValue(selected.fields, "ticketNumber") || "";
    var selectedSysId = selected.frameTaskSysId || "";
    var ignored = (state && state.staleGuard && state.staleGuard.ignoredReasons) || staleGuard.ignoredReasons || [];
    var acceptedChildInserted = (state && state.staleGuard ? state.staleGuard.acceptedChildInsertedIntoFrameReports : staleGuard.acceptedChildInsertedIntoFrameReports) || false;
    var selectedAcceptedChild = (state && state.staleGuard ? state.staleGuard.selectedAcceptedChildReport : staleGuard.selectedAcceptedChildReport) || false;
    var selectedAcceptedReason = (state && state.staleGuard ? state.staleGuard.selectedAcceptedChildReason : staleGuard.selectedAcceptedChildReason) || "";
    if (acceptedChildInserted && !selectedAcceptedChild && selected && selected.tableApiFallback) {
      selectedAcceptedReason = "sc_task API fallback/cache was selected; accepted child report was retained for diagnostics.";
    } else if (acceptedChildInserted && !selectedAcceptedChild && !selectedAcceptedReason) {
      selectedAcceptedReason = "accepted child report was stored, but another current-ticket report had higher selection priority.";
    }
    return {
      expectedSctaskNumber: context.expectedSctaskNumber || "",
      expectedTaskSysId: context.expectedTaskSysId || "",
      latestRequestId: latestRequestId || (selected && selected.requestId) || "",
      latestNavigationTimestamp: latestNavigationAt,
      previousTicketContext: (state && state.staleGuard && state.staleGuard.previousTicketContext) || staleGuard.previousTicketContext || null,
      newTicketContext: (state && state.staleGuard && state.staleGuard.newTicketContext) || staleGuard.newTicketContext || null,
      contextUpdatedBeforeChildValidation: (state && state.staleGuard ? state.staleGuard.contextUpdatedBeforeChildValidation : staleGuard.contextUpdatedBeforeChildValidation) || false,
      staleExpectedContextCorrected: (state && state.staleGuard ? state.staleGuard.staleExpectedContextCorrected : staleGuard.staleExpectedContextCorrected) || false,
      staleExpectedContextCorrectionReason: (state && state.staleGuard && state.staleGuard.staleExpectedContextCorrectionReason) || staleGuard.staleExpectedContextCorrectionReason || "",
      selectedSctaskNumber: selectedSctask,
      selectedTaskSysId: selectedSysId,
      match: !staleReportReason(selected),
      ignoredCount: (state && state.staleGuard ? state.staleGuard.ignoredCount : staleGuard.ignoredCount) || 0,
      ignoredReasons: ignored.map(function (row) {
        return row.reason + (row.ticketNumber ? " [" + row.ticketNumber + "]" : "");
      }),
      rawChildExtractionReports: (state && state.staleGuard ? state.staleGuard.rawChildExtractionReports : staleGuard.rawChildExtractionReports) || 0,
      acceptedChildExtractionReports: (state && state.staleGuard ? state.staleGuard.acceptedChildExtractionReports : staleGuard.acceptedChildExtractionReports) || 0,
      acceptedChildInsertedIntoFrameReports: acceptedChildInserted,
      selectedAcceptedChildReport: selectedAcceptedChild,
      selectedAcceptedChildReason: selectedAcceptedReason,
      childReportDecisions: (state && state.staleGuard && state.staleGuard.childReportDecisions) || staleGuard.childReportDecisions || []
    };
  }

  function formatTicketContext(context) {
    if (!context) {
      return "";
    }
    return [
      context.expectedSctaskNumber || "",
      context.expectedTaskSysId || ""
    ].filter(Boolean).join(" / ");
  }

  function selectionDiagnosticsForDisplay(selected, nav) {
    var diagnostics = cloneObject(selected && selected.selectionDiagnostics || {});
    if (nav && nav.selectedAcceptedChildReport) {
      diagnostics.selectedAcceptedChildReport = true;
      diagnostics.selectedAcceptedChildReason = nav.selectedAcceptedChildReason || "accepted child report selected";
      diagnostics.acceptedChildInsertedIntoFrameReports = diagnostics.acceptedChildInsertedIntoFrameReports || nav.acceptedChildInsertedIntoFrameReports;
      diagnostics.topAcceptedChildExtractionReport = diagnostics.topAcceptedChildExtractionReport || nav.acceptedChildExtractionReports > 0;
    } else if (nav && nav.acceptedChildInsertedIntoFrameReports && nav.selectedAcceptedChildReason) {
      diagnostics.selectedAcceptedChildReport = false;
      diagnostics.selectedAcceptedChildReason = nav.selectedAcceptedChildReason;
      diagnostics.acceptedChildInsertedIntoFrameReports = true;
    }
    return diagnostics;
  }

  function directClassicHandlingSummary(state) {
    var context = (state && state.ticketContext) || ticketContext || buildTicketContext();
    var pageInfo = detectServiceNowPage(context.topUrl || location.href);
    var directClassic = isDirectClassicScTaskPage(context.topUrl || location.href);
    var unified = isUnifiedNavigationPage(context.topUrl || location.href);
    var selected = state && state.selectedReport || {};
    var topGFormExists = !!((bridgeReport && bridgeReport.hasGForm) || (directClassic && selected.isTop && selected.hasGForm));
    var topFrameIsFormFrame = !!(directClassic && (topGFormExists || containsScTaskForm(document) || context.expectedTaskSysId));
    var pipeline = (state && state.extractionPipeline) || extractionPipelineDebug || {};
    return {
      pageMode: directClassic ? "directClassic" : (unified ? "unifiedNavigation" : "other"),
      decodedTargetIsScTaskDo: pageInfo.pageType === "sc_task" && /sc_task\.do/i.test((pageInfo.decodedTargetPathname || "") + " " + (pageInfo.decodedUrl || "")),
      directClassicPage: directClassic,
      topUrlIsScTaskDo: /\/sc_task\.do/i.test(pageInfo.topPathname || ""),
      topFrameIsFormFrame: topFrameIsFormFrame,
      topGFormExists: topGFormExists,
      gsftMainRequired: !directClassic && pageInfo.pageType === "sc_task",
      skippedGsftMainWaitBecauseDirectClassic: directClassic,
      taskSysIdFromUrl: context.expectedTaskSysId || parseTaskSysIdFromUrl(location.href),
      scTaskFallbackAvailableFromDecodedTargetSysId: pageInfo.pageType === "sc_task" && !!(context.expectedTaskSysId || parseTaskSysIdFromUrl(context.topUrl || location.href)),
      scTaskFallbackStartedImmediately: !!((context.expectedTaskSysId || parseTaskSysIdFromUrl(context.topUrl || location.href)) && pipeline.scTaskFallbackAttempted)
    };
  }

  function pageTypeDetectionSummary(state) {
    var context = (state && state.ticketContext) || ticketContext || buildTicketContext();
    var pageInfo = detectServiceNowPage(context.topUrl || location.href);
    var pageType = context.pageType || pageInfo.pageType || "unknown";
    var currentSysId = context.currentSysId || pageInfo.currentSysId || "";
    return {
      topPathname: context.topPathname || pageInfo.topPathname || "",
      decodedTargetPathname: context.decodedTargetPathname || pageInfo.decodedTargetPathname || "",
      pageType: pageType,
      currentSysId: currentSysId,
      sysIdTableAssumption: pageType === "sc_task" ? "sc_task" : (pageType === "sc_req_item" ? "sc_req_item" : "unknown"),
      sctaskFallbackAllowed: pageType === "sc_task" && !!(context.expectedTaskSysId || parseTaskSysIdFromUrl(context.topUrl || location.href)),
      ritmPageDetected: pageType === "sc_req_item",
      relatedSctaskLookupAttempted: !!(relatedSctaskLookupDebug && relatedSctaskLookupDebug.attempted)
    };
  }

  function phaseCacheSummary(perf) {
    var keys = (perf && perf.cacheHitKeys) || [];
    return {
      ritm: keys.some(function (key) { return /^ritm:/.test(key); }),
      ritmVariables: keys.some(function (key) { return /^ritmvars:/.test(key); }),
      user: keys.some(function (key) { return /^user:/.test(key); }),
      reference: keys.some(function (key) { return /^(model|asset|location):/.test(key); }),
      negative: keys.some(function (key) { return /^negative:/.test(key); })
    };
  }

  function updateLabelFromForm() {
    var preview = document.getElementById(APP_ID + "-label-preview");
    if (!preview) {
      return;
    }
    var values = getFormValues();
    var title = canonicalDeployment(values.deploymentType) || values.deploymentType || "Desktop";
    preview.innerHTML = [
      '<div class="sdlg-label" id="sdlg-print-label">',
      '<div class="sdlg-label-top">',
      '<div class="sdlg-label-text">',
      '<div class="sdlg-ticket">' + escapeHtml(values.ticketNumber) + "</div>",
      '<div>' + escapeHtml(values.userFullName) + "</div>",
      '<div>User: ' + escapeHtml(values.username) + "</div>",
      '<div class="sdlg-os-line"><strong>OS:</strong> ' + escapeHtml(values.os) + "</div>",
      '<div class="sdlg-model-line"><strong>Model:</strong> <span>' + escapeHtml(values.model) + "</span></div>",
      "</div>",
      '<div class="sdlg-qr" id="sdlg-qr"></div>',
      "</div>",
      '<div class="sdlg-center-lines">',
      '<div>' + escapeHtml(values.onSite || "Onsite:") + "</div>",
      '<div>Cube: ' + escapeHtml(values.cube) + "</div>",
      "</div>",
      '<div class="sdlg-deployment-title">' + escapeHtml(title) + "</div>",
      '<div class="sdlg-bottom-line">Date:' + escapeHtml(values.date) + ' <span>S/N:</span> <u>' + escapeHtml(values.serialNumber) + "</u></div>",
      "</div>"
    ].join("");
    updateQr();
  }

  function updateQr() {
    var qrStart = performance.now();
    var qr = document.getElementById(APP_ID + "-qr");
    if (!qr) {
      return;
    }
    var serial = getFormValue("serialNumber");
    if (!serial || !validateFieldValue("serialNumber", serial).valid) {
      qr.innerHTML = '<div class="sdlg-qr-empty">S/N needed</div>';
      return;
    }
    try {
      window.ServiceNowDesktopQRCode.renderSvg(qr, serial, { border: 2, scale: 3 });
    } catch (err) {
      qr.innerHTML = '<div class="sdlg-qr-empty">' + escapeHtml(err.message) + "</div>";
    }
    if (currentState && currentState.performance) {
      currentState.performance.qrRenderMs += elapsed(qrStart);
    }
  }

  function getFormValues() {
    var values = {};
    Object.keys(FIELD_LABELS).forEach(function (key) {
      values[key] = getFormValue(key);
    });
    return values;
  }

  function getFormValue(key) {
    var input = document.querySelector("[data-sdlg-field='" + key + "']");
    return input ? cleanValue(input.value) : "";
  }

  function copyLabelText() {
    var values = getFormValues();
    var title = canonicalDeployment(values.deploymentType) || values.deploymentType || "Desktop";
    var text = [
      values.ticketNumber,
      values.userFullName,
      "User: " + values.username,
      "OS: " + values.os,
      "Model: " + values.model,
      values.onSite || "Onsite:",
      "Cube: " + values.cube,
      title,
      "Date:" + values.date + "   S/N: " + values.serialNumber
    ].join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast("Label text copied.");
      }).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text, message) {
    var area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    showToast(message || "Label text copied.");
  }

  function makeDebugRows(fields) {
    return Object.keys(FIELD_LABELS).map(function (key) {
      var field = fields[key] || sourceValue("", "missing", "");
      return { key: key, label: FIELD_LABELS[key], value: field.value, source: field.source, detail: field.detail };
    });
  }

  function sourceValue(value, source, detail) {
    return { value: cleanValue(value), source: source, detail: detail || "" };
  }

  function firstNonEmpty(values) {
    for (var i = 0; i < values.length; i++) {
      if (values[i] && values[i].value) {
        return values[i];
      }
    }
    return values[0] || sourceValue("", "missing", "not found");
  }

  function firstValidValue(key, values, rejections) {
    for (var i = 0; i < values.length; i++) {
      var candidate = values[i];
      if (!candidate || !candidate.value) {
        continue;
      }
      var validation = validateFieldValue(key, candidate.value);
      if (validation.valid) {
        return candidate;
      }
      rejections.push({
        key: key,
        field: FIELD_LABELS[key] || key,
        value: candidate.value,
        reason: validation.reason,
        source: candidate.source || "",
        detail: candidate.detail || ""
      });
    }
    return sourceValue("", "missing", "not found or rejected");
  }

  function validateFieldValue(key, value) {
    var cleaned = cleanValue(value);
    if (!cleaned) {
      return { valid: false, reason: "empty value" };
    }
    if (key !== "ticketNumber" && isTicketNumber(cleaned)) {
      return { valid: false, reason: "value looks like ticket number" };
    }
    if (["username", "model", "cube", "serialNumber", "onSite"].indexOf(key) !== -1 && isSysId(cleaned)) {
      return { valid: false, reason: "value is an unresolved ServiceNow sys_id" };
    }
    if (key === "item" && isRitmNumber(cleaned)) {
      return { valid: false, reason: "value is a RITM reference, not the catalog item" };
    }
    if (key === "item" && isSysId(cleaned)) {
      return { valid: false, reason: "value is an unresolved ServiceNow sys_id" };
    }
    if (key === "ticketNumber") {
      return { valid: true };
    }
    if (key === "os") {
      return /^(windows|windows\s+\d+|linux|ubuntu|rhel|red\s*hat|macos|mac\s*os)(\b|$)/i.test(cleaned)
        ? { valid: true }
        : { valid: false, reason: "value does not look like an OS" };
    }
    if (key === "model") {
      return /[a-z]/i.test(cleaned) && /^(?!sctask)/i.test(cleaned)
        ? { valid: true }
        : { valid: false, reason: "value does not look like a device model" };
    }
    if (key === "primarySecondary") {
      return /^(primary|secondary)$/i.test(cleaned)
        ? { valid: true }
        : { valid: false, reason: "value is not Primary or Secondary" };
    }
    if (key === "serialNumber") {
      return /^(?!sctask)[a-z0-9][a-z0-9._-]*$/i.test(cleaned)
        ? { valid: true }
        : { valid: false, reason: "value does not look like a device serial number" };
    }
    if (key === "username") {
      return /^(?!sctask)[a-z0-9._-]+(@[a-z0-9.-]+)?$/i.test(cleaned)
        ? { valid: true }
        : { valid: false, reason: "value does not look like a username or alias" };
    }
    return { valid: true };
  }

  function isTicketNumber(value) {
    return /^SCTASK\d+$/i.test(cleanValue(value));
  }

  function isRitmNumber(value) {
    return /^RITM\d+$/i.test(cleanValue(value));
  }

  function isSysId(value) {
    return /^[0-9a-f]{32}$/i.test(cleanValue(value));
  }

  function labelKey(label) {
    var normalized = normalizeLabel(label);
    var keys = Object.keys(FIELD_MAPPINGS);
    for (var i = 0; i < keys.length; i++) {
      var labels = FIELD_MAPPINGS[keys[i]].labels || [];
      for (var j = 0; j < labels.length; j++) {
        if (normalizeLabel(labels[j]) === normalized) {
          return keys[i];
        }
      }
    }
    return "";
  }

  function fieldValue(fields, key) {
    return fields && fields[key] && fields[key].value;
  }

  function findTicketNumber(text) {
    var match = String(text || "").match(/\bSCTASK\d+\b/i);
    return match ? match[0].toUpperCase() : "";
  }

  function findUsernameNearUser(userName) {
    var text = document.body ? document.body.innerText : "";
    if (userName) {
      var escaped = escapeRegExp(userName);
      var afterName = new RegExp(escaped + "\\s*[-\\u2013\\u2014]\\s*([a-z][a-z0-9._-]{2,})", "i").exec(text);
      if (afterName) {
        return afterName[1];
      }
    }
    var labelMatch = /(?:User ID|Username|Alias)\s*[:\n ]\s*([a-z][a-z0-9._-]{2,})/i.exec(text);
    return labelMatch ? labelMatch[1] : "";
  }

  function cleanValue(value) {
    return String(value || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").replace(/^\*+/, "").replace(/\s*\?$/, "").trim();
  }

  function normalizeLabel(value) {
    return cleanValue(value).replace(/^\*+/, "").replace(/\?|\u24d8|:/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function labelElementText(element) {
    return cleanValue(element ? (element.innerText || element.textContent || "") : "");
  }

  function isVisible(element) {
    if (!element || !element.getClientRects || element.getClientRects().length === 0) {
      return false;
    }
    var style = window.getComputedStyle(element);
    return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) !== 0;
  }

  function appearsBefore(a, b) {
    return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  function uniqueStrings(values) {
    var seen = {};
    return values.filter(function (value) {
      var key = normalizeLabel(value);
      if (!key || seen[key]) {
        return false;
      }
      seen[key] = true;
      return true;
    });
  }

  function formatToday() {
    return formatDate(new Date());
  }

  function formatDate(date) {
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    var year = String(date.getFullYear()).slice(-2);
    return month + "/" + day + "/" + year;
  }

  function yesNo(value) {
    return value ? "yes" : "no";
  }

  function debugPair(label, value) {
    return "<tr><th>" + escapeHtml(label) + "</th><td>" + escapeHtml(value == null ? "" : value) + "</td></tr>";
  }

  function showToast(message, isError) {
    var toast = document.getElementById(APP_ID + "-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = APP_ID + "-toast";
      document.body.appendChild(toast);
    }
    toast.className = isError ? "sdlg-toast sdlg-toast-error" : "sdlg-toast";
    if (toast.textContent !== message) {
      toast.textContent = message;
    }
    toast.dataset.empty = message ? "false" : "true";
    toast.setAttribute("aria-hidden", message ? "false" : "true");
    window.clearTimeout(toast._sdlgTimer || 0);
    toast._sdlgTimer = window.setTimeout(function () {
      toast.textContent = "";
      toast.dataset.empty = "true";
      toast.setAttribute("aria-hidden", "true");
    }, 3200);
  }

  function removeElement(id) {
    var element = document.getElementById(id);
    if (element) {
      if (id === UI_MODAL_ID) {
        modalUnmountCount += 1;
      } else if (id === UI_BUTTON_ID) {
        buttonUnmountCount += 1;
      }
      element.remove();
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === "function") {
      return window.CSS.escape(value);
    }
    return String(value).replace(/["\\]/g, "\\$&");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
}());
