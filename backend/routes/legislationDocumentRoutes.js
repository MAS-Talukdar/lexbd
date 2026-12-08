import express from "express";
import { getPool } from "../config/db.js";

const router = express.Router();

// GET /api/legislation/:id/documents
// List verified documents of published legislation.
router.get("/:id/documents", async (req, res) => {
  try {
    const legislationId = Number(req.params.id);

    if (!Number.isSafeInteger(legislationId) || legislationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation ID.",
      });
    }

    const result = await getPool().query(
      `SELECT
        d.id,
        d.legislation_id,
        d.version_id,
        d.document_kind,
        d.title,
        d.file_name,
        d.file_url,
        d.file_size_bytes,
        d.language_code,
        d.official_gazette_reference,
        d.publication_date,
        d.source_name,
        d.is_primary,
        d.verification_status,
        d.created_at
       FROM legislation_documents d
       INNER JOIN legislation l
         ON l.id = d.legislation_id
       WHERE d.legislation_id = $1
         AND LOWER(COALESCE(l.publication_status, '')) = 'published'
         AND d.verification_status = 'VERIFIED'
       ORDER BY
         d.is_primary DESC,
         d.publication_date DESC NULLS LAST,
         d.created_at DESC`,
      [legislationId],
    );

    return res.status(200).json({
      success: true,
      totalDocuments: result.rows.length,
      documents: result.rows,
    });
  } catch (error) {
    console.error("Get legislation documents error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve legislation documents.",
    });
  }
});

// GET /api/legislation/:id/documents/:documentId/open
// Redirect to the verified PDF URL.
router.get("/:id/documents/:documentId/open", async (req, res) => {
  try {
    const legislationId = Number(req.params.id);
    const documentId = Number(req.params.documentId);

    if (
      !Number.isSafeInteger(legislationId) ||
      legislationId <= 0 ||
      !Number.isSafeInteger(documentId) ||
      documentId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid legislation or document ID.",
      });
    }

    const result = await getPool().query(
      `SELECT d.file_url
       FROM legislation_documents d
       INNER JOIN legislation l
         ON l.id = d.legislation_id
       WHERE d.id = $1
         AND d.legislation_id = $2
         AND d.verification_status = 'VERIFIED'
         AND LOWER(COALESCE(l.publication_status, '')) = 'published'
       LIMIT 1`,
      [documentId, legislationId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Verified document not found.",
      });
    }

    return res.redirect(302, result.rows[0].file_url);
  } catch (error) {
    console.error("Open legislation PDF error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not open legislation PDF.",
    });
  }
});

export default router;
