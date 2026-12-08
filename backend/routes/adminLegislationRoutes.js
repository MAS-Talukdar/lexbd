import express from "express";
import { getPool } from "../config/db.js";
import { requireRole } from "../middleware/authMiddleware.js";
import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();

router.use(requireRole("admin", "editor"));

const DOCUMENT_TYPES = [
  "ACT",
  "ORDINANCE",
  "RULE",
  "REGULATION",
  "CONSTITUTIONAL_AMENDMENT",
  "ORDER",
  "NOTIFICATION",
  "BYE_LAW",
  "OTHER_SUBSIDIARY",
];

const EDITABLE_FIELDS = {
  title: "title",
  short_title: "short_title",
  year: "year",
  jurisdiction: "jurisdiction",
  document_type: "document_type",
  document_number: "document_number",
  jurisdiction_id: "jurisdiction_id",
  enactment_date: "enactment_date",
  commencement_date: "commencement_date",
  repeal_date: "repeal_date",
  official_gazette_reference: "official_gazette_reference",
  source_url: "source_url",
};

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0;
}

function validateLegislationData(body, partial = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Invalid request body");
  }

  const data = {};

  for (const [field, column] of Object.entries(EDITABLE_FIELDS)) {
    if (!Object.hasOwn(body, field)) continue;

    let value = body[field];

    if (value === "") value = null;

    if (field === "title") {
      if (typeof value !== "string" || !value.trim()) {
        throw new Error("Legislation title is required");
      }
      value = value.trim();
    }

    if (field === "short_title" || field === "jurisdiction") {
      if (value !== null && typeof value !== "string") {
        throw new Error(`Invalid ${field}`);
      }
      if (typeof value === "string") value = value.trim() || null;
    }

    if (field === "document_type") {
      if (!DOCUMENT_TYPES.includes(value)) {
        throw new Error("Invalid legislation document type");
      }
    }

    if (field === "year" && value !== null) {
      value = Number(value);

      if (!Number.isInteger(value) || value < 1600 || value > 2200) {
        throw new Error("Invalid legislation year");
      }
    }

    if (field === "jurisdiction_id" && value !== null) {
      value = Number(value);

      if (!Number.isSafeInteger(value) || value <= 0) {
        throw new Error("Invalid jurisdiction ID");
      }
    }

    if (
      ["enactment_date", "commencement_date", "repeal_date"].includes(field) &&
      value !== null
    ) {
      if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(Date.parse(`${value}T00:00:00Z`))
      ) {
        throw new Error(`Invalid ${field}. Use YYYY-MM-DD`);
      }
    }

    if (
      ["document_number", "official_gazette_reference", "source_url"].includes(
        field,
      ) &&
      value !== null
    ) {
      if (typeof value !== "string") {
        throw new Error(`Invalid ${field}`);
      }
      value = value.trim() || null;
    }

    data[column] = value;
  }

  if (!partial) {
    if (!data.title) {
      throw new Error("Legislation title is required");
    }

    if (!data.document_type) {
      throw new Error("Document type is required");
    }
  }

  if (Object.keys(data).length === 0) {
    throw new Error("No valid fields provided");
  }

  return data;
}

async function recordActivity(req, action, id, description) {
  try {
    await logActivity({
      actorUserId: req.currentUser.id,
      action,
      entityType: "LEGISLATION",
      entityId: id,
      description,
    });
  } catch (error) {
    console.error("Legislation activity log error:", error.message);
  }
}

// =====================================================
// GET /api/admin/legislation
// Admin and Editor: list legislation including drafts.
// =====================================================

router.get("/", async (req, res) => {
  try {
    const pool = getPool();

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 20),
    );
    const offset = (page - 1) * limit;

    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const status =
      typeof req.query.status === "string"
        ? req.query.status.trim().toUpperCase()
        : "";

    const allowedStatuses = [
      "DRAFT",
      "PUBLISHED",
      "ARCHIVED",
      "REPEALED",
      "EXPIRED",
    ];

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid publication status",
      });
    }

    const conditions = [];
    const values = [];

    if (search) {
      values.push(`%${search}%`);
      conditions.push(`
        (
          l.title ILIKE $${values.length}
          OR l.short_title ILIKE $${values.length}
          OR l.document_number ILIKE $${values.length}
        )
      `);
    }

    if (status) {
      values.push(status);
      conditions.push(`l.publication_status = $${values.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.query(
      `SELECT COUNT(*) AS total
       FROM legislation l
       ${where}`,
      values,
    );

    const result = await pool.query(
      `SELECT
         l.id,
         l.title,
         l.short_title,
         l.year,
         l.jurisdiction,
         l.document_type,
         l.document_number,
         l.publication_status,
         l.is_verified,
         l.created_at,
         l.updated_at
       FROM legislation l
       ${where}
       ORDER BY l.updated_at DESC NULLS LAST, l.id DESC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [...values, limit, offset],
    );

    return res.json({
      success: true,
      pagination: {
        total: Number(countResult.rows[0].total),
        page,
        limit,
        totalPages: Math.ceil(Number(countResult.rows[0].total) / limit),
      },
      legislation: result.rows,
    });
  } catch (error) {
    console.error("Admin legislation list error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve legislation",
    });
  }
});

// =====================================================
// GET /api/admin/legislation/:id
// =====================================================

router.get("/:id", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation ID",
      });
    }

    const result = await getPool().query(
      `SELECT *
       FROM legislation
       WHERE id = $1`,
      [Number(req.params.id)],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Legislation not found",
      });
    }

    return res.json({
      success: true,
      legislation: result.rows[0],
    });
  } catch (error) {
    console.error("Admin legislation details error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve legislation details",
    });
  }
});

// =====================================================
// POST /api/admin/legislation
// Create a new Draft.
// =====================================================

router.post("/", async (req, res) => {
  try {
    const data = validateLegislationData(req.body);

    const columns = Object.keys(data);
    const values = Object.values(data);

    const columnSQL = columns.map((column) => `"${column}"`).join(", ");
    const placeholders = values.map((_, index) => `$${index + 1}`).join(", ");

    const result = await getPool().query(
      `INSERT INTO legislation (
         ${columnSQL},
         publication_status,
         is_verified,
         created_at,
         updated_at
       )
       VALUES (
         ${placeholders},
         'DRAFT',
         FALSE,
         NOW(),
         NOW()
       )
       RETURNING *`,
      values,
    );

    const legislation = result.rows[0];

    await recordActivity(
      req,
      "CREATE",
      legislation.id,
      `Created legislation draft: ${legislation.title}`,
    );

    return res.status(201).json({
      success: true,
      message: "Legislation created as Draft",
      legislation,
    });
  } catch (error) {
    console.error("Create legislation error:", error.message);

    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Invalid jurisdiction reference",
      });
    }

    if (error.message && !error.code) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not create legislation",
    });
  }
});

// =====================================================
// PUT /api/admin/legislation/:id
// Editor: Draft only.
// Admin: May edit any non-archived record.
// =====================================================

router.put("/:id", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation ID",
      });
    }

    const id = Number(req.params.id);
    const data = validateLegislationData(req.body, true);
    const pool = getPool();

    const currentResult = await pool.query(
      `SELECT id, title, publication_status
       FROM legislation
       WHERE id = $1`,
      [id],
    );

    if (!currentResult.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Legislation not found",
      });
    }

    const current = currentResult.rows[0];
    const role = req.currentUser.role;

    if (role === "editor" && current.publication_status !== "DRAFT") {
      return res.status(403).json({
        success: false,
        message: "Editors can only edit Draft legislation",
      });
    }

    if (current.publication_status === "ARCHIVED") {
      return res.status(400).json({
        success: false,
        message: "Restore archived legislation before editing",
      });
    }

    const columns = Object.keys(data);
    const values = Object.values(data);

    const setSQL = columns
      .map((column, index) => `"${column}" = $${index + 1}`)
      .join(", ");

    values.push(id);

    const result = await pool.query(
      `UPDATE legislation
       SET ${setSQL},
           updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING *`,
      values,
    );

    await recordActivity(
      req,
      "UPDATE",
      id,
      `Updated legislation: ${current.title}`,
    );

    return res.json({
      success: true,
      message: "Legislation updated successfully",
      legislation: result.rows[0],
    });
  } catch (error) {
    console.error("Update legislation error:", error.message);

    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Invalid jurisdiction reference",
      });
    }

    if (error.message && !error.code) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not update legislation",
    });
  }
});

// =====================================================
// POST /api/admin/legislation/:id/verify
// Admin only.
// =====================================================

router.post("/:id/verify", requireRole("admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation ID",
      });
    }

    const id = Number(req.params.id);

    const result = await getPool().query(
      `UPDATE legislation
         SET is_verified = TRUE,
             updated_at = NOW()
         WHERE id = $1
           AND source_url IS NOT NULL
           AND TRIM(source_url) <> ''
         RETURNING *`,
      [id],
    );

    if (!result.rows.length) {
      return res.status(400).json({
        success: false,
        message: "Legislation not found or official source URL is missing",
      });
    }

    await recordActivity(
      req,
      "VERIFY",
      id,
      `Verified legislation: ${result.rows[0].title}`,
    );

    return res.json({
      success: true,
      message: "Legislation marked as verified",
      legislation: result.rows[0],
    });
  } catch (error) {
    console.error("Verify legislation error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not verify legislation",
    });
  }
});

// =====================================================
// POST /api/admin/legislation/:id/publish
// Admin only.
// =====================================================

router.post("/:id/publish", requireRole("admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation ID",
      });
    }

    const id = Number(req.params.id);

    const result = await getPool().query(
      `UPDATE legislation
         SET publication_status = 'PUBLISHED',
             updated_at = NOW()
         WHERE id = $1
           AND publication_status = 'DRAFT'
           AND document_type <> 'UNCLASSIFIED'
           AND is_verified = TRUE
           AND source_url IS NOT NULL
           AND TRIM(source_url) <> ''
         RETURNING *`,
      [id],
    );

    if (!result.rows.length) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot publish. Check Draft status, document type, source URL and verification.",
      });
    }

    await recordActivity(
      req,
      "PUBLISH",
      id,
      `Published legislation: ${result.rows[0].title}`,
    );

    return res.json({
      success: true,
      message: "Legislation published successfully",
      legislation: result.rows[0],
    });
  } catch (error) {
    console.error("Publish legislation error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not publish legislation",
    });
  }
});

// =====================================================
// POST /api/admin/legislation/:id/archive
// Admin only.
// =====================================================

router.post("/:id/archive", requireRole("admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation ID",
      });
    }

    const id = Number(req.params.id);

    const result = await getPool().query(
      `UPDATE legislation
         SET publication_status = 'ARCHIVED',
             updated_at = NOW()
         WHERE id = $1
           AND publication_status <> 'ARCHIVED'
         RETURNING *`,
      [id],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Legislation not found or already archived",
      });
    }

    await recordActivity(
      req,
      "ARCHIVE",
      id,
      `Archived legislation: ${result.rows[0].title}`,
    );

    return res.json({
      success: true,
      message: "Legislation archived successfully",
      legislation: result.rows[0],
    });
  } catch (error) {
    console.error("Archive legislation error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not archive legislation",
    });
  }
});

// =====================================================
// POST /api/admin/legislation/:id/restore
// Admin only. Restores as Draft, not directly Published.
// =====================================================

router.post("/:id/restore", requireRole("admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation ID",
      });
    }

    const id = Number(req.params.id);

    const result = await getPool().query(
      `UPDATE legislation
         SET publication_status = 'DRAFT',
             updated_at = NOW()
         WHERE id = $1
           AND publication_status = 'ARCHIVED'
         RETURNING *`,
      [id],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Archived legislation not found",
      });
    }

    await recordActivity(
      req,
      "RESTORE",
      id,
      `Restored legislation as Draft: ${result.rows[0].title}`,
    );

    return res.json({
      success: true,
      message: "Legislation restored as Draft",
      legislation: result.rows[0],
    });
  } catch (error) {
    console.error("Restore legislation error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not restore legislation",
    });
  }
});

export default router;
