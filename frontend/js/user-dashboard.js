
const userName = document.getElementById("userName");
const welcomeName = document.getElementById("welcomeName");
const userEmail = document.getElementById("userEmail");
const sidebarUserName = document.getElementById("sidebarUserName");
const accountType = document.getElementById("accountType");

const logoutButton = document.getElementById("logoutButton");

const caseSearchForm = document.getElementById("caseSearchForm");
const caseSearchInput = document.getElementById("caseSearchInput");
const searchButton = document.getElementById("searchButton");

const searchResults = document.getElementById("searchResults");
const searchMessage = document.getElementById("searchMessage");

// Saved Cases elements
const savedCasesContainer = document.getElementById("savedCasesContainer");
const savedCasesMessage = document.getElementById("savedCasesMessage");
const savedCasesCount = document.getElementById("savedCasesCount");

let currentUser = null;

// Initialize icons and year
function initializeDashboardUI() {
  if (window.lucide) {
    lucide.createIcons();
  }

  const currentYear = document.getElementById("currentYear");

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }
}

// Refresh Lucide icons after dynamic rendering
function refreshIcons() {
  if (window.lucide) {
    lucide.createIcons();
  }
}

// Show search message
function showSearchMessage(message, type = "info") {
  if (!searchMessage) return;

  searchMessage.textContent = message;
  searchMessage.className = "mt-5 text-sm";

  if (type === "error") {
    searchMessage.classList.add("text-red-600");
  } else if (type === "success") {
    searchMessage.classList.add("text-teal-700");
  } else {
    searchMessage.classList.add("text-slate-500");
  }
}

// Show Saved Cases message
function showSavedCasesMessage(message, type = "info") {
  if (!savedCasesMessage) return;

  savedCasesMessage.textContent = message;
  savedCasesMessage.className = "text-sm";

  if (type === "error") {
    savedCasesMessage.classList.add("text-red-600");
  } else if (type === "success") {
    savedCasesMessage.classList.add("text-teal-700");
  } else {
    savedCasesMessage.classList.add("text-slate-500");
  }
}

// Load current user
async function loadUserDashboard() {
  try {
    const response = await AuthAPI.getCurrentUser();

    if (!response.success || !response.user) {
      window.location.href = "./login.html";
      return;
    }

    const user = response.user;
    currentUser = user;

    // Admin should use Admin Dashboard
    if (user.role === "admin") {
      window.location.href = "./admin-dashboard.html";
      return;
    }

    // Display user information
    if (userName) userName.textContent = user.name;
    if (welcomeName) welcomeName.textContent = user.name;
    if (userEmail) userEmail.textContent = user.email;

    if (sidebarUserName) {
      sidebarUserName.textContent = user.name;
    }

    if (accountType) {
      accountType.textContent =
        user.role === "editor" ? "Editor Account" : "Registered User";
    }

    // Load user's saved cases
    await loadSavedCases();

  } catch (error) {
    console.error("Dashboard authentication error:", error);
    window.location.href = "./login.html";
  }
}

// Create a reusable case card
function createCaseCard(item, options = {}) {
  const { showRemoveButton = false, showSaveButton = false } = options;

  const card = document.createElement("article");

  card.className =
    "bg-white border border-slate-200 rounded-xl p-5 hover:border-teal-600 hover:shadow-sm transition";

  const header = document.createElement("div");

  header.className =
    "flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3";

  const title = document.createElement("h3");

  title.className = "font-bold text-slate-900 text-base md:text-lg";
  title.textContent = item.title || "Untitled Case";

  const badge = document.createElement("span");

  badge.className =
    "inline-flex items-center w-fit px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-medium";

  badge.textContent = "Published Judgment";

  const citation = document.createElement("p");

  citation.className = "text-sm text-slate-500 mt-3";
  citation.textContent = item.citation || "Citation unavailable";

  const actionContainer = document.createElement("div");

  actionContainer.className = "flex flex-wrap items-center gap-3 mt-5";

  const viewLink = document.createElement("a");

  viewLink.href = `./case-details.html?id=${encodeURIComponent(item.case_id || item.id)}`;

  viewLink.className =
    "inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-600 transition";

  viewLink.textContent = "View Judgment →";

  actionContainer.appendChild(viewLink);

  // Save button in search results
  if (showSaveButton) {
    const saveButton = document.createElement("button");

    saveButton.type = "button";
    saveButton.className =
      "inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-teal-700 text-teal-800 hover:bg-teal-50 text-sm font-medium transition";

    saveButton.textContent = "Save Judgment";

    saveButton.addEventListener("click", async () => {
      await saveCase(item.id, saveButton);
    });

    actionContainer.appendChild(saveButton);
  }

  // Remove button in Saved Cases
  if (showRemoveButton) {
    const removeButton = document.createElement("button");

    removeButton.type = "button";
    removeButton.className =
      "inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-sm font-medium transition";

    removeButton.textContent = "Remove";

    removeButton.addEventListener("click", async () => {
      await removeSavedCase(item.case_id, removeButton);
    });

    actionContainer.appendChild(removeButton);
  }

  header.append(title, badge);
  card.append(header, citation, actionContainer);

  return card;
}

// Render search results
async function renderSearchResults(cases) {
  if (!searchResults) return;

  searchResults.replaceChildren();

  for (const item of cases) {
    const card = createCaseCard(item, { showSaveButton: true });
    searchResults.appendChild(card);

    // Check whether the case is already saved
    try {
      const response = await SavedCaseAPI.check(item.id);

      const saveButton = card.querySelector("button");

      if (saveButton && response.saved) {
        saveButton.textContent = "Already Saved";
        saveButton.disabled = true;
        saveButton.classList.add("opacity-60", "cursor-not-allowed");
      }
    } catch (error) {
      console.error("Saved case check error:", error);
    }
  }
}

// Search published cases
if (caseSearchForm) {
  caseSearchForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const query = caseSearchInput.value.trim();

    if (!query) {
      searchResults.replaceChildren();

      showSearchMessage("Please enter a search term.", "error");

      caseSearchInput.focus();
      return;
    }

    searchResults.replaceChildren();

    searchButton.disabled = true;
    searchButton.textContent = "Searching...";

    showSearchMessage("Searching published cases...");

    try {
      const response = await CaseAPI.searchCases({
        q: query,
      });

      const cases = response.cases || [];

      if (cases.length === 0) {
        showSearchMessage(
          "No published cases found. Try another search term."
        );
        return;
      }

      showSearchMessage(`${cases.length} result(s) found.`, "success");

      await renderSearchResults(cases);

    } catch (error) {
      console.error("Case search error:", error);

      showSearchMessage(
        error.message || "Unable to search cases. Please try again.",
        "error"
      );

    } finally {
      searchButton.disabled = false;
      searchButton.textContent = "Search Cases";
    }
  });
}

// Save a judgment
async function saveCase(caseId, button) {
  if (!caseId) return;

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const response = await SavedCaseAPI.save(caseId);

    button.textContent = "Already Saved";
    button.classList.add("opacity-60", "cursor-not-allowed");

    showSearchMessage(
      response.message || "Judgment saved successfully.",
      "success"
    );

    await loadSavedCases();

  } catch (error) {
    console.error("Save case error:", error);

    button.disabled = false;
    button.textContent = "Save Judgment";

    showSearchMessage(
      error.message || "Could not save this judgment.",
      "error"
    );
  }
}

// Load Saved Cases
async function loadSavedCases() {
  if (!savedCasesContainer) return;

  savedCasesContainer.replaceChildren();

  showSavedCasesMessage("Loading saved judgments...");

  try {
    const response = await SavedCaseAPI.getAll();

    const savedCases = response.savedCases || [];

    if (savedCasesCount) {
      savedCasesCount.textContent = savedCases.length;
    }

    if (savedCases.length === 0) {
      showSavedCasesMessage("You have not saved any judgments yet.");

      const emptyState = document.createElement("div");

      emptyState.className =
        "bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center";

      const icon = document.createElement("div");

      icon.className = "text-teal-700 mb-3";
      icon.innerHTML = '<i data-lucide="bookmark" class="w-8 h-8 mx-auto"></i>';

      const heading = document.createElement("h3");

      heading.className = "font-semibold text-slate-800";
      heading.textContent = "Your research library is empty";

      const description = document.createElement("p");

      description.className = "text-sm text-slate-500 mt-2";
      description.textContent =
        "Search for judgments and save important cases to access them here.";

      emptyState.append(icon, heading, description);

      savedCasesContainer.appendChild(emptyState);

      refreshIcons();
      return;
    }

    showSavedCasesMessage(
      `${savedCases.length} saved judgment(s).`,
      "success"
    );

    savedCases.forEach((item) => {
      const card = createCaseCard(item, { showRemoveButton: true });
      savedCasesContainer.appendChild(card);
    });

    refreshIcons();

  } catch (error) {
    console.error("Load saved cases error:", error);

    showSavedCasesMessage(
      error.message || "Unable to load saved judgments.",
      "error"
    );
  }
}

// Remove a saved judgment
async function removeSavedCase(caseId, button) {
  if (!caseId) return;

  const confirmed = window.confirm(
    "Are you sure you want to remove this judgment from your Saved Cases?"
  );

  if (!confirmed) return;

  button.disabled = true;
  button.textContent = "Removing...";

  try {
    await SavedCaseAPI.remove(caseId);

    await loadSavedCases();

    showSavedCasesMessage("Judgment removed successfully.", "success");

  } catch (error) {
    console.error("Remove saved case error:", error);

    button.disabled = false;
    button.textContent = "Remove";

    showSavedCasesMessage(
      error.message || "Could not remove this judgment.",
      "error"
    );
  }
}

// Logout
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

// Start dashboard
document.addEventListener("DOMContentLoaded", () => {
  initializeDashboardUI();
  loadUserDashboard();
});
