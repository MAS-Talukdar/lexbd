import express from "express";
import { getPool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();

const PROVISION_TYPES = [
  "ARTICLE",
  "SECTION",
  "SUBSECTION",
  "RULE",
  "REGULATION",
  "CLAUSE",
  "SUBCLAUSE",
  "PARAGRAPH",
  "SCHEDULE",
  "ANNEXURE",
  "ORDER",
  "OTHER",
];

router.use(requireAuth);
router.use(requireRole("admin", "editor"));

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function sendDatabaseError(res, error) {
  if (error.code === "23505") {
    return res.status(409).json({
      success: false,
      message:
        "A provision with this label already exists in this legislation.",
    });
  }

  console.error("Legislation provision error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to process the legislation provision request.",
  });
}

async function recordActivity(req, action, provisionId, description) {
  try {
    await logActivity({
      actorUserId: req.currentUser.id,
      action,
      entityType: "legislation_provision",
      entityId: provisionId,
      description,
    });
  } catch (error) {
    console.error("Provision activity log error:", error);
  }
}

function validateProvision(body) {
  const provisionType = String(body.provision_type || "")
    .trim()
    .toUpperCase();

  const provisionLabel = String(body.provision_label || "").trim();

  if (!PROVISION_TYPES.includes(provisionType)) {
    return {
      error: "Invalid provision_type.",
    };
  }

  if (!provisionLabel) {
    return {
      error: "Provision label is required.",
    };
  }

  if (provisionLabel.length > 100) {
    return {
      error: "Provision label cannot exceed 100 characters.",
    };
  }

  const provisionTitle =
    body.provision_title == null ? null : String(body.provision_title).trim();

  const provisionText =
    body.provision_text == null ? null : String(body.provision_text);

  const languageCode =
    body.language_code == null
      ? "en"
      : String(body.language_code).trim().toLowerCase();

  const displayOrder =
    body.display_order == null || body.display_order === ""
      ? 0
      : Number(body.display_order);

  const parentProvisionId =
    body.parent_provision_id == null || body.parent_provision_id === ""
      ? null
      : parseId(body.parent_provision_id);

  if (
    body.parent_provision_id != null &&
    body.parent_provision_id !== "" &&
    !parentProvisionId
  ) {
    return {
      error: "Invalid parent_provision_id.",
    };
  }

  if (!Number.isSafeInteger(displayOrder) || displayOrder < 0) {
    return {
      error: "display_order must be a non-negative integer.",
    };
  }

  if (languageCode && languageCode.length > 10) {
    return {
      error: "language_code cannot exceed 10 characters.",
    };
  }

  return {
    data: {
      provision_type: provisionType,
      provision_label: provisionLabel,
      provision_title: provisionTitle || null,
      provision_text: provisionText,
      parent_provision_id: parentProvisionId,
      display_order: displayOrder,
      language_code: languageCode || "en",
    },
  };
}

async function lockDraftLegislation(client, legislationId) {
  const result = await client.query(
    `SELECT id, title, publication_status
     FROM legislation
     WHERE id = $1
     FOR UPDATE`,
    [legislationId],
  );

  if (!result.rows.length) {
    return {
      error: "Legislation not found.",
      status: 404,
    };
  }

  if (result.rows[0].publication_status !== "DRAFT") {
    return {
      error:
        "Provisions can only be changed while legislation is in Draft status.",
      status: 403,
    };
  }

  return {
    legislation: result.rows[0],
  };
}

async function validateParentProvision(
  client,
  legislationId,
  parentProvisionId,
  currentProvisionId = null,
) {
  if (!parentProvisionId) {
    return { valid: true };
  }

  if (currentProvisionId && parentProvisionId === currentProvisionId) {
    return {
      valid: false,
      message: "A provision cannot be its own parent.",
    };
  }

  const result = await client.query(
    `SELECT id
     FROM legislation_provisions
     WHERE id = $1
       AND legislation_id = $2
     FOR UPDATE`,
    [parentProvisionId, legislationId],
  );

  if (!result.rows.length) {
    return {
      valid: false,
      message: "Parent provision does not belong to this legislation.",
    };
  }

  return { valid: true };
}

/*
|--------------------------------------------------------------------------
| GET /:legislationId/provisions
| List all provisions of a legislation
|--------------------------------------------------------------------------
*/

router.get("/:legislationId/provisions", async (req, res) => {
  const legislationId = parseId(req.params.legislationId);

  if (!legislationId) {
    return res.status(400).json({
      success: false,
      message: "Invalid legislation ID.",
    });
  }

  try {
    const pool = getPool();

    const legislation = await pool.query(
      `SELECT id, title, publication_status
       FROM legislation
       WHERE id = $1`,
      [legislationId],
    );

    if (!legislation.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Legislation not found.",
      });
    }

    const result = await pool.query(
      `SELECT *
       FROM legislation_provisions
       WHERE legislation_id = $1
       ORDER BY display_order ASC, id ASC`,
      [legislationId],
    );

    return res.json({
      success: true,
      legislation: legislation.rows[0],
      count: result.rows.length,
      provisions: result.rows,
    });
  } catch (error) {
    return sendDatabaseError(res, error);
  }
});

/*
|--------------------------------------------------------------------------
| GET /:legislationId/provisions/:provisionId
| Get one provision
|--------------------------------------------------------------------------
*/

router.get("/:legislationId/provisions/:provisionId", async (req, res) => {
  const legislationId = parseId(req.params.legislationId);
  const provisionId = parseId(req.params.provisionId);

  if (!legislationId || !provisionId) {
    return res.status(400).json({
      success: false,
      message: "Invalid legislation or provision ID.",
    });
  }

  try {
    const pool = getPool();

    const result = await pool.query(
      `SELECT *
         FROM legislation_provisions
         WHERE id = $1
           AND legislation_id = $2`,
      [provisionId, legislationId],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Provision not found.",
      });
    }

    return res.json({
      success: true,
      provision: result.rows[0],
    });
  } catch (error) {
    return sendDatabaseError(res, error);
  }
});

/*
|--------------------------------------------------------------------------
| POST /:legislationId/provisions
| Create a provision
|--------------------------------------------------------------------------
*/

router.post("/:legislationId/provisions", async (req, res) => {
  const legislationId = parseId(req.params.legislationId);

  if (!legislationId) {
    return res.status(400).json({
      success: false,
      message: "Invalid legislation ID.",
    });
  }

  const validation = validateProvision(req.body);

  if (validation.error) {
    return res.status(400).json({
      success: false,
      message: validation.error,
    });
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const draftCheck = await lockDraftLegislation(client, legislationId);

    if (draftCheck.error) {
      await client.query("ROLLBACK");

      return res.status(draftCheck.status).json({
        success: false,
        message: draftCheck.error,
      });
    }

    const data = validation.data;

    const parentCheck = await validateParentProvision(
      client,
      legislationId,
      data.parent_provision_id,
    );

    if (!parentCheck.valid) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: parentCheck.message,
      });
    }

    const result = await client.query(
      `INSERT INTO legislation_provisions (
        legislation_id,
        parent_provision_id,
        provision_type,
        provision_label,
        provision_title,
        provision_text,
        display_order,
        language_code,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
      RETURNING *`,
      [
        legislationId,
        data.parent_provision_id,
        data.provision_type,
        data.provision_label,
        data.provision_title,
        data.provision_text,
        data.display_order,
        data.language_code,
      ],
    );

    await client.query("COMMIT");

    await recordActivity(
      req,
      "CREATE",
      result.rows[0].id,
      `Created ${data.provision_type} ${data.provision_label}`,
    );

    return res.status(201).json({
      success: true,
      message: "Provision created successfully.",
      provision: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    return sendDatabaseError(res, error);
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| PUT /:legislationId/provisions/:provisionId
| Update a provision
|--------------------------------------------------------------------------
*/

router.put("/:legislationId/provisions/:provisionId", async (req, res) => {
  const legislationId = parseId(req.params.legislationId);
  const provisionId = parseId(req.params.provisionId);

  if (!legislationId || !provisionId) {
    return res.status(400).json({
      success: false,
      message: "Invalid legislation or provision ID.",
    });
  }

  const validation = validateProvision(req.body);

  if (validation.error) {
    return res.status(400).json({
      success: false,
      message: validation.error,
    });
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const draftCheck = await lockDraftLegislation(client, legislationId);

    if (draftCheck.error) {
      await client.query("ROLLBACK");

      return res.status(draftCheck.status).json({
        success: false,
        message: draftCheck.error,
      });
    }

    const existing = await client.query(
      `SELECT id
         FROM legislation_provisions
         WHERE id = $1
           AND legislation_id = $2
         FOR UPDATE`,
      [provisionId, legislationId],
    );

    if (!existing.rows.length) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Provision not found.",
      });
    }

    const data = validation.data;

    const parentCheck = await validateParentProvision(
      client,
      legislationId,
      data.parent_provision_id,
      provisionId,
    );

    if (!parentCheck.valid) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: parentCheck.message,
      });
    }

    const result = await client.query(
      `UPDATE legislation_provisions
         SET
           parent_provision_id = $1,
           provision_type = $2,
           provision_label = $3,
           provision_title = $4,
           provision_text = $5,
           display_order = $6,
           language_code = $7,
           updated_at = NOW()
         WHERE id = $8
           AND legislation_id = $9
         RETURNING *`,
      [
        data.parent_provision_id,
        data.provision_type,
        data.provision_label,
        data.provision_title,
        data.provision_text,
        data.display_order,
        data.language_code,
        provisionId,
        legislationId,
      ],
    );

    await client.query("COMMIT");

    await recordActivity(
      req,
      "UPDATE",
      provisionId,
      `Updated provision ${data.provision_label}`,
    );

    return res.json({
      success: true,
      message: "Provision updated successfully.",
      provision: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    return sendDatabaseError(res, error);
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| DELETE /:legislationId/provisions/:provisionId
| Delete a provision
|--------------------------------------------------------------------------
*/

router.delete("/:legislationId/provisions/:provisionId", async (req, res) => {
  const legislationId = parseId(req.params.legislationId);
  const provisionId = parseId(req.params.provisionId);

  if (!legislationId || !provisionId) {
    return res.status(400).json({
      success: false,
      message: "Invalid legislation or provision ID.",
    });
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const draftCheck = await lockDraftLegislation(client, legislationId);

    if (draftCheck.error) {
      await client.query("ROLLBACK");

      return res.status(draftCheck.status).json({
        success: false,
        message: draftCheck.error,
      });
    }

    const existing = await client.query(
      `SELECT id, provision_label
         FROM legislation_provisions
         WHERE id = $1
           AND legislation_id = $2
         FOR UPDATE`,
      [provisionId, legislationId],
    );

    if (!existing.rows.length) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Provision not found.",
      });
    }

    const children = await client.query(
      `SELECT id
         FROM legislation_provisions
         WHERE parent_provision_id = $1
         LIMIT 1`,
      [provisionId],
    );

    if (children.rows.length) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message:
          "This provision has child provisions. Delete or reassign them first.",
      });
    }

    await client.query(
      `DELETE FROM legislation_provisions
         WHERE id = $1
           AND legislation_id = $2`,
      [provisionId, legislationId],
    );

    await client.query("COMMIT");

    await recordActivity(
      req,
      "DELETE",
      provisionId,
      `Deleted provision ${existing.rows[0].provision_label}`,
    );

    return res.json({
      success: true,
      message: "Provision deleted successfully.",
    });
  } catch (error) {
    await client.query("ROLLBACK");
    return sendDatabaseError(res, error);
  } finally {
    client.release();
  }
});

export default router;
