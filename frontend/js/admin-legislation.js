
const $ = (id) => document.getElementById(id);

const formPanel = $("legislationFormPanel");
const legislationForm = $("legislationForm");
const provisionsPanel = $("provisionsPanel");
const provisionForm = $("provisionForm");
const provisionFormWrap = $("provisionFormWrap");

let legislationRecords = [];
let currentLegislationId = null;
let currentProvisions = [];

$("currentYear").textContent = new Date().getFullYear();

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showMessage(message, type = "error") {
  const element = $("pageMessage");

  element.textContent = message;
  element.className = "mb-6 rounded-md border p-4 text-sm";

  if (type === "success") {
    element.classList.add("border-green-200", "bg-green-50", "text-green-800");
  } else {
    element.classList.add("border-red-200", "bg-red-50", "text-red-800");
  }

  element.classList.remove("hidden");
}

function showProvisionMessage(message, type = "error") {
  const element = $("provisionsMessage");

  element.textContent = message;
  element.className = "border-b border-slate-200 px-5 py-3 text-sm";

  element.classList.add(
    type === "success" ? "bg-green-50" : "bg-red-50",
    type === "success" ? "text-green-800" : "text-red-800"
  );

  element.classList.remove("hidden");
}

function hideMessage() {
  $("pageMessage").classList.add("hidden");
}

function statusBadge(status) {
  const styles = {
    DRAFT: "bg-amber-50 text-amber-800",
    PUBLISHED: "bg-green-50 text-green-800",
    ARCHIVED: "bg-slate-200 text-slate-700",
    REPEALED: "bg-red-50 text-red-800",
    EXPIRED: "bg-slate-100 text-slate-700"
  };

  const normalized = String(status || "UNKNOWN").toUpperCase();
  const style = styles[normalized] || "bg-slate-100 text-slate-700";

  return `<span class="rounded-full px-2.5 py-1 text-xs font-semibold ${style}">${escapeHTML(normalized)}</span>`;
}

function getLegislationArray(response) {
  if (Array.isArray(response.legislation)) return response.legislation;
  if (Array.isArray(response.records)) return response.records;
  if (Array.isArray(response.items)) return response.items;
  if (Array.isArray(response.data)) return response.data;
  return [];
}

function getProvisionArray(response) {
  if (Array.isArray(response.provisions)) return response.provisions;
  if (Array.isArray(response.items)) return response.items;
  return [];
}

function resetLegislationForm() {
  legislationForm.reset();
  $("legislationId").value = "";
  $("jurisdiction").value = "Bangladesh";
  $("legislationFormTitle").textContent = "Add Legislation";
  $("saveLegislationButton").textContent = "Save Draft";
}

function openNewLegislationForm() {
  resetLegislationForm();
  formPanel.classList.remove("hidden");
  provisionsPanel.classList.add("hidden");

  formPanel.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function closeLegislationForm() {
  formPanel.classList.add("hidden");
}

function getLegislationPayload() {
  const optionalNumber = (id) => {
    const value = $(id).value.trim();
    return value ? Number(value) : null;
  };

  const optionalDate = (id) => $(id).value || null;

  return {
    title: $("legislationTitle").value.trim(),
    short_title: $("shortTitle").value.trim() || null,
    document_type: $("documentType").value,
    document_number: $("documentNumber").value.trim() || null,
    year: Number($("legislationYear").value),
    jurisdiction: $("jurisdiction").value.trim(),
    jurisdiction_id: optionalNumber("jurisdictionId"),
    enactment_date: optionalDate("enactmentDate"),
    commencement_date: optionalDate("commencementDate"),
    repeal_date: optionalDate("repealDate"),
    official_gazette_reference: $("gazetteReference").value.trim() || null,
    source_url: $("sourceUrl").value.trim()
  };
}

async function loadLegislation() {
  const tbody = $("legislationTableBody");

  tbody.innerHTML = `
    <tr>
      <td colspan="6" class="px-5 py-10 text-center text-slate-500">
        Loading legislation records...
      </td>
    </tr>
  `;

  try {
    const response = await apiRequest("/admin/legislation");

    if (!response.success) {
      throw new Error(response.message || "Unable to load legislation.");
    }

    legislationRecords = getLegislationArray(response);
    renderLegislation();
  } catch (error) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="px-5 py-10 text-center text-red-700">
          ${escapeHTML(error.message)}
        </td>
      </tr>
    `;
  }
}

function renderLegislation() {
  const tbody = $("legislationTableBody");
  const search = $("searchLegislation").value.trim().toLowerCase();
  const status = $("statusFilter").value;

  const filtered = legislationRecords.filter((item) => {
    const searchable = [
      item.title,
      item.short_title,
      item.document_number,
      item.year,
      item.document_type
    ].join(" ").toLowerCase();

    const matchesSearch = !search || searchable.includes(search);
    const matchesStatus = !status ||
      String(item.publication_status || "").toUpperCase() === status;

    return matchesSearch && matchesStatus;
  });

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="px-5 py-10 text-center text-slate-500">
          No legislation records found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map((item) => {
    const verified = item.is_verified === true;

    return `
      <tr class="hover:bg-slate-50">
        <td class="px-5 py-4">
          <p class="font-semibold text-lexnavy-950">
            ${escapeHTML(item.title)}
          </p>
          <p class="mt-1 text-xs text-slate-500">
            ${escapeHTML(item.document_number || item.short_title || "No document number")}
          </p>
        </td>

        <td class="px-5 py-4 text-xs font-semibold text-slate-700">
          ${escapeHTML(item.document_type || "UNCLASSIFIED")}
        </td>

        <td class="px-5 py-4 font-mono text-sm">
          ${escapeHTML(item.year || "—")}
        </td>

        <td class="px-5 py-4">
          ${statusBadge(item.publication_status)}
        </td>

        <td class="px-5 py-4">
          ${
            verified
              ? '<span class="text-xs font-semibold text-green-700">Verified</span>'
              : '<span class="text-xs font-semibold text-amber-700">Not verified</span>'
          }
        </td>

        <td class="px-5 py-4">
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              data-action="edit"
              data-id="${escapeHTML(item.id)}"
              class="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100"
            >Edit</button>

            <button
              type="button"
              data-action="provisions"
              data-id="${escapeHTML(item.id)}"
              class="rounded border border-lexnavy-950 px-2.5 py-1.5 text-xs font-semibold text-lexnavy-950 hover:bg-slate-100"
            >Provisions</button>

            ${
              String(item.publication_status).toUpperCase() === "DRAFT"
                ? `
                  <button
                    type="button"
                    data-action="verify"
                    data-id="${escapeHTML(item.id)}"
                    class="rounded border border-green-300 px-2.5 py-1.5 text-xs font-semibold text-green-800 hover:bg-green-50"
                  >Verify</button>

                  <button
                    type="button"
                    data-action="publish"
                    data-id="${escapeHTML(item.id)}"
                    class="rounded bg-green-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-green-800"
                  >Publish</button>
                `
                : ""
            }
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

async function editLegislation(id) {
  hideMessage();

  try {
    const response = await apiRequest(
      `/admin/legislation/${encodeURIComponent(id)}`
    );

    if (!response.success || !response.legislation) {
      throw new Error(response.message || "Legislation details not found.");
    }

    const item = response.legislation;

    $("legislationId").value = item.id;
    $("legislationTitle").value = item.title || "";
    $("shortTitle").value = item.short_title || "";
    $("documentType").value = item.document_type || "";
    $("documentNumber").value = item.document_number || "";
    $("legislationYear").value = item.year || "";
    $("jurisdiction").value = item.jurisdiction || "Bangladesh";
    $("jurisdictionId").value = item.jurisdiction_id || "";
    $("enactmentDate").value = item.enactment_date
      ? String(item.enactment_date).slice(0, 10)
      : "";
    $("commencementDate").value = item.commencement_date
      ? String(item.commencement_date).slice(0, 10)
      : "";
    $("repealDate").value = item.repeal_date
      ? String(item.repeal_date).slice(0, 10)
      : "";
    $("gazetteReference").value = item.official_gazette_reference || "";
    $("sourceUrl").value = item.source_url || "";

    $("legislationFormTitle").textContent = "Edit Legislation";
    $("saveLegislationButton").textContent = "Update Legislation";

    formPanel.classList.remove("hidden");
    provisionsPanel.classList.add("hidden");

    formPanel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  } catch (error) {
    showMessage(error.message);
  }
}

async function saveLegislation(event) {
  event.preventDefault();
  hideMessage();

  const id = $("legislationId").value;
  const payload = getLegislationPayload();

  if (!payload.title || !payload.document_type || !payload.year || !payload.jurisdiction || !payload.source_url) {
    showMessage("Please complete all required fields.");
    return;
  }

  const button = $("saveLegislationButton");
  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const response = await apiRequest(
      id
        ? `/admin/legislation/${encodeURIComponent(id)}`
        : "/admin/legislation",
      {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload)
      }
    );

    if (!response.success) {
      throw new Error(response.message || "Unable to save legislation.");
    }

    showMessage(response.message || "Legislation saved successfully.", "success");

    closeLegislationForm();
    await loadLegislation();
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
    button.textContent = id ? "Update Legislation" : "Save Draft";
  }
}

async function manageProvisions(id) {
  hideMessage();

  currentLegislationId = Number(id);

  const item = legislationRecords.find(
    (record) => Number(record.id) === currentLegislationId
  );

  $("provisionsHeading").textContent = item
    ? `Provisions — ${item.title}`
    : `Provisions — Legislation #${id}`;

  formPanel.classList.add("hidden");
  provisionsPanel.classList.remove("hidden");
  provisionFormWrap.classList.add("hidden");

  $("provisionsList").innerHTML = `
    <p class="p-6 text-sm text-slate-500">Loading provisions...</p>
  `;

  provisionsPanel.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  await loadProvisions();
}

async function loadProvisions() {
  if (!currentLegislationId) return;

  try {
    const response = await apiRequest(
      `/admin/legislation/${encodeURIComponent(currentLegislationId)}/provisions`
    );

    if (!response.success) {
      throw new Error(response.message || "Unable to load provisions.");
    }

    currentProvisions = getProvisionArray(response);
    renderProvisions();
    populateParentProvisionOptions();
  } catch (error) {
    $("provisionsList").innerHTML = `
      <p class="p-6 text-sm text-red-700">${escapeHTML(error.message)}</p>
    `;
  }
}

function renderProvisions() {
  const container = $("provisionsList");

  if (!currentProvisions.length) {
    container.innerHTML = `
      <div class="p-8 text-center">
        <p class="font-semibold text-slate-700">No provisions added yet.</p>
        <p class="mt-1 text-sm text-slate-500">Add the first Article, Section, Rule or other provision.</p>
      </div>
    `;
    return;
  }

  const sorted = [...currentProvisions].sort((a, b) =>
    Number(a.display_order || 0) - Number(b.display_order || 0)
  );

  container.innerHTML = sorted.map((item) => {
    const parent = item.parent_provision_id
      ? currentProvisions.find((p) => Number(p.id) === Number(item.parent_provision_id))
      : null;

    return `
      <article class="p-5 hover:bg-slate-50">
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded bg-slate-100 px-2 py-1 font-mono text-[10px] font-bold uppercase text-slate-600">
                ${escapeHTML(item.provision_type)}
              </span>
              <span class="font-mono text-sm font-bold text-lexcrimson-700">
                ${escapeHTML(item.provision_label)}
              </span>
              ${
                parent
                  ? `<span class="text-xs text-slate-500">Under: ${escapeHTML(parent.provision_label)}</span>`
                  : ""
              }
            </div>

            <h3 class="mt-2 font-bold text-lexnavy-950">
              ${escapeHTML(item.provision_title || "Untitled provision")}
            </h3>

            <p class="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600">
              ${escapeHTML(item.provision_text || "No provision text added.")}
            </p>
          </div>

          <div class="flex shrink-0 gap-2">
            <button type="button" data-provision-action="edit" data-id="${escapeHTML(item.id)}"
              class="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-white">Edit</button>
            <button type="button" data-provision-action="delete" data-id="${escapeHTML(item.id)}"
              class="rounded border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">Delete</button>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function populateParentProvisionOptions(selectedId = "") {
  const select = $("parentProvision");

  select.innerHTML = `
    <option value="">No parent (top-level)</option>
    ${currentProvisions.map((item) => `
      <option value="${escapeHTML(item.id)}" ${String(item.id) === String(selectedId) ? "selected" : ""}>
        ${escapeHTML(item.provision_type)} — ${escapeHTML(item.provision_label)}
      </option>
    `).join("")}
  `;
}

function resetProvisionForm() {
  provisionForm.reset();
  $("provisionId").value = "";
  $("provisionOrder").value = "0";
  $("provisionLanguage").value = "en";
  populateParentProvisionOptions();
}

function openNewProvisionForm() {
  resetProvisionForm();
  provisionFormWrap.classList.remove("hidden");
  provisionForm.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

function closeProvisionForm() {
  provisionFormWrap.classList.add("hidden");
  resetProvisionForm();
}

function editProvision(id) {
  const item = currentProvisions.find(
    (record) => Number(record.id) === Number(id)
  );

  if (!item) {
    showProvisionMessage("Provision not found.");
    return;
  }

  $("provisionId").value = item.id;
  $("provisionType").value = item.provision_type || "SECTION";
  $("provisionLabel").value = item.provision_label || "";
  $("provisionTitle").value = item.provision_title || "";
  $("provisionText").value = item.provision_text || "";
  $("provisionOrder").value = item.display_order ?? 0;
  $("provisionLanguage").value = item.language_code || "en";

  populateParentProvisionOptions(item.parent_provision_id || "");

  provisionFormWrap.classList.remove("hidden");
  provisionForm.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

async function saveProvision(event) {
  event.preventDefault();

  if (!currentLegislationId) {
    showProvisionMessage("Select a legislation record first.");
    return;
  }

  const id = $("provisionId").value;

  const payload = {
    provision_type: $("provisionType").value,
    provision_label: $("provisionLabel").value.trim(),
    provision_title: $("provisionTitle").value.trim() || null,
    provision_text: $("provisionText").value || null,
    parent_provision_id: $("parentProvision").value || null,
    display_order: Number($("provisionOrder").value || 0),
    language_code: $("provisionLanguage").value
  };

  if (!payload.provision_label) {
    showProvisionMessage("Provision label is required.");
    return;
  }

  const button = $("saveProvisionButton");
  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const endpoint = id
      ? `/admin/legislation/${currentLegislationId}/provisions/${id}`
      : `/admin/legislation/${currentLegislationId}/provisions`;

    const response = await apiRequest(endpoint, {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });

    if (!response.success) {
      throw new Error(response.message || "Unable to save provision.");
    }

    showProvisionMessage(response.message || "Provision saved successfully.", "success");
    closeProvisionForm();
    await loadProvisions();
  } catch (error) {
    showProvisionMessage(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Save Provision";
  }
}

async function deleteProvision(id) {
  const item = currentProvisions.find(
    (record) => Number(record.id) === Number(id)
  );

  if (!item) return;

  const confirmed = window.confirm(
    `Delete ${item.provision_type} ${item.provision_label}? This action cannot be undone.`
  );

  if (!confirmed) return;

  try {
    const response = await apiRequest(
      `/admin/legislation/${currentLegislationId}/provisions/${id}`,
      { method: "DELETE" }
    );

    if (!response.success) {
      throw new Error(response.message || "Unable to delete provision.");
    }

    showProvisionMessage(response.message || "Provision deleted.", "success");
    await loadProvisions();
  } catch (error) {
    showProvisionMessage(error.message);
  }
}

async function performLegislationAction(id, action) {
  const labels = {
    verify: "verify this legislation record",
    publish: "publish this legislation record"
  };

  if (!window.confirm(`Are you sure you want to ${labels[action]}?`)) {
    return;
  }

  try {
    const response = await apiRequest(
      `/admin/legislation/${id}/${action}`,
      { method: "POST" }
    );

    if (!response.success) {
      throw new Error(response.message || `Unable to ${action} legislation.`);
    }

    showMessage(response.message || `Legislation ${action} successful.`, "success");
    await loadLegislation();
  } catch (error) {
    showMessage(error.message);
  }
}

// =====================================
// EVENTS
// =====================================

$("newLegislationButton").addEventListener("click", openNewLegislationForm);
$("closeLegislationForm").addEventListener("click", closeLegislationForm);
$("cancelLegislationButton").addEventListener("click", closeLegislationForm);
legislationForm.addEventListener("submit", saveLegislation);

$("newProvisionButton").addEventListener("click", openNewProvisionForm);
$("cancelProvisionButton").addEventListener("click", closeProvisionForm);
provisionForm.addEventListener("submit", saveProvision);

$("refreshLegislationButton").addEventListener("click", loadLegislation);
$("searchLegislation").addEventListener("input", renderLegislation);
$("statusFilter").addEventListener("change", renderLegislation);

$("legislationTableBody").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;

  if (action === "edit") editLegislation(id);
  if (action === "provisions") manageProvisions(id);
  if (action === "verify" || action === "publish") {
    performLegislationAction(id, action);
  }
});

$("provisionsList").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-provision-action]");
  if (!button) return;

  const { provisionAction, id } = button.dataset;

  if (provisionAction === "edit") editProvision(id);
  if (provisionAction === "delete") deleteProvision(id);
});

$("logoutButton").addEventListener("click", async () => {
  try {
    await AuthAPI.logout();
  } finally {
    window.location.href = "./login.html";
  }
});

// =====================================
// INITIALIZATION
// =====================================

async function initializeLegislationPage() {
  try {
    const response = await AuthAPI.getCurrentUser();

    if (!response.authenticated) {
      window.location.href = "./login.html";
      return;
    }

    const role = response.user?.role || response.role;

    if (!["admin", "editor"].includes(role)) {
      window.location.href = "./user-dashboard.html";
      return;
    }

    await loadLegislation();
  } catch (error) {
    showMessage(error.message || "Unable to initialize the legislation workspace.");
  }

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

initializeLegislationPage();
