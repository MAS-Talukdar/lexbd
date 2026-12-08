
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  let currentLegislationId = null;
  let currentLegislationTitle = "";
  let currentRole = "user";
  let isLoading = false;

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    })[char]);
  }

  function showDocumentMessage(message, type = "error") {
    const element = $("documentManagerMessage");
    if (!element) return;

    element.textContent = message;
    element.className = "mb-4 rounded border px-4 py-3 text-sm";

    element.classList.add(
      type === "success"
        ? "border-green-200 bg-green-50 text-green-800"
        : "border-red-200 bg-red-50 text-red-800"
    );

    element.classList.remove("hidden");
  }

  function hideDocumentMessage() {
    $("documentManagerMessage")?.classList.add("hidden");
  }

  function statusBadge(status) {
    const normalized = String(status || "UNVERIFIED").toUpperCase();

    const styles = {
      VERIFIED: "bg-green-100 text-green-800",
      PENDING: "bg-amber-100 text-amber-800",
      REJECTED: "bg-red-100 text-red-800",
      UNVERIFIED: "bg-slate-100 text-slate-700",
    };

    return `
      <span class="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[normalized] || styles.UNVERIFIED
      }">
        ${escapeHTML(normalized)}
      </span>
    `;
  }

  function createDocumentManager() {
    if ($("documentManagerModal")) return;

    const modal = document.createElement("div");

    modal.id = "documentManagerModal";
    modal.className =
      "fixed inset-0 z-[100] hidden overflow-y-auto bg-slate-950/60 p-3 sm:p-6";

    modal.innerHTML = `
      <div class="mx-auto my-4 max-w-5xl overflow-hidden rounded-lg bg-white shadow-2xl">

        <div class="flex flex-col justify-between gap-3 border-b border-slate-200 bg-lexnavy-950 px-5 py-5 text-white sm:flex-row sm:items-center">
          <div>
            <p class="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-400">
              Official Legal Documents
            </p>
            <h2 id="documentManagerTitle" class="mt-1 text-lg font-bold">
              PDF Document Management
            </h2>
            <p class="mt-1 text-xs text-slate-300">
              Upload, review and manage legislation PDFs.
            </p>
          </div>

          <button
            type="button"
            id="closeDocumentManager"
            class="rounded border border-white/30 px-4 py-2 text-sm font-semibold hover:bg-white/10"
          >
            Close
          </button>
        </div>

        <div class="p-5">

          <div
            id="documentManagerMessage"
            class="mb-4 hidden rounded border px-4 py-3 text-sm"
            role="alert"
          ></div>

          <section class="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div class="mb-4">
              <h3 class="font-bold text-lexnavy-950">
                Upload Legislation PDF
              </h3>
              <p class="mt-1 text-xs text-slate-500">
                PDF only. Maximum file size: 10 MB. Uploaded documents require Admin verification before public access.
              </p>
            </div>

            <form id="legislationDocumentForm" class="grid grid-cols-1 gap-4 md:grid-cols-2">

              <div>
                <label for="pdfDocumentKind" class="mb-1 block text-xs font-bold text-slate-700">
                  Document Type *
                </label>
                <select
                  id="pdfDocumentKind"
                  name="document_kind"
                  required
                  class="w-full rounded border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="OFFICIAL_TEXT">Official Text</option>
                  <option value="GAZETTE">Official Gazette</option>
                  <option value="AMENDMENT">Amendment</option>
                  <option value="CONSOLIDATED_TEXT">Consolidated Text</option>
                  <option value="TRANSLATION">Translation</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div>
                <label for="pdfDocumentTitle" class="mb-1 block text-xs font-bold text-slate-700">
                  Document Title
                </label>
                <input
                  id="pdfDocumentTitle"
                  name="title"
                  maxlength="500"
                  class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm"
                  placeholder="e.g. Official English Text"
                />
              </div>

              <div>
                <label for="pdfSourceName" class="mb-1 block text-xs font-bold text-slate-700">
                  Source Name
                </label>
                <input
                  id="pdfSourceName"
                  name="source_name"
                  maxlength="255"
                  class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm"
                  placeholder="e.g. Bangladesh Government Press"
                />
              </div>

              <div>
                <label for="pdfPublicationDate" class="mb-1 block text-xs font-bold text-slate-700">
                  Publication Date
                </label>
                <input
                  id="pdfPublicationDate"
                  name="publication_date"
                  type="date"
                  class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label for="pdfLanguage" class="mb-1 block text-xs font-bold text-slate-700">
                  Language
                </label>
                <select
                  id="pdfLanguage"
                  name="language_code"
                  class="w-full rounded border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="en">English</option>
                  <option value="bn">Bangla</option>
                </select>
              </div>

              <div>
                <label for="pdfGazetteReference" class="mb-1 block text-xs font-bold text-slate-700">
                  Gazette Reference
                </label>
                <input
                  id="pdfGazetteReference"
                  name="official_gazette_reference"
                  maxlength="500"
                  class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm"
                  placeholder="Optional reference"
                />
              </div>

              <div class="md:col-span-2">
                <label for="legislationPdfFile" class="mb-1 block text-xs font-bold text-slate-700">
                  Select PDF File *
                </label>
                <input
                  id="legislationPdfFile"
                  name="file"
                  type="file"
                  accept=".pdf,application/pdf"
                  required
                  class="w-full rounded border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>

              <div class="md:col-span-2">
                <label class="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    id="pdfIsPrimary"
                    name="is_primary"
                    type="checkbox"
                    value="true"
                    class="h-4 w-4 rounded border-slate-300"
                  />
                  Set this document as the primary PDF
                </label>
              </div>

              <div class="md:col-span-2">
                <button
                  id="uploadLegislationPdfButton"
                  type="submit"
                  class="rounded bg-lexnavy-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-lexnavy-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Upload PDF
                </button>
              </div>
            </form>
          </section>

          <section>
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 class="font-bold text-lexnavy-950">
                  Uploaded Documents
                </h3>
                <p id="documentCount" class="mt-1 text-xs text-slate-500">
                  Loading documents...
                </p>
              </div>

              <button
                type="button"
                id="refreshDocumentsButton"
                class="rounded border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Refresh
              </button>
            </div>

            <div id="legislationDocumentsList" class="space-y-3">
              <p class="rounded border border-slate-200 p-5 text-center text-sm text-slate-500">
                Loading documents...
              </p>
            </div>
          </section>

          <div class="mt-6 border-t border-slate-200 pt-4">
            <p class="text-xs leading-6 text-slate-500">
              Public access rule: only VERIFIED PDF documents belonging to PUBLISHED legislation are publicly accessible.
            </p>
          </div>

        </div>
      </div>
    `;

    document.body.appendChild(modal);

    $("closeDocumentManager").addEventListener("click", closeDocumentManager);

    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        closeDocumentManager();
      }
    });

    $("refreshDocumentsButton").addEventListener(
      "click",
      loadLegislationDocuments
    );

    $("legislationDocumentForm").addEventListener(
      "submit",
      uploadLegislationDocument
    );

    $("legislationDocumentsList").addEventListener(
      "click",
      handleDocumentAction
    );
  }

  function openDocumentManager(id, title) {
    currentLegislationId = Number(id);
    currentLegislationTitle = title || `Legislation #${id}`;

    $("documentManagerTitle").textContent =
      `PDF Documents — ${currentLegislationTitle}`;

    $("documentManagerModal").classList.remove("hidden");
    document.body.classList.add("overflow-hidden");

    hideDocumentMessage();
    $("legislationDocumentForm").reset();

    $("legislationDocumentsList").innerHTML = `
      <p class="rounded border border-slate-200 p-5 text-center text-sm text-slate-500">
        Loading documents...
      </p>
    `;

    loadLegislationDocuments();
  }

  function closeDocumentManager() {
    $("documentManagerModal")?.classList.add("hidden");
    document.body.classList.remove("overflow-hidden");
    currentLegislationId = null;
  }

  async function loadLegislationDocuments() {
    if (!currentLegislationId || isLoading) return;

    isLoading = true;

    const list = $("legislationDocumentsList");
    $("documentCount").textContent = "Loading...";

    list.innerHTML = `
      <p class="rounded border border-slate-200 p-5 text-center text-sm text-slate-500">
        Loading uploaded PDFs...
      </p>
    `;

    try {
      const response = await apiRequest(
        `/admin/legislation/${currentLegislationId}/documents`
      );

      if (!response.success) {
        throw new Error(response.message || "Could not load PDF documents.");
      }

      const documents = Array.isArray(response.documents)
        ? response.documents
        : [];

      $("documentCount").textContent =
        `${documents.length} document(s)`;

      renderDocuments(documents);

    } catch (error) {
      list.innerHTML = `
        <p class="rounded border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          ${escapeHTML(error.message)}
        </p>
      `;

      $("documentCount").textContent = "Unable to load documents.";

    } finally {
      isLoading = false;
    }
  }

  function renderDocuments(documents) {
    const list = $("legislationDocumentsList");

    if (!documents.length) {
      list.innerHTML = `
        <div class="rounded-lg border border-dashed border-slate-300 p-8 text-center">
          <p class="font-semibold text-slate-700">
            No PDF documents uploaded yet.
          </p>
          <p class="mt-1 text-sm text-slate-500">
            Upload the official PDF of this legislation using the form above.
          </p>
        </div>
      `;
      return;
    }

    list.innerHTML = documents.map((document) => {
      const isAdmin = currentRole === "admin";

      const fileSize = document.file_size_bytes
        ? `${(Number(document.file_size_bytes) / (1024 * 1024)).toFixed(2)} MB`
        : "Size unavailable";

      const date = document.created_at
        ? new Date(document.created_at).toLocaleDateString()
        : "—";

      return `
        <article class="rounded-lg border border-slate-200 p-4 hover:border-slate-300">

          <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded bg-slate-100 px-2 py-1 font-mono text-[10px] font-bold text-slate-600">
                  ${escapeHTML(document.document_kind)}
                </span>

                ${statusBadge(document.verification_status)}

                ${
                  document.is_primary
                    ? '<span class="rounded bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-800">PRIMARY</span>'
                    : ""
                }
              </div>

              <h4 class="mt-2 break-words font-bold text-lexnavy-950">
                ${escapeHTML(document.title || document.file_name || "Untitled PDF")}
              </h4>

              <p class="mt-1 break-all text-xs text-slate-500">
                ${escapeHTML(document.file_name || "PDF document")}
              </p>

              <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>${escapeHTML(fileSize)}</span>
                <span>${escapeHTML(document.language_code || "en")}</span>
                <span>Uploaded: ${escapeHTML(date)}</span>
              </div>

              ${
                document.source_name
                  ? `<p class="mt-2 text-xs text-slate-600">Source: ${escapeHTML(document.source_name)}</p>`
                  : ""
              }

              ${
                document.official_gazette_reference
                  ? `<p class="mt-1 text-xs text-slate-600">Gazette: ${escapeHTML(document.official_gazette_reference)}</p>`
                  : ""
              }
            </div>

            <div class="flex shrink-0 flex-wrap gap-2">

              ${
                document.file_url
                  ? `
                    <a
                      href="${escapeHTML(document.file_url)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="rounded bg-lexnavy-950 px-3 py-2 text-xs font-semibold text-white hover:bg-lexnavy-800"
                    >
                      Open PDF
                    </a>
                  `
                  : ""
              }

              ${
                !document.is_primary
                  ? `
                    <button
                      type="button"
                      data-document-action="primary"
                      data-document-id="${escapeHTML(document.id)}"
                      class="rounded border border-blue-300 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                    >
                      Set Primary
                    </button>
                  `
                  : ""
              }

              ${
                isAdmin && document.verification_status !== "VERIFIED"
                  ? `
                    <button
                      type="button"
                      data-document-action="verify"
                      data-document-id="${escapeHTML(document.id)}"
                      class="rounded border border-green-300 px-3 py-2 text-xs font-semibold text-green-800 hover:bg-green-50"
                    >
                      Verify
                    </button>
                  `
                  : ""
              }

              ${
                isAdmin && document.verification_status !== "REJECTED"
                  ? `
                    <button
                      type="button"
                      data-document-action="reject"
                      data-document-id="${escapeHTML(document.id)}"
                      class="rounded border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                    >
                      Reject
                    </button>
                  `
                  : ""
              }

              ${
                isAdmin
                  ? `
                    <button
                      type="button"
                      data-document-action="delete"
                      data-document-id="${escapeHTML(document.id)}"
                      class="rounded border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  `
                  : ""
              }

            </div>
          </div>
        </article>
      `;
    }).join("");
  }

  async function uploadLegislationDocument(event) {
    event.preventDefault();

    if (!currentLegislationId) {
      showDocumentMessage("No legislation record selected.");
      return;
    }

    const form = $("legislationDocumentForm");
    const fileInput = $("legislationPdfFile");
    const file = fileInput.files[0];

    if (!file) {
      showDocumentMessage("Please select a PDF file.");
      return;
    }

    if (
      file.type !== "application/pdf" ||
      !/\.pdf$/i.test(file.name)
    ) {
      showDocumentMessage("Only PDF files are allowed.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showDocumentMessage("PDF file must not exceed 10 MB.");
      return;
    }

    const button = $("uploadLegislationPdfButton");
    button.disabled = true;
    button.textContent = "Uploading...";

    hideDocumentMessage();

    try {
      const formData = new FormData(form);

      // Explicit checkbox value for the backend.
      formData.set(
        "is_primary",
        $("pdfIsPrimary").checked ? "true" : "false"
      );

      const response = await apiRequest(
        `/admin/legislation/${currentLegislationId}/documents`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.success) {
        throw new Error(response.message || "PDF upload failed.");
      }

      form.reset();

      showDocumentMessage(
        response.message || "PDF uploaded successfully.",
        "success"
      );

      await loadLegislationDocuments();

    } catch (error) {
      showDocumentMessage(error.message);

    } finally {
      button.disabled = false;
      button.textContent = "Upload PDF";
    }
  }

  async function handleDocumentAction(event) {
    const button = event.target.closest("button[data-document-action]");
    if (!button) return;

    const action = button.dataset.documentAction;
    const documentId = button.dataset.documentId;

    if (!currentLegislationId || !documentId) return;

    const actionLabels = {
      primary: "set this PDF as the primary document",
      verify: "verify this PDF",
      reject: "reject this PDF",
      delete: "permanently delete this PDF",
    };

    if (!window.confirm(`Are you sure you want to ${actionLabels[action]}?`)) {
      return;
    }

    button.disabled = true;

    try {
      let response;

      const base =
        `/admin/legislation/${currentLegislationId}/documents/${documentId}`;

      if (action === "primary") {
        response = await apiRequest(`${base}/primary`, {
          method: "PATCH",
        });
      }

      if (action === "verify" || action === "reject") {
        response = await apiRequest(`${base}/verification`, {
          method: "PATCH",
          body: JSON.stringify({
            status: action === "verify" ? "VERIFIED" : "REJECTED",
          }),
        });
      }

      if (action === "delete") {
        response = await apiRequest(base, {
          method: "DELETE",
        });
      }

      if (!response?.success) {
        throw new Error(response?.message || "Document action failed.");
      }

      showDocumentMessage(
        response.message || "Document updated successfully.",
        "success"
      );

      await loadLegislationDocuments();

    } catch (error) {
      showDocumentMessage(error.message);
      button.disabled = false;
    }
  }

  function addDocumentButtons() {
    const tbody = $("legislationTableBody");
    if (!tbody) return;

    tbody.querySelectorAll("tr").forEach((row) => {
      const actionContainer = row.querySelector("td:last-child > div");
      if (!actionContainer) return;

      if (actionContainer.querySelector('[data-action="documents"]')) {
        return;
      }

      const editButton = actionContainer.querySelector('[data-action="edit"]');
      const legislationId = editButton?.dataset.id;

      if (!legislationId) return;

      const title = row.querySelector("td:first-child p")?.textContent?.trim()
        || `Legislation #${legislationId}`;

      const button = document.createElement("button");

      button.type = "button";
      button.dataset.action = "documents";
      button.dataset.id = legislationId;
      button.className =
        "rounded border border-indigo-300 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50";
      button.textContent = "PDF Documents";
      button.title = "Manage legislation PDF documents";

      button.addEventListener("click", () => {
        openDocumentManager(legislationId, title);
      });

      actionContainer.appendChild(button);
    });
  }

  async function initializeDocumentManager() {
    createDocumentManager();

    try {
      const response = await AuthAPI.getCurrentUser();

      if (!response.authenticated) return;

      currentRole = String(
        response.user?.role || response.role || "user"
      ).toLowerCase();

      const tbody = $("legislationTableBody");

      if (!tbody) return;

      // Existing legislation rows are rendered by admin-legislation.js.
      // Observe the table so the PDF button is added after every render.
      const observer = new MutationObserver(addDocumentButtons);

      observer.observe(tbody, {
        childList: true,
        subtree: true,
      });

      addDocumentButtons();

    } catch (error) {
      console.error("PDF manager initialization error:", error);
    }
  }

  initializeDocumentManager();
})();
