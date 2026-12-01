import express from "express";
import { getPool } from "../config/db.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = express.Router();

// Validate PostgreSQL BIGINT IDs
const isValidId = (id) => /^[1-9]\d*$/.test(String(id));

// =====================================
// GET /api/saved-cases
// Get current user's saved cases
// =====================================

router.get("/", requireAuth, async (req, res) => {
  try {
    const result = await getPool().query(
      `SELECT
                sc.case_id,
                sc.saved_at,
                c.title,
                c.case_number,
                c.citation,
                c.petitioner,
                c.respondent,
                c.decision_year,
                c.decision_date,
                c.pdf_url,
                c.source_url
             FROM saved_cases sc
             INNER JOIN cases c ON c.id = sc.case_id
             WHERE sc.user_id = $1
               AND c.status = 'published'
             ORDER BY sc.saved_at DESC`,
      [req.currentUser.id],
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      savedCases: result.rows,
    });
  } catch (error) {
    console.error("Get saved cases error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve saved cases.",
    });
  }
});

// =====================================
// GET /api/saved-cases/:caseId/check
// Check whether a case is saved
// =====================================

router.get("/:caseId/check", requireAuth, async (req, res) => {
  try {
    const { caseId } = req.params;

    if (!isValidId(caseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid case ID.",
      });
    }

    const result = await getPool().query(
      `SELECT 1
             FROM saved_cases sc
             INNER JOIN cases c ON c.id = sc.case_id
             WHERE sc.user_id = $1
               AND sc.case_id = $2
               AND c.status = 'published'
             LIMIT 1`,
      [req.currentUser.id, caseId],
    );

    return res.status(200).json({
      success: true,
      saved: result.rows.length > 0,
    });
  } catch (error) {
    console.error("Check saved case error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not check saved case.",
    });
  }
});

// =====================================
// POST /api/saved-cases/:caseId
// Save a published case
// =====================================

router.post("/:caseId", requireAuth, async (req, res) => {
  try {
    const { caseId } = req.params;

    if (!isValidId(caseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid case ID.",
      });
    }

    const result = await getPool().query(
      `INSERT INTO saved_cases (user_id, case_id)
             SELECT $1, c.id
             FROM cases c
             WHERE c.id = $2
               AND c.status = 'published'
             ON CONFLICT (user_id, case_id) DO NOTHING
             RETURNING case_id`,
      [req.currentUser.id, caseId],
    );

    if (result.rows.length > 0) {
      return res.status(201).json({
        success: true,
        saved: true,
        message: "Case saved successfully.",
      });
    }

    // Determine whether the case is already saved or unavailable
    const existingCase = await getPool().query(
      `SELECT 1
             FROM cases
             WHERE id = $1
               AND status = 'published'
             LIMIT 1`,
      [caseId],
    );

    if (existingCase.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Published case not found.",
      });
    }

    return res.status(200).json({
      success: true,
      saved: true,
      message: "Case is already saved.",
    });
  } catch (error) {
    console.error("Save case error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not save case.",
    });
  }
});

// =====================================
// DELETE /api/saved-cases/:caseId
// Remove a saved case
// =====================================

router.delete("/:caseId", requireAuth, async (req, res) => {
  try {
    const { caseId } = req.params;

    if (!isValidId(caseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid case ID.",
      });
    }

    const result = await getPool().query(
      `DELETE FROM saved_cases
             WHERE user_id = $1
               AND case_id = $2
             RETURNING case_id`,
      [req.currentUser.id, caseId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Saved case not found.",
      });
    }

    return res.status(200).json({
      success: true,
      saved: false,
      message: "Case removed from saved cases.",
    });
  } catch (error) {
    console.error("Remove saved case error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not remove saved case.",
    });
  }
});

export default router;
