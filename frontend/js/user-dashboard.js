/* =========================================================
   LEXBD — USER RESEARCH WORKSPACE
   Authentication + Case Search + Advanced Filters
   + Saved Judgments + Logout
========================================================= */

(() => {
  "use strict";

  /* =====================================================
     DOM HELPERS
  ===================================================== */

  const $ = (id) => document.getElementById(id);

  const escapeHTML = (value = "") => {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  };

  const showMessage = (element, message, type = "info") => {
    if (!element) return;

    const styles = {
      info: "bg-slate-50 text-slate-600 border-slate-200",
      success: "bg-emerald-50 text-emerald-700 border-emerald-200",
      error: "bg-red-50 text-red-700 border-red-200",
    };

    element.className = `mt-4 rounded-lg border px-4 py-3 text-xs leading-5 ${styles[type] || styles.info}`;
    element.textContent = message;
    element.classList.remove("hidden");
  };

  const hideMessage = (element) => {
    if (!element) return;
    element.textContent = "";
    element.classList.add("hidden");
  };

  const refreshIcons = () => {
    if (window.lucide?.createIcons) {
      window.lucide.createIcons();
    }
  };

  const getArray = (response, ...keys) => {
    if (Array.isArray(response)) return response;

    for (const key of keys) {
      if (Array.isArray(response?.[key])) return response[key];
      if (Array.isArray(response?.data?.[key])) return response.data[key];
    }

    if (Array.isArray(response?.data)) return response.data;
    if (Array.isArray(response?.results)) return response.results;

    return [];
  };

  const getApiBase = () => {
    if (typeof API_BASE_URL !== "undefined") {
      return String(API_BASE_URL).replace(/\/$/, "");
    }

    return "/api";
  };

  const apiFetch = async (path, options = {}) => {
    const response = await fetch(`${getApiBase()}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });

    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      throw new Error(
        data.message || data.error || `Request failed (${response.status})`,
      );
    }

    return data;
  };

  /* =====================================================
     DOM ELEMENTS
  ===================================================== */

  const elements = {
    userName: $("userName"),
    welcomeName: $("welcomeName"),
    userEmail: $("userEmail"),
    sidebarUserName: $("sidebarUserName"),
    accountType: $("accountType"),

    logoutButton: $("logoutButton"),

    caseSearchForm: $("caseSearchForm"),
    caseSearchInput: $("caseSearchInput"),
    searchButton: $("searchButton"),
    advancedSearchButton: $("advancedSearchButton"),
    advancedSearchPanel: $("advancedSearchPanel"),

    searchMode: $("searchMode"),
    courtFilter: $("courtFilter"),
    judgeFilter: $("judgeFilter"),
    subjectFilter: $("subjectFilter"),
    topicFilter: $("topicFilter"),
    legislationFilter: $("legislationFilter"),
    yearFilter: $("yearFilter"),

    resetSearchFilters: $("resetSearchFilters"),

    searchResults: $("searchResults"),
    searchMessage: $("searchMessage"),
    searchResultCount: $("searchResultCount"),

    savedCasesContainer: $("savedCasesContainer"),
    savedCasesMessage: $("savedCasesMessage"),
  };

  const savedCountElements = document.querySelectorAll("#savedCasesCount");

  /* =====================================================
     API AVAILABILITY HELPERS
  ===================================================== */

  const getAuthAPI = () => {
    return typeof AuthAPI !== "undefined" ? AuthAPI : null;
  };

  const getCaseAPI = () => {
    return typeof CaseAPI !== "undefined" ? CaseAPI : null;
  };

  const getCaseFilterAPI = () => {
    return typeof CaseFilterAPI !== "undefined" ? CaseFilterAPI : null;
  };

  const getSavedCaseAPI = () => {
    return typeof SavedCaseAPI !== "undefined" ? SavedCaseAPI : null;
  };

  /* =====================================================
     AUTHENTICATION
  ===================================================== */

  const getUserFromResponse = (response) => {
    return response?.user || response?.data?.user || response?.data || null;
  };

  const loadUserDashboard = async () => {
    try {
      const authAPI = getAuthAPI();

      if (typeof authAPI?.getCurrentUser !== "function") {
        throw new Error("Authentication service is unavailable.");
      }

      const response = await authAPI.getCurrentUser();

      if (response?.success === false || response?.authenticated === false) {
        window.location.href = "./login.html";
        return false;
      }

      const user = getUserFromResponse(response);

      if (!user) {
        window.location.href = "./login.html";
        return false;
      }

      const role = String(user.role || "user").toLowerCase();

      if (role === "admin") {
        window.location.href = "./admin-dashboard.html";
        return false;
      }

      const name = user.name || user.full_name || "Researcher";
      const email = user.email || "";

      if (elements.userName) {
        elements.userName.textContent = name;
      }

      if (elements.welcomeName) {
        elements.welcomeName.textContent = name.split(" ")[0];
      }

      if (elements.sidebarUserName) {
        elements.sidebarUserName.textContent = name;
      }

      if (elements.userEmail) {
        elements.userEmail.textContent = email;
      }

      if (elements.accountType) {
        elements.accountType.textContent =
          role.charAt(0).toUpperCase() + role.slice(1) + " Account";
      }

      return true;
    } catch (error) {
      console.error("Dashboard authentication error:", error);
      window.location.href = "./login.html";
      return false;
    }
  };

  /* =====================================================
     SEARCH FILTERS
  ===================================================== */

  const getOptionValue = (item) => {
    return item.id ?? item.value ?? item.year ?? "";
  };

  const getOptionLabel = (item) => {
    return (
      item.name ||
      item.title ||
      item.label ||
      item.section_name ||
      item.year ||
      String(getOptionValue(item))
    );
  };

  const populateSelect = (select, items, defaultLabel) => {
    if (!select) return;

    const previousValue = select.value;

    select.innerHTML = `<option value="">${escapeHTML(defaultLabel)}</option>`;

    items.forEach((item) => {
      const value = getOptionValue(item);
      const label = getOptionLabel(item);

      if (value === "" || value === null || value === undefined) {
        return;
      }

      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;

      select.appendChild(option);
    });

    if (
      previousValue &&
      [...select.options].some((option) => option.value === previousValue)
    ) {
      select.value = previousValue;
    }
  };

  const loadSearchFilters = async () => {
    try {
      const caseFilterAPI = getCaseFilterAPI();

      let response;

      if (typeof caseFilterAPI?.getAll === "function") {
        response = await caseFilterAPI.getAll();
      } else {
        response = await apiFetch("/cases/filters");
      }

      const filters = response?.filters || response?.data || response;

      populateSelect(elements.courtFilter, filters.courts || [], "All courts");

      populateSelect(elements.judgeFilter, filters.judges || [], "All judges");

      populateSelect(
        elements.subjectFilter,
        filters.subjects || filters.legalSubjects || [],
        "All subjects",
      );

      populateSelect(elements.topicFilter, filters.topics || [], "All topics");

      populateSelect(
        elements.legislationFilter,
        filters.legislation || filters.legislations || [],
        "All legislation",
      );

      const years = filters.years || [];

      populateSelect(
        elements.yearFilter,
        years.map((year) =>
          typeof year === "object" ? year : { year, id: year },
        ),
        "All years",
      );
    } catch (error) {
      console.error("Search filter loading error:", error);

      showMessage(
        elements.searchMessage,
        "Some search filters could not be loaded. You can still search using keywords.",
        "error",
      );
    }
  };

  /* =====================================================
     ADVANCED SEARCH PANEL
  ===================================================== */

  const toggleAdvancedSearch = () => {
    const panel = elements.advancedSearchPanel;

    if (!panel) return;

    panel.classList.toggle("hidden");

    const isOpen = !panel.classList.contains("hidden");

    if (elements.advancedSearchButton) {
      elements.advancedSearchButton.setAttribute(
        "aria-expanded",
        String(isOpen),
      );
    }
  };

  const resetFilters = () => {
    const filterElements = [
      elements.searchMode,
      elements.courtFilter,
      elements.judgeFilter,
      elements.subjectFilter,
      elements.topicFilter,
      elements.legislationFilter,
      elements.yearFilter,
    ];

    filterElements.forEach((element) => {
      if (element) element.value = "";
    });

    if (elements.caseSearchInput) {
      elements.caseSearchInput.value = "";
    }

    hideMessage(elements.searchMessage);

    if (elements.searchResultCount) {
      elements.searchResultCount.textContent = "";
    }

    if (elements.searchResults) {
      elements.searchResults.innerHTML = `
        <div class="py-12 text-center">
          <p class="text-sm font-medium text-slate-600">
            Search filters cleared
          </p>
          <p class="mt-1 text-xs text-slate-400">
            Enter a keyword to start a new search.
          </p>
        </div>
      `;
    }
  };

  /* =====================================================
     CASE SEARCH PARAMETERS
  ===================================================== */

  const getSearchParameters = () => {
    const params = {};

    const keyword = elements.caseSearchInput?.value.trim();

    if (keyword) params.q = keyword;

    const filterMap = {
      search_mode: elements.searchMode,
      court_id: elements.courtFilter,
      judge_id: elements.judgeFilter,
      subject_id: elements.subjectFilter,
      topic_id: elements.topicFilter,
      legislation_id: elements.legislationFilter,
      year: elements.yearFilter,
    };

    Object.entries(filterMap).forEach(([key, element]) => {
      if (element?.value) {
        params[key] = element.value;
      }
    });

    return params;
  };

  const hasSearchCriteria = (params) => {
    return Object.entries(params).some(([key, value]) => {
      return key !== "search_mode" && value !== "";
    });
  };

  /* =====================================================
     CASE DATA HELPERS
  ===================================================== */

  const getCourtName = (item) => {
    return (
      item.court_name || item.court?.name || item.court || "Court not specified"
    );
  };

  const getJudgeNames = (item) => {
    const judges = item.judges || item.case_judges || [];

    if (!Array.isArray(judges)) {
      return "";
    }

    return judges
      .map((judge) => {
        if (typeof judge === "string") return judge;
        return judge.name || judge.judge_name || "";
      })
      .filter(Boolean)
      .join(", ");
  };

  const getParties = (item) => {
    return {
      petitioner: item.petitioner || item.appellant || "",
      respondent: item.respondent || "",
    };
  };

  const getRelevanceLabel = (item) => {
    return item.relevance_reason || item.relevance_label || "";
  };

  /* =====================================================
     CASE RESULT CARD
  ===================================================== */

  const createSearchResultCard = (item) => {
    const id = item.id ?? item.case_id;

    if (!id) return "";

    const title = item.title || item.case_title || "Untitled judgment";
    const citation = item.citation || "Citation not available";
    const court = getCourtName(item);
    const year = item.decision_year || item.year || "";
    const judges = getJudgeNames(item);
    const parties = getParties(item);
    const relevance = getRelevanceLabel(item);

    const detailsUrl = `./case-details.html?id=${encodeURIComponent(id)}`;

    const partyText = [parties.petitioner, parties.respondent]
      .filter(Boolean)
      .join(" v. ");

    return `
      <article
        class="py-6"
        data-case-id="${escapeHTML(id)}">

        <div class="flex flex-col gap-3">

          <div class="flex flex-wrap items-center gap-2">
            ${
              relevance
                ? `
              <span class="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
                ${escapeHTML(relevance)}
              </span>
            `
                : ""
            }

            ${
              year
                ? `
              <span class="text-[11px] font-medium text-slate-400">
                ${escapeHTML(year)}
              </span>
            `
                : ""
            }
          </div>

          <h3 class="font-serif text-lg font-semibold leading-7 text-lex-ink">
            <a href="${detailsUrl}" class="hover:text-lex-navy">
              ${escapeHTML(title)}
            </a>
          </h3>

          <p class="text-xs font-semibold text-lex-green">
            ${escapeHTML(citation)}
          </p>

          <div class="grid gap-x-8 gap-y-2 text-xs text-slate-500 sm:grid-cols-2">
            <div>
              <span class="font-semibold text-slate-700">Court:</span>
              ${escapeHTML(court)}
            </div>

            ${
              partyText
                ? `
              <div>
                <span class="font-semibold text-slate-700">Parties:</span>
                ${escapeHTML(partyText)}
              </div>
            `
                : ""
            }

            ${
              judges
                ? `
              <div class="sm:col-span-2">
                <span class="font-semibold text-slate-700">Bench:</span>
                ${escapeHTML(judges)}
              </div>
            `
                : ""
            }
          </div>

          <div class="mt-2 flex flex-wrap items-center gap-4">
            <a
              href="${detailsUrl}"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-lex-navy hover:text-teal-700">

              View judgment
              <i data-lucide="arrow-up-right" class="h-3.5 w-3.5"></i>
            </a>

            <button
              type="button"
              data-action="save-case"
              data-case-id="${escapeHTML(id)}"
              class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-lex-navy">

              <i data-lucide="bookmark-plus" class="h-3.5 w-3.5"></i>
              Save judgment
            </button>
          </div>
        </div>
      </article>
    `;
  };

  /* =====================================================
     SEARCH RESULTS RENDERING
  ===================================================== */

  const renderEmptyResults = (message) => {
    if (!elements.searchResults) return;

    elements.searchResults.innerHTML = `
      <div class="py-12 text-center">
        <div class="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <i data-lucide="file-search" class="h-5 w-5"></i>
        </div>

        <p class="mt-4 text-sm font-medium text-slate-600">
          No matching judgments found
        </p>

        <p class="mt-1 text-xs text-slate-400">
          ${escapeHTML(message)}
        </p>
      </div>
    `;

    refreshIcons();
  };

  const renderPagination = (pagination) => {
    if (!pagination) return "";

    const currentPage = Number(pagination.currentPage || pagination.page || 1);

    const totalPages = Number(pagination.totalPages || 1);

    if (totalPages <= 1) return "";

    return `
      <div class="flex items-center justify-between border-t border-slate-200 py-5">

        <span class="text-xs text-slate-500">
          Page ${currentPage} of ${totalPages}
        </span>

        <div class="flex items-center gap-2">

          <button
            type="button"
            data-page="${currentPage - 1}"
            ${currentPage <= 1 ? "disabled" : ""}
            class="secondary-btn">
            Previous
          </button>

          <button
            type="button"
            data-page="${currentPage + 1}"
            ${currentPage >= totalPages ? "disabled" : ""}
            class="secondary-btn">
            Next
          </button>

        </div>
      </div>
    `;
  };

  let currentSearchParameters = {};
  let currentPage = 1;

  const renderSearchResults = (response) => {
    const cases = getArray(response, "cases", "results");

    const pagination = response?.pagination || response?.data?.pagination;

    if (!elements.searchResults) return;

    const total = Number(
      pagination?.total ?? pagination?.totalCases ?? cases.length,
    );

    if (elements.searchResultCount) {
      elements.searchResultCount.textContent = `${total.toLocaleString()} result${total === 1 ? "" : "s"}`;
    }

    if (!cases.length) {
      renderEmptyResults("Try another keyword or adjust your filters.");
      return;
    }

    const resultHTML = cases
      .map(createSearchResultCard)
      .filter(Boolean)
      .join("");

    if (!resultHTML) {
      renderEmptyResults("The returned case records could not be displayed.");
      return;
    }

    elements.searchResults.innerHTML =
      resultHTML + renderPagination(pagination);

    refreshIcons();
  };

  /* =====================================================
     PERFORM CASE SEARCH
  ===================================================== */

  const performCaseSearch = async (page = 1) => {
    const params = getSearchParameters();

    if (!hasSearchCriteria(params)) {
      showMessage(
        elements.searchMessage,
        "Enter a keyword or select at least one search filter.",
        "info",
      );
      return;
    }

    // IMPORTANT:
    // CaseAPI may be a top-level const and not a window property.
    const caseAPI = getCaseAPI();

    if (typeof caseAPI?.searchCases !== "function") {
      console.error("CaseAPI.searchCases is not available.");

      showMessage(
        elements.searchMessage,
        "Case search service is unavailable.",
        "error",
      );
      return;
    }

    hideMessage(elements.searchMessage);

    currentSearchParameters = { ...params };
    currentPage = page;

    params.page = page;
    params.limit = 10;

    const originalButtonHTML = elements.searchButton?.innerHTML;

    if (elements.searchButton) {
      elements.searchButton.disabled = true;
      elements.searchButton.innerHTML = `
        <span class="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"></span>
        Searching...
      `;
    }

    try {
      const response = await caseAPI.searchCases(params);

      console.log("LEXBD SEARCH RESPONSE:", response);

      if (!response || response.success === false) {
        throw new Error(
          response?.message || "Search request was unsuccessful.",
        );
      }

      renderSearchResults(response);
    } catch (error) {
      console.error("Case search error:", error);

      renderEmptyResults(
        "An error occurred while searching. Please try again.",
      );

      showMessage(
        elements.searchMessage,
        error.message || "Unable to search cases. Please try again.",
        "error",
      );
    } finally {
      if (elements.searchButton) {
        elements.searchButton.disabled = false;

        elements.searchButton.innerHTML =
          originalButtonHTML ||
          `
            <i data-lucide="search" class="h-4 w-4"></i>
            Search cases
          `;

        refreshIcons();
      }
    }
  };

  /* =====================================================
     SAVED JUDGMENTS
  ===================================================== */

  const getSavedCaseId = (item) => {
    return item.case_id ?? item.caseId ?? item.case?.id ?? item.id;
  };

  const getSavedCaseTitle = (item) => {
    return (
      item.title || item.case_title || item.case?.title || "Untitled judgment"
    );
  };

  const updateSavedCount = (count) => {
    savedCountElements.forEach((element) => {
      element.textContent = Number(count || 0).toLocaleString();
    });
  };

  const renderSavedCases = (response) => {
    const savedCases = getArray(response, "savedCases", "saved_cases", "cases");

    updateSavedCount(savedCases.length);

    if (!elements.savedCasesContainer) return;

    if (!savedCases.length) {
      elements.savedCasesContainer.innerHTML = `
        <div class="py-10 text-center">
          <i data-lucide="bookmark" class="mx-auto h-6 w-6 text-slate-300"></i>

          <p class="mt-3 text-sm font-medium text-slate-600">
            No saved judgments yet
          </p>

          <p class="mt-1 text-xs text-slate-400">
            Save a judgment from your search results to keep it here.
          </p>
        </div>
      `;

      refreshIcons();
      return;
    }

    elements.savedCasesContainer.innerHTML = savedCases
      .map((item) => {
        const caseId = getSavedCaseId(item);

        if (!caseId) return "";

        const title = getSavedCaseTitle(item);

        const citation =
          item.citation || item.case?.citation || "Citation not available";

        const url = `./case-details.html?id=${encodeURIComponent(caseId)}`;

        return `
          <article
            class="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center"
            data-saved-case-id="${escapeHTML(caseId)}">

            <div class="min-w-0">
              <a
                href="${url}"
                class="font-serif text-base font-semibold leading-6 text-lex-ink hover:text-lex-navy">
                ${escapeHTML(title)}
              </a>

              <p class="mt-1 text-xs font-medium text-lex-green">
                ${escapeHTML(citation)}
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-4">
              <a
                href="${url}"
                class="text-xs font-semibold text-lex-navy hover:underline">
                View
              </a>

              <button
                type="button"
                data-action="remove-saved-case"
                data-case-id="${escapeHTML(caseId)}"
                class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-red-600">

                <i data-lucide="bookmark-minus" class="h-3.5 w-3.5"></i>
                Remove
              </button>
            </div>
          </article>
        `;
      })
      .filter(Boolean)
      .join("");

    refreshIcons();
  };

  const loadSavedCases = async () => {
    const savedCaseAPI = getSavedCaseAPI();

    if (typeof savedCaseAPI?.getAll !== "function") {
      updateSavedCount(0);

      showMessage(
        elements.savedCasesMessage,
        "Saved judgments service is not available.",
        "error",
      );

      return;
    }

    try {
      const response = await savedCaseAPI.getAll();

      if (response?.success === false) {
        throw new Error(response.message || "Unable to load saved judgments.");
      }

      hideMessage(elements.savedCasesMessage);
      renderSavedCases(response);
    } catch (error) {
      console.error("Saved judgments loading error:", error);

      showMessage(
        elements.savedCasesMessage,
        error.message || "Could not load saved judgments.",
        "error",
      );
    }
  };

  const saveJudgment = async (caseId, button) => {
    const savedCaseAPI = getSavedCaseAPI();

    if (typeof savedCaseAPI?.save !== "function") {
      showMessage(
        elements.searchMessage,
        "Saved judgments service is unavailable.",
        "error",
      );
      return;
    }

    const originalHTML = button.innerHTML;

    try {
      button.disabled = true;
      button.textContent = "Saving...";

      if (typeof savedCaseAPI.check === "function") {
        const checkResponse = await savedCaseAPI.check(caseId);

        if (
          checkResponse?.saved === true ||
          checkResponse?.data?.saved === true
        ) {
          button.textContent = "Already saved";
          return;
        }
      }

      const response = await savedCaseAPI.save(caseId);

      if (response?.success === false) {
        throw new Error(response.message || "Could not save judgment.");
      }

      button.textContent = "Saved";

      showMessage(
        elements.searchMessage,
        "Judgment saved to your collection.",
        "success",
      );

      await loadSavedCases();
    } catch (error) {
      console.error("Save judgment error:", error);

      button.disabled = false;
      button.innerHTML = originalHTML;

      showMessage(
        elements.searchMessage,
        error.message || "Could not save this judgment.",
        "error",
      );
    }
  };

  const removeSavedJudgment = async (caseId, button) => {
    const savedCaseAPI = getSavedCaseAPI();

    if (typeof savedCaseAPI?.remove !== "function") {
      showMessage(
        elements.savedCasesMessage,
        "Remove saved judgment service is unavailable.",
        "error",
      );
      return;
    }

    const originalHTML = button.innerHTML;

    try {
      button.disabled = true;
      button.textContent = "Removing...";

      const response = await savedCaseAPI.remove(caseId);

      if (response?.success === false) {
        throw new Error(response.message || "Could not remove judgment.");
      }

      showMessage(
        elements.savedCasesMessage,
        "Judgment removed from your saved collection.",
        "success",
      );

      await loadSavedCases();
    } catch (error) {
      console.error("Remove saved judgment error:", error);

      button.disabled = false;
      button.innerHTML = originalHTML;

      showMessage(
        elements.savedCasesMessage,
        error.message || "Could not remove this judgment.",
        "error",
      );
    }
  };

  /* =====================================================
     LOGOUT
  ===================================================== */

  const logout = async () => {
    const authAPI = getAuthAPI();

    if (typeof authAPI?.logout !== "function") {
      window.location.href = "./login.html";
      return;
    }

    if (elements.logoutButton) {
      elements.logoutButton.disabled = true;
    }

    try {
      await authAPI.logout();
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      window.location.href = "./login.html";
    }
  };

  /* =====================================================
     EVENT LISTENERS
  ===================================================== */

  const bindEvents = () => {
    elements.caseSearchForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      performCaseSearch(1);
    });

    elements.advancedSearchButton?.addEventListener("click", () => {
      toggleAdvancedSearch();
    });

    elements.resetSearchFilters?.addEventListener("click", resetFilters);

    elements.searchResults?.addEventListener("click", (event) => {
      const button = event.target.closest('[data-action="save-case"]');

      if (!button) return;

      const caseId = button.dataset.caseId;

      if (caseId) {
        saveJudgment(caseId, button);
      }
    });

    elements.savedCasesContainer?.addEventListener("click", (event) => {
      const button = event.target.closest('[data-action="remove-saved-case"]');

      if (!button) return;

      const caseId = button.dataset.caseId;

      if (caseId) {
        removeSavedJudgment(caseId, button);
      }
    });

    elements.searchResults?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-page]");

      if (!button || button.disabled) return;

      const page = Number(button.dataset.page);

      if (Number.isInteger(page) && page > 0) {
        performCaseSearch(page);
      }
    });

    elements.logoutButton?.addEventListener("click", logout);
  };

  /* =====================================================
     INITIALIZATION
  ===================================================== */

  const initializeDashboard = async () => {
    bindEvents();

    const authenticated = await loadUserDashboard();

    if (!authenticated) return;

    await Promise.allSettled([loadSearchFilters(), loadSavedCases()]);

    refreshIcons();
  };

  document.addEventListener("DOMContentLoaded", initializeDashboard, {
    once: true,
  });
})();
