
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

function setText(id, value) {
    document.getElementById(id).textContent =
        value === null || value === undefined || value === ""
            ? "—"
            : value;
}

// Sanitize Quill-generated HTML before rendering.
// Removes scripts, event handlers, unsafe URLs and unsupported elements.
function sanitizeJudgmentHTML(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(
        String(html ?? ""),
        "text/html"
    );

    const allowedTags = new Set([
        "P", "BR", "STRONG", "B", "EM", "I", "U", "S",
        "SUB", "SUP", "OL", "UL", "LI", "BLOCKQUOTE",
        "H1", "H2", "H3", "H4", "A", "SPAN", "DIV",
        "PRE", "CODE"
    ]);

    const allowedAttributes = {
        A: ["href", "target", "rel"],
        LI: ["data-list"],
        SPAN: ["class"],
        DIV: ["class"]
    };

    function cleanNode(node) {
        for (const child of Array.from(node.childNodes)) {
            if (child.nodeType === Node.COMMENT_NODE) {
                child.remove();
                continue;
            }

            if (child.nodeType !== Node.ELEMENT_NODE) {
                continue;
            }

            if (!allowedTags.has(child.tagName)) {
                if ([
                    "SCRIPT", "STYLE", "IFRAME", "OBJECT",
                    "EMBED", "SVG", "MATH", "FORM"
                ].includes(child.tagName)) {
                    child.remove();
                } else {
                    child.replaceWith(...Array.from(child.childNodes));
                }
                continue;
            }

            const allowed = allowedAttributes[child.tagName] || [];

            for (const attribute of Array.from(child.attributes)) {
                if (!allowed.includes(attribute.name.toLowerCase())) {
                    child.removeAttribute(attribute.name);
                }
            }

            if (child.tagName === "A") {
                const href = child.getAttribute("href") || "";

                if (!/^(https?:|mailto:)/i.test(href)) {
                    child.removeAttribute("href");
                } else {
                    child.setAttribute("target", "_blank");
                    child.setAttribute("rel", "noopener noreferrer");
                }
            }

            if (child.tagName === "SPAN") {
                const classes = (child.getAttribute("class") || "")
                    .split(/\s+/)
                    .filter(className =>
                        ["ql-ui"].includes(className)
                    );

                if (classes.length) {
                    child.setAttribute("class", classes.join(" "));
                } else {
                    child.removeAttribute("class");
                }
            }

            cleanNode(child);
        }
    }

    cleanNode(doc.body);

    // Remove Quill's editor-only UI marker from list items.
    doc.body.querySelectorAll(".ql-ui").forEach(element => {
        element.remove();
    });

    // Convert Quill list metadata into normal HTML lists.
    doc.body.querySelectorAll("li[data-list]").forEach(item => {
        item.removeAttribute("data-list");
    });

    return doc.body.innerHTML;
}

function renderJudgment(value) {
    const container = document.getElementById("caseJudgment");
    const judgment = String(value ?? "").trim();

    if (!judgment) {
        container.textContent = "Judgment text is not available.";
        return;
    }

    // Legacy plain text remains readable.
    const looksLikeHTML = /<\/?[a-z][\s\S]*>/i.test(judgment);

    if (looksLikeHTML) {
        container.innerHTML = sanitizeJudgmentHTML(judgment);
    } else {
        container.textContent = judgment;
    }
}

function renderJudges(judges = []) {
    const container = document.getElementById("caseJudges");

    if (!judges.length) {
        container.textContent = "No judge information available.";
        return;
    }

    container.innerHTML = judges.map(judge =>
        `<span class="inline-block mr-2 mb-2">${escapeHTML(judge.name)}</span>`
    ).join("");
}

function renderTopics(topics = []) {
    const container = document.getElementById("caseTopics");

    if (!topics.length) {
        container.textContent = "No legal topics available.";
        return;
    }

    container.innerHTML = topics.map(topic => `
        <span class="bg-blue-50 text-blue-800 px-3 py-1 rounded-full text-sm">
            ${escapeHTML(topic.name)}
        </span>
    `).join("");
}

function renderLegislation(items = []) {
    const container = document.getElementById("caseLegislation");

    if (!items.length) {
        container.textContent = "No legislation information available.";
        return;
    }

    container.innerHTML = items.map(item => `
        <div class="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <h3 class="font-semibold text-[#001233]">
                ${escapeHTML(item.legislation_title)}
            </h3>

            <p class="text-sm text-slate-600 mt-2">
                ${escapeHTML(item.section_label || "Section not specified")}
                ${item.section_title
                    ? " — " + escapeHTML(item.section_title)
                    : ""}
            </p>
        </div>
    `).join("");
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-GB");
}

function showError(message) {
    document.getElementById("caseLoading").classList.add("hidden");

    const errorBox = document.getElementById("caseError");
    errorBox.textContent = message;
    errorBox.classList.remove("hidden");
}

async function loadCaseDetails() {
    const params = new URLSearchParams(window.location.search);
    const caseId = params.get("id");

    if (!caseId || !/^\d+$/.test(caseId)) {
        showError("Invalid case ID.");
        return;
    }

    try {
        const response = await CaseAPI.getCaseDetails(caseId);

        if (!response.success || !response.case) {
            throw new Error("Case details could not be loaded.");
        }

        const caseData = response.case;

        document.title = `${caseData.title || "Case Details"} | LEXBD`;

        setText("caseTitle", caseData.title);
        setText("caseNumber", caseData.case_number);
        setText("caseCitation", caseData.citation);
        setText("caseCourt", caseData.court_name);
        setText("caseDate", formatDate(caseData.decision_date));
        setText("caseYear", caseData.decision_year);
        setText("casePetitioner", caseData.petitioner);
        setText("caseRespondent", caseData.respondent);

        renderJudgment(caseData.judgment_text);

        renderJudges(caseData.judges || []);
        renderTopics(caseData.topics || []);
        renderLegislation(caseData.legislation || []);

        if (caseData.source_url) {
            const source = document.getElementById("caseSource");
            source.href = caseData.source_url;
            document.getElementById("caseSourceSection")
                .classList.remove("hidden");
        }

        if (caseData.pdf_url) {
            const pdf = document.getElementById("casePdf");
            pdf.href = caseData.pdf_url;
            document.getElementById("casePdfSection")
                .classList.remove("hidden");
        }

        document.getElementById("caseLoading").classList.add("hidden");
        document.getElementById("caseContent").classList.remove("hidden");

    } catch (error) {
        console.error("Case Details Error:", error);
        showError(error.message || "Unable to load case details.");
    }
}

document.getElementById("currentYear").textContent =
    new Date().getFullYear();

document.addEventListener("DOMContentLoaded", loadCaseDetails);
