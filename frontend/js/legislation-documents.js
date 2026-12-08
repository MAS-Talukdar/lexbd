(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  let currentLegislationId = null;
  let currentRole = "user";

  function escapeHTML(value) {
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
  }

  function showDocumentMessage(message, type = "error") {
    const element = $("documentsMessage");
    if (!element) return;

    element.textContent = message;
    element.className = "mb-4 rounded border p-3 text-sm";

    if (type === "success") {
      element.classList.add(
        "border-green-200",
        "bg-green-50",
        "text-green-800",
      );
    } else {
      element.classList.add("border-red-200", "bg-red-50", "text-red-800");
    }

    element.classList.remove("hidden");
  }

  function formatFileSize(bytes) {
    const size = Number(bytes);

    if (!Number.isFinite(size) || size <= 0) return "Unknown size";
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;

    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  }

  function statusBadge(status) {
    const normalized = String(status || "UNVERIFIED").toUpperCase();

    const styles = {
      VERIFIED: "bg-green-100 text-green-800",
      PENDING: "bg-amber-100 text-amber-800",
      UNVERIFIED: "bg-slate-100 text-slate-700",
      REJECTED: "bg-red-100 text-red-800",
    };

    return `
      <span class="inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
        styles[normalized] || styles.UNVERIFIED
      }">
        ${escapeHTML(normalized)}
      </span>
    `;
  }

  function createDocumentsPanel() {
    if ($("legislationDocumentsPanel")) return;

    const panel = document.createElement("section");

    panel.id = "legislationDocumentsPanel";
    panel.className =
      "mb-8 hidden overflow-hidden rounded-md border border-slate-300 border-t-4 border-t-green-700 bg-white shadow-sm";

    panel.innerHTML = `
      <div class="flex flex-col justify-between gap-3 border-b border-slate-300 bg-slate-100 px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <p class="font-mono text-[10px] font-bold uppercase tracking-widest text-green-700">
            Official Legal Documents
          </p>
          <h2 id="documentsHeading" class="mt-1 text-lg font-extrabold text-slate-900">
            Legislation Documents
          </h2>
          <p class="mt-1 text-xs text-slate-500">
            Upload, review and manage official PDF versions of this legislation.
          </p>
        </div>

        <button
          id="closeDocumentsPanel"
          type="button"
          class="rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-100"
        >Close</button>
      </div>

      <div class="p-5">
        <div id="documentsMessage" class="mb-4 hidden rounded border p-3 text-sm" role="status"></div>

        <div class="mb-6 rounded-md border border-slate-200 bg-slate-50 p-4">
          <h3 class="mb-1 text-sm font-bold text-slate-900">Upload a PDF document</h3>
          <p class="mb-4 text-xs leading-5 text-slate-500">
            Maximum file size: 10 MB. Uploaded documents remain pending until an Admin verifies them.
          </p>

          <form id="legislationDocumentForm" class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label for="documentKind" class="mb-1 block text-xs font-bold uppercase text-slate-700">
                Document Type *
              </label>
              <select id="documentKind" required class="w-full rounded border border-slate-300 bg-white px-3 py-2.5 text-sm">
                <option value="ORIGINAL_TEXT">Original Text</option>
                <option value="CONSOLIDATED_TEXT">Consolidated Text</option>
                <option value="AMENDMENT">Amendment</option>
                <option value="OFFICIAL_GAZETTE">Official Gazette</option>
                <option value="TRANSLATION">Translation</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label for="documentTitle" class="mb-1 block text-xs font-bold uppercase text-slate-700">
                Document Title
              </label>
              <input id="documentTitle" maxlength="500" class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm" placeholder="e.g. Official English Text" />
            </div>

            <div>
              <label for="documentSource" class="mb-1 block text-xs font-bold uppercase text-slate-700">
                Source / Publisher
              </label>
              <input id="documentSource" maxlength="250" class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm" placeholder="e.g. Bangladesh Government Press" />
            </div>

            <div>
              <label for="documentPublicationDate" class="mb-1 block text-xs font-bold uppercase text-slate-700">
                Publication Date
              </label>
              <input id="documentPublicationDate" type="date" class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm" />
            </div>

            <div>
              <label for="documentGazetteReference" class="mb-1 block text-xs font-bold uppercase text-slate-700">
                Gazette Reference
              </label>
              <input id="documentGazetteReference" maxlength="1000" class="w-full rounded border border-slate-300 px-3 py-2.5 text-sm" placeholder="Gazette issue, page or reference" />
            </div>

            <div>
              <label for="documentLanguage" class="mb-1 block text-xs font-bold uppercase text-slate-700">
                Language
              </label>
              <select id="documentLanguage" class="w-full rounded border border-slate-300 bg-white px-3 py-2.5 text-sm">
                <option value="en">English</option>
                <option value="bn">Bangla</option>
              </select>
            </div>

            <div class="md:col-span-2">
              <label for="legislationPdfFile" class="mb-1 block text-xs font-bold uppercase text-slate-700">
                PDF File *
              </label>
              <input
                id="legislationPdfFile"
                type="file"
                accept=".pdf,application/pdf"
                required
                class="block w-full rounded border border-slate-300 bg-white px-3 py-2.5 text-sm file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-bold"
              />
              <p class="mt-1 text-xs text-slate-500">Only PDF files up to 10 MB are accepted.</p>
            </div>

            <label class="flex items-center gap-2 text-sm text-slate-700 md:col-span-2">
              <input id="documentIsPrimary" type="checkbox" class="h-4 w-4 rounded border-slate-300" />
              Set this document as the primary PDF
            </label>

            <div class="flex flex-wrap gap-2 border-t border-slate-200 pt-4 md:col-span-2">
              <button id="uploadDocumentButton" type="submit" class="rounded bg-lexnavy-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-lexnavy-800">
                Upload PDF
              </button>
              <button id="resetDocumentForm" type="reset" class="rounded border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-white">
                Reset
              </button>
            </div>
          </form>
        </div>

        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-slate-900">Uploaded Documents</h3>
            <p id="documentsCount" class="mt-1 text-xs text-slate-500">Loading documents...</p>
          </div>

          <button id="refreshDocumentsButton" type="button" class="rounded border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-100">
            Refresh Documents
          </button>
        </div>

        <div id="documentsList" class="divide-y divide-slate-200 rounded-md border border-slate-200">
          <p class="p-6 text-center text-sm text-slate-500">Select a legislation record.</p>
        </div>
      </div>
    `;

    const provisionsPanel = $("provisionsPanel");

    if (provisionsPanel) {
      provisionsPanel.parentNode.insertBefore(panel, provisionsPanel);
    } else {
      document.querySelector("main")?.appendChild(panel);
    }

    $("closeDocumentsPanel").addEventListener("click", closeDocumentsPanel);
    $("refreshDocumentsButton").addEventListener("click", loadDocuments);
    $("legislationDocumentForm").addEventListener("submit", uploadDocument);

    $("resetDocumentForm").addEventListener("click", () => {
      window.setTimeout(() => {
        $("documentLanguage").value = "en";
      }, 0);
    });

    $("documentsList").addEventListener("click", handleDocumentAction);
  }

  function closeDocumentsPanel() {
    $("legislationDocumentsPanel")?.classList.add("hidden");
    currentLegislationId = null;
  }

  async function openDocumentsPanel(id) {
    currentLegislationId = Number(id);

    if (
      !Number.isSafeInteger(currentLegislationId) ||
      currentLegislationId <= 0
    ) {
      return;
    }

    const records = window.legislationRecords || [];
    const item = records.find(
      (record) => Number(record.id) === currentLegislationId,
    );

    $("documentsHeading").textContent = item
      ? `Documents — ${item.title}`
      : `Documents — Legislation #${id}`;

    $("legislationDocumentsPanel").classList.remove("hidden");
    $("provisionsPanel")?.classList.add("hidden");
    $("legislationFormPanel")?.classList.add("hidden");

    $("documentsMessage").classList.add("hidden");
    $("legislationDocumentForm").reset();

    $("legislationDocumentsPanel").scrollIntoView({
      behavior: "smooth",
      block: "start",
    });

    await loadDocuments();
  }

  async function loadDocuments() {
    if (!currentLegislationId) return;

    const list = $("documentsList");
    list.innerHTML = `
      <p class="p-6 text-center text-sm text-slate-500">Loading documents...</p>
    `;

    try {
      const response = await apiRequest(
        `/admin/legislation/${currentLegislationId}/documents`,
      );

      if (!response.success) {
        throw new Error(response.message || "Could not load documents.");
      }

      const documents = Array.isArray(response.documents)
        ? response.documents
        : [];

      $("documentsCount").textContent =
        `${documents.length} document${documents.length === 1 ? "" : "s"} found`;

      renderDocuments(documents);
    } catch (error) {
      list.innerHTML = `
        <p class="p-6 text-center text-sm text-red-700">
          ${escapeHTML(error.message)}
        </p>
      `;
      $("documentsCount").textContent = "Unable to load documents";
    }
  }

  function renderDocuments(documents) {
    const list = $("documentsList");

    if (!documents.length) {
      list.innerHTML = `
        <div class="p-8 text-center">
          <p class="font-semibold text-slate-700">No PDF documents uploaded.</p>
          <p class="mt-1 text-sm text-slate-500">
            Upload the official PDF using the form above.
          </p>
        </div>
      `;
      return;
    }

    list.innerHTML = documents
      .map((doc) => {
        const isPrimary = doc.is_primary === true;
        const isAdmin = currentRole === "admin";

        return `
        <article class="p-4 hover:bg-slate-50">
          <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded bg-slate-100 px-2 py-1 font-mono text-[10px] font-bold text-slate-600">
                  ${escapeHTML(doc.document_kind)}
                </span>
                ${statusBadge(doc.verification_status)}
                ${
                  isPrimary
                    ? '<span class="rounded bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-800">PRIMARY PDF</span>'
                    : ""
                }
              </div>

              <h4 class="mt-2 break-words font-bold text-slate-900">
                ${escapeHTML(doc.title || doc.file_name || "Untitled PDF")}
              </h4>

              <p class="mt-1 break-all text-xs text-slate-500">
                ${escapeHTML(doc.file_name || "PDF document")}
              </p>

              <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>${escapeHTML(formatFileSize(doc.file_size_bytes))}</span>
                <span>Language: ${escapeHTML(doc.language_code || "—")}</span>
                <span>Source: ${escapeHTML(doc.source_name || "Not specified")}</span>
                <span>Uploaded: ${
                  doc.created_at
                    ? escapeHTML(new Date(doc.created_at).toLocaleDateString())
                    : "—"
                }</span>
              </div>

              ${
                doc.official_gazette_reference
                  ? `<p class="mt-2 text-xs text-slate-600">Gazette: ${escapeHTML(doc.official_gazette_reference)}</p>`
                  : ""
              }

              ${
                doc.publication_date
                  ? `<p class="mt-1 text-xs text-slate-600">Publication date: ${escapeHTML(String(doc.publication_date).slice(0, 10))}</p>`
                  : ""
              }
            </div>

            <div class="flex shrink-0 flex-wrap gap-2">
              ${
                doc.file_url
                  ? `<a href="${escapeHTML(doc.file_url)}" target="_blank" rel="noopener noreferrer" class="rounded border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white">View PDF</a>`
                  : ""
              }

              ${
                !isPrimary
                  ? `<button type="button" data-document-action="primary" data-id="${escapeHTML(doc.id)}" class="rounded border border-blue-300 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50">Set Primary</button>`
                  : ""
              }

              ${
                isAdmin && doc.verification_status !== "VERIFIED"
                  ? `<button type="button" data-document-action="verify" data-id="${escapeHTML(doc.id)}" class="rounded border border-green-300 px-3 py-2 text-xs font-semibold text-green-800 hover:bg-green-50">Verify</button>`
                  : ""
              }

              ${
                isAdmin && doc.verification_status !== "REJECTED"
                  ? `<button type="button" data-document-action="reject" data-id="${escapeHTML(doc.id)}" class="rounded border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50">Reject</button>`
                  : ""
              }

              ${
                isAdmin
                  ? `<button type="button" data-document-action="delete" data-id="${escapeHTML(doc.id)}" class="rounded border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Delete</button>`
                  : ""
              }
            </div>
          </div>
        </article>
      `;
      })
      .join("");
  }

  async function uploadDocument(event) {
    event.preventDefault();

    if (!currentLegislationId) {
      showDocumentMessage("Select a legislation record first.");
      return;
    }

    const file = $("legislationPdfFile").files[0];

    if (!file) {
      showDocumentMessage("Please select a PDF file.");
      return;
    }

    if (
      file.type !== "application/pdf" ||
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      showDocumentMessage("Only PDF files are allowed.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showDocumentMessage("PDF file must not exceed 10 MB.");
      return;
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("document_kind", $("documentKind").value);
    formData.append("title", $("documentTitle").value.trim());
    formData.append("source_name", $("documentSource").value.trim());
    formData.append("publication_date", $("documentPublicationDate").value);
    formData.append(
      "official_gazette_reference",
      $("documentGazetteReference").value.trim(),
    );
    formData.append("language_code", $("documentLanguage").value);
    formData.append(
      "is_primary",
      $("documentIsPrimary").checked ? "true" : "false",
    );

    const button = $("uploadDocumentButton");
    button.disabled = true;
    button.textContent = "Uploading...";

    try {
      const response = await apiRequest(
        `/admin/legislation/${currentLegislationId}/documents`,
        {
          method: "POST",
          body: formData,
        },
      );

      if (!response.success) {
        throw new Error(response.message || "PDF upload failed.");
      }

      $("legislationDocumentForm").reset();
      $("documentLanguage").value = "en";

      showDocumentMessage(
        response.message || "PDF uploaded successfully.",
        "success",
      );

      await loadDocuments();
    } catch (error) {
      showDocumentMessage(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Upload PDF";
    }
  }

  async function handleDocumentAction(event) {
    const button = event.target.closest("button[data-document-action]");
    if (!button || !currentLegislationId) return;

    const action = button.dataset.documentAction;
    const documentId = button.dataset.id;

    const labels = {
      primary: "set this PDF as the primary document",
      verify: "verify this PDF",
      reject: "reject this PDF",
      delete: "permanently delete this PDF",
    };

    if (!labels[action]) return;

    if (!window.confirm(`Are you sure you want to ${labels[action]}?`)) {
      return;
    }

    button.disabled = true;

    try {
      let endpoint = `/admin/legislation/${currentLegislationId}/documents/${documentId}`;

      let options;

      if (action === "primary") {
        endpoint += "/primary";
        options = { method: "PATCH" };
      } else if (action === "verify" || action === "reject") {
        endpoint += "/verification";
        options = {
          method: "PATCH",
          body: JSON.stringify({
            status: action === "verify" ? "VERIFIED" : "REJECTED",
          }),
        };
      } else {
        options = { method: "DELETE" };
      }

      const response = await apiRequest(endpoint, options);

      if (!response.success) {
        throw new Error(response.message || "Document action failed.");
      }

      showDocumentMessage(
        response.message || "Document updated successfully.",
        "success",
      );

      await loadDocuments();
    } catch (error) {
      showDocumentMessage(error.message);
      button.disabled = false;
    }
  }

  function addDocumentsButtons() {
    const tbody = $("legislationTableBody");
    if (!tbody) return;

    tbody.querySelectorAll("tr").forEach((row) => {
      const editButton = row.querySelector('button[data-action="edit"]');
      const actionsCell = row.querySelector("td:last-child");

      if (!editButton || !actionsCell) return;
      if (actionsCell.querySelector('[data-action="documents"]')) return;

      const id = editButton.dataset.id;
      const button = document.createElement("button");

      button.type = "button";
      button.dataset.action = "documents";
      button.dataset.id = id;
      button.className =
        "rounded border border-green-300 px-2.5 py-1.5 text-xs font-semibold text-green-800 hover:bg-green-50";
      button.textContent = "Documents";

      actionsCell.querySelector("div")?.appendChild(button);
    });
  }

  function installTableObserver() {
    const tbody = $("legislationTableBody");
    if (!tbody) return;

    addDocumentsButtons();

    const observer = new MutationObserver(() => {
      addDocumentsButtons();
    });

    observer.observe(tbody, {
      childList: true,
      subtree: true,
    });
  }

  function installEvents() {
    $("legislationTableBody")?.addEventListener("click", (event) => {
      const button = event.target.closest('button[data-action="documents"]');
      if (!button) return;

      openDocumentsPanel(button.dataset.id);
    });
  }

  async function initialize() {
    try {
      const response = await AuthAPI.getCurrentUser();

      currentRole = response.user?.role || response.role || "user";

      createDocumentsPanel();
      installEvents();
      installTableObserver();
    } catch (error) {
      console.error(
        "Legislation document interface initialization error:",
        error,
      );
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();
