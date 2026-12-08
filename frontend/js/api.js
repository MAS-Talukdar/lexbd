const API_BASE_URL = "/api";

/**
 * Common API request function
 * Supports both JSON and FormData (PDF/file uploads).
 */
async function apiRequest(endpoint, options = {}) {
  try {
    const headers = {
      ...options.headers,
    };

    const isFormData =
      typeof FormData !== "undefined" && options.body instanceof FormData;

    // Do not set Content-Type manually for FormData.
    // Browser must generate the multipart boundary.
    if (!isFormData && options.body !== undefined && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: "include",
      headers,
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Invalid server response");
    }

    if (!response.ok) {
      throw new Error(
        data.message || `Request failed with status ${response.status}`,
      );
    }

    return data;
  } catch (error) {
    console.error("API Error:", error.message);
    throw error;
  }
}

/**
 * Public Case APIs
 */
const CaseAPI = {
  // Get latest published cases
  getLatestCases: (limit = 6) => {
    return apiRequest(`/cases?limit=${encodeURIComponent(limit)}`);
  },

  // Search published cases
  searchCases: (params = {}) => {
    const query = new URLSearchParams(params);

    return apiRequest(`/cases/search?${query.toString()}`);
  },

  // Get single case details
  getCaseDetails: (id) => {
    return apiRequest(`/cases/${encodeURIComponent(id)}`);
  },
};

/**
 * Court APIs
 */
const CourtAPI = {
  getAll: () => apiRequest("/courts"),
};

/**
 * Judge APIs
 */
const JudgeAPI = {
  getAll: () => apiRequest("/judges"),
};

/**
 * Legal Topic APIs
 */
const TopicAPI = {
  getAll: () => apiRequest("/topics"),
};

/**
 * Legislation APIs
 */
const LegislationAPI = {
  getAll: () => apiRequest("/legislation"),
};

/**
 * Authentication APIs
 */
const AuthAPI = {
  login: (credentials) =>
    apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    }),

  googleLogin: (credential) =>
    apiRequest("/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    }),

  getCurrentUser: () => apiRequest("/auth/me"),

  logout: () =>
    apiRequest("/auth/logout", {
      method: "POST",
    }),

  changePassword: (passwordData) =>
    apiRequest("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(passwordData),
    }),
};

// =====================================
// Admin User Management APIs
// =====================================

const AdminUserAPI = {
  // Get Editors
  getEditors: () => apiRequest("/admin/users?role=editor"),

  // Get Ordinary Users
  getUsers: () => apiRequest("/admin/users?role=user"),

  // Create Editor or User
  createUser: (userData) =>
    apiRequest("/admin/users", {
      method: "POST",
      body: JSON.stringify(userData),
    }),

  // Activate or Deactivate Editor/User
  updateStatus: (userId, isActive) =>
    apiRequest(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({
        is_active: isActive,
      }),
    }),
};

// =====================================
// Saved Cases APIs
// =====================================

const SavedCaseAPI = {
  // Get all saved cases of current user
  getAll: () => apiRequest("/saved-cases"),

  // Check whether a case is saved
  check: (caseId) =>
    apiRequest(`/saved-cases/${encodeURIComponent(caseId)}/check`),

  // Save a case
  save: (caseId) =>
    apiRequest(`/saved-cases/${encodeURIComponent(caseId)}`, {
      method: "POST",
    }),

  // Remove a saved case
  remove: (caseId) =>
    apiRequest(`/saved-cases/${encodeURIComponent(caseId)}`, {
      method: "DELETE",
    }),
};

// =====================================
// Case Search Filter API
// =====================================

const CaseFilterAPI = {
  getAll: () => apiRequest("/cases/filters"),
};
