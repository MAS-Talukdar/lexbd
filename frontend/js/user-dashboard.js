/* =====================================================
   LEXBD USER DASHBOARD
   Advanced Case Search + Saved Cases + Authentication
===================================================== */

/* =====================================================
   DOM ELEMENTS
===================================================== */

const userName = document.getElementById("userName");
const welcomeName = document.getElementById("welcomeName");
const userEmail = document.getElementById("userEmail");
const sidebarUserName = document.getElementById("sidebarUserName");
const accountType = document.getElementById("accountType");

const logoutButton = document.getElementById("logoutButton");

const caseSearchForm = document.getElementById("caseSearchForm");
const caseSearchInput = document.getElementById("caseSearchInput");
const searchButton = document.getElementById("searchButton");
const advancedSearchButton = document.getElementById("advancedSearchButton");

const searchMode = document.getElementById("searchMode");

const courtFilter = document.getElementById("courtFilter");
const judgeFilter = document.getElementById("judgeFilter");
const subjectFilter = document.getElementById("subjectFilter");
const topicFilter = document.getElementById("topicFilter");
const legislationFilter = document.getElementById("legislationFilter");
const yearFilter = document.getElementById("yearFilter");

const resetSearchFilters = document.getElementById("resetSearchFilters");

const searchResults = document.getElementById("searchResults");
const searchMessage = document.getElementById("searchMessage");
const searchResultCount = document.getElementById("searchResultCount");

const savedCasesCount = document.getElementById("savedCasesCount");
const savedCasesMessage = document.getElementById("savedCasesMessage");
const savedCasesContainer = document.getElementById("savedCasesContainer");

/* =====================================================
   DASHBOARD STATE
===================================================== */

let allTopics = [];
let savedCaseIds = new Set();

/* =====================================================
   INITIALIZE UI
===================================================== */

function initializeDashboardUI() {
  if (window.lucide) {
    window.lucide.createIcons();
  }

  const currentYear = document.getElementById("currentYear");

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }
}

/* =====================================================
   SAFE DOM HELPERS
===================================================== */

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (text !== undefined && text !== null) {
    element.textContent = String(text);
  }

  return element;
}

function normalizeArray(data) {
  return Array.isArray(data) ? data : [];
}

function getCaseId(item) {
  return item.id ?? item.case_id ?? item.caseId ?? null;
}

function getDisplayName(item) {
  return (
    item.name || item.title || item.full_name || item.fullName || "Unknown"
  );
}

/* =====================================================
   SEARCH MESSAGE
===================================================== */

function showSearchMessage(message, type = "info") {
  if (!searchMessage) return;

  searchMessage.textContent = message;

  searchMessage.className = "text-xs mt-1";

  if (type === "error") {
    searchMessage.classList.add("text-red-600");
  } else if (type === "success") {
    searchMessage.classList.add("text-emerald-700");
  } else {
    searchMessage.classList.add("text-slate-500");
  }
}

function showSavedMessage(message, type = "info") {
  if (!savedCasesMessage) return;

  savedCasesMessage.textContent = message;

  savedCasesMessage.className = "text-sm mb-5";

  if (type === "error") {
    savedCasesMessage.classList.add("text-red-600");
  } else if (type === "success") {
    savedCasesMessage.classList.add("text-emerald-700");
  } else {
    savedCasesMessage.classList.add("text-slate-500");
  }
}

/* =====================================================
   AUTHENTICATION
===================================================== */

async function loadUserDashboard() {
  try {
    const response = await AuthAPI.getCurrentUser();

    if (!response.success || !response.user) {
      window.location.href = "./login.html";

      return;
    }

    const user = response.user;

    // Admin should use Admin Dashboard
    if (user.role === "admin") {
      window.location.href = "./admin-dashboard.html";

      return;
    }

    if (userName) {
      userName.textContent = user.name || "User";
    }

    if (welcomeName) {
      welcomeName.textContent = user.name || "User";
    }

    if (userEmail) {
      userEmail.textContent = user.email || "";
    }

    if (sidebarUserName) {
      sidebarUserName.textContent = user.name || "User";
    }

    if (accountType) {
      accountType.textContent =
        user.role === "editor" ? "Editor Account" : "Registered User";
    }
  } catch (error) {
    console.error("Dashboard authentication error:", error);

    window.location.href = "./login.html";
  }
}

/* =====================================================
   FILTER OPTION HELPERS
===================================================== */

function populateSelect(selectElement, items, defaultLabel) {
  if (!selectElement) return;

  selectElement.replaceChildren();

  const defaultOption = createElement("option", "", defaultLabel);

  defaultOption.value = "";

  selectElement.appendChild(defaultOption);

  normalizeArray(items).forEach((item) => {
    const option = document.createElement("option");

    option.value = item.id ?? item.year ?? "";

    option.textContent = getDisplayName(item);

    if (option.value !== "") {
      selectElement.appendChild(option);
    }
  });
}

function populateYearFilter(years) {
  if (!yearFilter) return;

  yearFilter.replaceChildren();

  const defaultOption = createElement("option", "", "All Years");

  defaultOption.value = "";

  yearFilter.appendChild(defaultOption);

  normalizeArray(years).forEach((item) => {
    const year =
      typeof item === "object" ? (item.year ?? item.decision_year) : item;

    if (!year) return;

    const option = document.createElement("option");

    option.value = year;
    option.textContent = year;

    yearFilter.appendChild(option);
  });
}

/* =====================================================
   LOAD SEARCH FILTERS
===================================================== */

async function loadSearchFilters() {
  try {
    if (typeof CaseFilterAPI === "undefined") {
      console.error("CaseFilterAPI is not available.");

      showSearchMessage(
        "Search filters are not configured. Please check api.js.",
        "error",
      );

      return;
    }

    const response = await CaseFilterAPI.getAll();

    if (!response.success || !response.filters) {
      throw new Error(response.message || "Unable to load search filters.");
    }

    const filters = response.filters;

    populateSelect(courtFilter, filters.courts, "All Courts");

    populateSelect(judgeFilter, filters.judges, "All Judges");

    populateSelect(subjectFilter, filters.subjects, "All Subjects");

    allTopics = normalizeArray(filters.topics);

    populateSelect(topicFilter, allTopics, "All Topics");

    populateSelect(legislationFilter, filters.legislation, "All Legislation");

    populateYearFilter(filters.years);
  } catch (error) {
    console.error("Search filter loading error:", error);

    showSearchMessage(
      error.message || "Unable to load search filters.",
      "error",
    );
  }
}

/* =====================================================
   SUBJECT AND TOPIC DEPENDENCY
===================================================== */

function updateTopicOptions() {
  if (!topicFilter) return;

  const selectedSubjectId = subjectFilter?.value || "";

  const currentTopicId = topicFilter.value;

  let availableTopics = allTopics;

  if (selectedSubjectId) {
    availableTopics = allTopics.filter((topic) => {
      return String(topic.parent_id) === String(selectedSubjectId);
    });
  }

  populateSelect(topicFilter, availableTopics, "All Topics");

  const topicStillExists = availableTopics.some((topic) => {
    return String(topic.id) === String(currentTopicId);
  });

  if (topicStillExists) {
    topicFilter.value = currentTopicId;
  }
}

if (subjectFilter) {
  subjectFilter.addEventListener("change", updateTopicOptions);
}

/* =====================================================
   RESET SEARCH FILTERS
===================================================== */

function resetFilters() {
  if (caseSearchInput) {
    caseSearchInput.value = "";
  }

  if (searchMode) {
    searchMode.value = "all";
  }

  if (courtFilter) {
    courtFilter.value = "";
  }

  if (judgeFilter) {
    judgeFilter.value = "";
  }

  if (subjectFilter) {
    subjectFilter.value = "";
  }

  if (topicFilter) {
    populateSelect(topicFilter, allTopics, "All Topics");
  }

  if (legislationFilter) {
    legislationFilter.value = "";
  }

  if (yearFilter) {
    yearFilter.value = "";
  }

  if (searchResults) {
    searchResults.replaceChildren();
  }

  if (searchResultCount) {
    searchResultCount.textContent = "";
  }

  showSearchMessage(
    "Search filters have been reset. Enter a query or select filters to search.",
  );
}

if (resetSearchFilters) {
  resetSearchFilters.addEventListener("click", resetFilters);
}

/* =====================================================
   SEARCH BUTTON STATE
===================================================== */

function setSearchLoading(isLoading) {
  if (searchButton) {
    searchButton.disabled = isLoading;

    searchButton.textContent = isLoading ? "Searching..." : "Search Cases";
  }

  if (advancedSearchButton) {
    advancedSearchButton.disabled = isLoading;

    advancedSearchButton.textContent = isLoading
      ? "Searching..."
      : "Apply Filters & Search";
  }
}

/* =====================================================
   CASE RESULT CARD
===================================================== */

function createSearchResultCard(item) {
  const card = createElement("article", "result-card");

  const header = createElement(
    "div",
    "flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3",
  );

  const title = createElement(
    "h3",
    "font-bold text-slate-900 text-base md:text-lg leading-relaxed",
    item.title || "Untitled Case",
  );

  const badge = createElement(
    "span",
    "inline-flex items-center w-fit px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold",
    "Published Judgment",
  );

  header.append(title, badge);

  const metadata = createElement(
    "div",
    "mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3",
  );

  const citation = createElement(
    "p",
    "text-sm text-slate-600",
    "Citation: " + (item.citation || "Not available"),
  );

  const court = createElement(
    "p",
    "text-sm text-slate-600",
    "Court: " + (item.court_name || item.court || "Not available"),
  );

  const year = createElement(
    "p",
    "text-sm text-slate-600",
    "Decision Year: " + (item.decision_year || item.year || "Not available"),
  );

  const judges = createElement(
    "p",
    "text-sm text-slate-600",
    "Judge(s): " + (item.judge_names || item.judges || "Not available"),
  );

  metadata.append(citation, court, year, judges);

  const actions = createElement(
    "div",
    "flex flex-wrap items-center gap-3 mt-5 pt-4 border-t border-slate-100",
  );

  const caseId = getCaseId(item);

  const viewLink = createElement(
    "a",
    "inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-600",
  );

  viewLink.textContent = "View Judgment →";

  if (caseId !== null) {
    viewLink.href = "./case-details.html?id=" + encodeURIComponent(caseId);
  } else {
    viewLink.href = "#";
    viewLink.addEventListener("click", (event) => {
      event.preventDefault();
    });
  }

  actions.appendChild(viewLink);

  if (caseId !== null && typeof SavedCaseAPI !== "undefined") {
    const saveButton = createElement(
      "button",
      "inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-700",
    );

    saveButton.type = "button";
    saveButton.dataset.action = "save-case";
    saveButton.dataset.caseId = caseId;

    const alreadySaved = savedCaseIds.has(String(caseId));

    saveButton.textContent = alreadySaved ? "✓ Saved" : "☆ Save Judgment";

    saveButton.disabled = alreadySaved;

    actions.appendChild(saveButton);
  }

  card.append(header, metadata, actions);

  return card;
}

/* =====================================================
   RENDER SEARCH RESULTS
===================================================== */

function renderSearchResults(cases) {
  if (!searchResults) return;

  searchResults.replaceChildren();

  normalizeArray(cases).forEach((item) => {
    const card = createSearchResultCard(item);

    searchResults.appendChild(card);
  });

  if (searchResultCount) {
    searchResultCount.textContent = `${cases.length} result(s)`;
  }

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

/* =====================================================
   ADVANCED CASE SEARCH
===================================================== */

async function performCaseSearch() {
  const query = caseSearchInput?.value.trim() || "";

  const filters = {
    q: query,

    search_mode: searchMode?.value || "all",

    court_id: courtFilter?.value || "",

    judge_id: judgeFilter?.value || "",

    subject_id: subjectFilter?.value || "",

    topic_id: topicFilter?.value || "",

    legislation_id: legislationFilter?.value || "",

    year: yearFilter?.value || "",
  };

  const hasSelectedFilter = Boolean(
    filters.court_id ||
    filters.judge_id ||
    filters.subject_id ||
    filters.topic_id ||
    filters.legislation_id ||
    filters.year,
  );

  if (!query && !hasSelectedFilter) {
    if (searchResults) {
      searchResults.replaceChildren();
    }

    if (searchResultCount) {
      searchResultCount.textContent = "";
    }

    showSearchMessage(
      "Enter a search term or select at least one filter.",
      "error",
    );

    caseSearchInput?.focus();

    return;
  }

  if (searchResults) {
    searchResults.replaceChildren();
  }

  if (searchResultCount) {
    searchResultCount.textContent = "";
  }

  setSearchLoading(true);

  showSearchMessage("Searching published judgments...");

  try {
    const response = await CaseAPI.searchCases(filters);

    if (!response.success) {
      throw new Error(response.message || "Case search failed.");
    }

    const cases = normalizeArray(response.cases);

    if (cases.length === 0) {
      showSearchMessage(
        "No published judgments found. Try different search terms or filters.",
      );

      if (searchResultCount) {
        searchResultCount.textContent = "0 results";
      }

      return;
    }

    showSearchMessage(
      `${cases.length} published judgment(s) found.`,
      "success",
    );

    renderSearchResults(cases);
  } catch (error) {
    console.error("Advanced case search error:", error);

    showSearchMessage(
      error.message || "Unable to search cases. Please try again.",
      "error",
    );
  } finally {
    setSearchLoading(false);
  }
}

/* =====================================================
   SEARCH FORM SUBMISSION
===================================================== */

if (caseSearchForm) {
  caseSearchForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    await performCaseSearch();
  });
}

/* =====================================================
   SAVED CASES
===================================================== */

function getSavedCasesFromResponse(response) {
  if (Array.isArray(response.savedCases)) {
    return response.savedCases;
  }

  if (Array.isArray(response.cases)) {
    return response.cases;
  }

  if (Array.isArray(response.data)) {
    return response.data;
  }

  return [];
}

/* =====================================================
   RENDER SAVED CASES
===================================================== */

function renderSavedCases(cases) {
  if (!savedCasesContainer) return;

  savedCasesContainer.replaceChildren();

  savedCaseIds.clear();

  normalizeArray(cases).forEach((item) => {
    const caseId = getCaseId(item);

    if (caseId !== null) {
      savedCaseIds.add(String(caseId));
    }

    const card = createElement("article", "result-card");

    const title = createElement(
      "h3",
      "font-bold text-slate-900 text-base",
      item.title || "Untitled Case",
    );

    const citation = createElement(
      "p",
      "text-sm text-slate-500 mt-3",
      "Citation: " + (item.citation || "Citation unavailable"),
    );

    const actions = createElement(
      "div",
      "flex flex-wrap items-center gap-4 mt-5 pt-4 border-t border-slate-100",
    );

    const viewLink = createElement(
      "a",
      "text-sm font-semibold text-teal-800 hover:text-teal-600",
      "View Judgment →",
    );

    if (caseId !== null) {
      viewLink.href = "./case-details.html?id=" + encodeURIComponent(caseId);
    }

    actions.appendChild(viewLink);

    if (caseId !== null) {
      const removeButton = createElement(
        "button",
        "text-sm font-semibold text-red-600 hover:text-red-700",
        "Remove from Saved",
      );

      removeButton.type = "button";
      removeButton.dataset.action = "remove-saved-case";
      removeButton.dataset.caseId = caseId;

      actions.appendChild(removeButton);
    }

    card.append(title, citation, actions);

    savedCasesContainer.appendChild(card);
  });

  if (savedCasesCount) {
    savedCasesCount.textContent = cases.length;
  }

  if (cases.length === 0) {
    const emptyMessage = createElement(
      "div",
      "border border-dashed border-slate-300 rounded-xl p-8 text-center",
    );

    const icon = createElement("div", "text-slate-400 mb-3");

    icon.innerHTML = '<i data-lucide="bookmark" class="w-8 h-8 mx-auto"></i>';

    const heading = createElement(
      "h3",
      "font-semibold text-slate-800",
      "No Saved Judgments Yet",
    );

    const description = createElement(
      "p",
      "text-sm text-slate-500 mt-2",
      "Save important judgments from your search results to build your personal research library.",
    );

    emptyMessage.append(icon, heading, description);

    savedCasesContainer.appendChild(emptyMessage);
  }

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

/* =====================================================
   LOAD SAVED CASES
===================================================== */

async function loadSavedCases() {
  try {
    if (typeof SavedCaseAPI === "undefined") {
      showSavedMessage("Saved Cases API is not available.", "error");

      return;
    }

    const response = await SavedCaseAPI.getAll();

    if (!response.success) {
      throw new Error(response.message || "Unable to load saved cases.");
    }

    const cases = getSavedCasesFromResponse(response);

    renderSavedCases(cases);

    showSavedMessage(
      cases.length
        ? `${cases.length} judgment(s) saved in your library.`
        : "Your saved judgment collection is currently empty.",
      "success",
    );
  } catch (error) {
    console.error("Saved cases loading error:", error);

    showSavedMessage(
      error.message || "Unable to load saved judgments.",
      "error",
    );
  }
}

/* =====================================================
   SAVE A CASE
===================================================== */

async function saveCase(caseId, button) {
  if (typeof SavedCaseAPI === "undefined") {
    alert("Saved Cases API is unavailable.");
    return;
  }

  if (!caseId) return;

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const response = await SavedCaseAPI.save(caseId);

    if (!response.success) {
      throw new Error(response.message || "Unable to save this judgment.");
    }

    savedCaseIds.add(String(caseId));

    button.textContent = "✓ Saved";

    await loadSavedCases();
  } catch (error) {
    console.error("Save case error:", error);

    button.disabled = false;
    button.textContent = "☆ Save Judgment";

    alert(error.message || "Unable to save this judgment.");
  }
}

/* =====================================================
   REMOVE A SAVED CASE
===================================================== */

async function removeSavedCase(caseId, button) {
  if (typeof SavedCaseAPI === "undefined") return;

  if (!caseId) return;

  button.disabled = true;
  button.textContent = "Removing...";

  try {
    const response = await SavedCaseAPI.remove(caseId);

    if (!response.success) {
      throw new Error(response.message || "Unable to remove this judgment.");
    }

    savedCaseIds.delete(String(caseId));

    await loadSavedCases();

    showSavedMessage("Judgment removed from your library.", "success");
  } catch (error) {
    console.error("Remove saved case error:", error);

    button.disabled = false;
    button.textContent = "Remove from Saved";

    alert(error.message || "Unable to remove this judgment.");
  }
}

/* =====================================================
   SAVED CASE BUTTON EVENTS
===================================================== */

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) return;

  const action = button.dataset.action;
  const caseId = button.dataset.caseId;

  if (action === "save-case") {
    await saveCase(caseId, button);
  }

  if (action === "remove-saved-case") {
    await removeSavedCase(caseId, button);
  }
});

/* =====================================================
   LOGOUT
===================================================== */

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    try {
      await AuthAPI.logout();

      window.location.href = "./login.html";
    } catch (error) {
      console.error("Logout error:", error);

      alert(error.message || "Logout failed.");

      logoutButton.disabled = false;
    }
  });
}

/* =====================================================
   START DASHBOARD
===================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  initializeDashboardUI();

  await loadUserDashboard();

  await loadSearchFilters();

  await loadSavedCases();
});
