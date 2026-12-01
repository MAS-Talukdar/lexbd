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

// Show search message
function showSearchMessage(message, type = "info") {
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

// Load current user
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

    // Display user information
    userName.textContent = user.name;
    welcomeName.textContent = user.name;
    userEmail.textContent = user.email;

    if (sidebarUserName) {
      sidebarUserName.textContent = user.name;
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

// Render case search results
function renderSearchResults(cases) {
  searchResults.replaceChildren();

  cases.forEach((item) => {
    const card = document.createElement("article");

    card.className = `
            bg-white
            border border-slate-200
            rounded-xl
            p-5
            hover:border-teal-600
            hover:shadow-sm
            transition
        `;

    const header = document.createElement("div");

    header.className =
      "flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3";

    // Case title
    const title = document.createElement("h3");

    title.className = "font-bold text-slate-900 text-base md:text-lg";

    title.textContent = item.title || "Untitled Case";

    // Case badge
    const badge = document.createElement("span");

    badge.className = `
            inline-flex
            items-center
            w-fit
            px-3
            py-1
            rounded-full
            bg-emerald-50
            text-emerald-800
            text-xs
            font-medium
        `;

    badge.textContent = "Published Judgment";

    // Citation
    const citation = document.createElement("p");

    citation.className = "text-sm text-slate-500 mt-3";

    citation.textContent = item.citation || "Citation unavailable";

    // View Case Link
    const link = document.createElement("a");

    link.href = `./case-details.html?id=${encodeURIComponent(item.id)}`;

    link.className = `
            inline-flex
            items-center
            gap-2
            mt-5
            text-sm
            font-semibold
            text-teal-800
            hover:text-teal-600
            transition
        `;

    link.textContent = "View Judgment →";

    header.append(title, badge);

    card.append(header, citation, link);

    searchResults.appendChild(card);
  });
}

// Search published cases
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
      showSearchMessage("No published cases found. Try another search term.");

      return;
    }

    showSearchMessage(`${cases.length} result(s) found.`, "success");

    renderSearchResults(cases);
  } catch (error) {
    console.error("Case search error:", error);

    showSearchMessage(
      error.message || "Unable to search cases. Please try again.",
      "error",
    );
  } finally {
    searchButton.disabled = false;
    searchButton.textContent = "Search Cases";
  }
});

// Logout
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

// Start dashboard
document.addEventListener("DOMContentLoaded", () => {
  initializeDashboardUI();
  loadUserDashboard();
});
