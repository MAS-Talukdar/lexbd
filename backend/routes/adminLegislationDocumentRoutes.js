import express from "express";
import multer from "multer";
import crypto from "crypto";

import { getPool } from "../config/db.js";
import { requireRole } from "../middleware/authMiddleware.js";
import { logActivity } from "../utils/activityLogger.js";
import {
  uploadLegislationPdf,
  deleteLegislationPdf,
} from "../services/cloudinaryStorage.js";

const router = express.Router();

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter: (req, file, callback) => {
    const isPdfMime = file.mimetype === "application/pdf";
    const isPdfName = /\.pdf$/i.test(file.originalname || "");

    if (!isPdfMime || !isPdfName) {
      return callback(new Error("Only PDF files are allowed."));
    }

    callback(null, true);
  },
});

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0;
}

function parseBoolean(value) {
  return value === true || value === "true" || value === "1";
}

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

async function recordActivity(req, action, documentId, description) {
  try {
    await logActivity({
      actorUserId: req.currentUser.id,
      action,
      entityType: "LEGISLATION_DOCUMENT",
      entityId: documentId,
      description,
    });
  } catch (error) {
    console.error("Legislation document activity log error:", error.message);
  }
}

// =====================================================
// GET /api/admin/legislation/:id/documents
// Admin and Editor: View all documents, including pending.
// =====================================================

router.get(
  "/:id/documents",
  requireRole("admin", "editor"),
  async (req, res) => {
    try {
      const legislationId = Number(req.params.id);

      if (!validId(legislationId)) {
        return sendError(res, 400, "Invalid legislation ID.");
      }

      const pool = getPool();

      const legislationResult = await pool.query(
        `SELECT id, title, publication_status
         FROM legislation
         WHERE id = $1
         LIMIT 1`,
        [legislationId],
      );

      if (!legislationResult.rows.length) {
        return sendError(res, 404, "Legislation not found.");
      }

      const result = await pool.query(
        `SELECT
          id,
          legislation_id,
          version_id,
          document_kind,
          title,
          file_name,
          file_url,
          file_size_bytes,
          mime_type,
          storage_provider,
          checksum_sha256,
          language_code,
          official_gazette_reference,
          publication_date,
          source_name,
          is_primary,
          verification_status,
          uploaded_by,
          created_at
         FROM legislation_documents
         WHERE legislation_id = $1
         ORDER BY
           is_primary DESC,
           created_at DESC,
           id DESC`,
        [legislationId],
      );

      return res.json({
        success: true,
        legislation: legislationResult.rows[0],
        totalDocuments: result.rows.length,
        documents: result.rows,
      });
    } catch (error) {
      console.error("Admin document list error:", error);

      return sendError(res, 500, "Could not retrieve legislation documents.");
    }
  },
);

// =====================================================
// POST /api/admin/legislation/:id/documents
// Admin and Editor: Upload a PDF.
// =====================================================

router.post(
  "/:id/documents",
  requireRole("admin", "editor"),
  upload.single("file"),
  async (req, res) => {
    let uploadedAsset = null;
    let client = null;
    let transactionStarted = false;
    let databaseCommitted = false;

    try {
      const legislationId = Number(req.params.id);

      if (!validId(legislationId)) {
        return sendError(res, 400, "Invalid legislation ID.");
      }

      if (!req.file) {
        return sendError(res, 400, "Please select a PDF file.");
      }

      // Validate the actual PDF signature.
      const signature = req.file.buffer.subarray(0, 5).toString();

      if (signature !== "%PDF-") {
        return sendError(res, 400, "The uploaded file is not a valid PDF.");
      }

      const documentKind = String(req.body.document_kind || "")
        .trim()
        .toUpperCase();

      if (
        !documentKind ||
        documentKind.length > 60 ||
        !/^[A-Z0-9_ -]+$/.test(documentKind)
      ) {
        return sendError(res, 400, "A valid document type is required.");
      }

      const publicationDate = req.body.publication_date
        ? String(req.body.publication_date).trim()
        : null;

      if (
        publicationDate &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(publicationDate) ||
          Number.isNaN(Date.parse(`${publicationDate}T00:00:00Z`)))
      ) {
        return sendError(
          res,
          400,
          "Publication date must use YYYY-MM-DD format.",
        );
      }

      const title =
        String(req.body.title || "").trim() || req.file.originalname;

      const languageCode = String(req.body.language_code || "en")
        .trim()
        .toLowerCase();

      if (!/^[a-z]{2,3}(-[a-z0-9]+)?$/.test(languageCode)) {
        return sendError(res, 400, "Invalid language code.");
      }

      const sourceName = String(req.body.source_name || "").trim() || null;

      const gazetteReference =
        String(req.body.official_gazette_reference || "").trim() || null;

      const isPrimary = parseBoolean(req.body.is_primary);

      const pool = getPool();

      const legislationResult = await pool.query(
        `SELECT id, title
         FROM legislation
         WHERE id = $1
         LIMIT 1`,
        [legislationId],
      );

      if (!legislationResult.rows.length) {
        return sendError(res, 404, "Legislation not found.");
      }

      const checksum = crypto
        .createHash("sha256")
        .update(req.file.buffer)
        .digest("hex");

      // Upload PDF to Cloudinary.
      uploadedAsset = await uploadLegislationPdf({
        buffer: req.file.buffer,
        legislationId,
        originalName: req.file.originalname,
      });

      if (
        !uploadedAsset ||
        !uploadedAsset.secureUrl ||
        !uploadedAsset.publicId
      ) {
        throw new Error("Cloudinary did not return a valid file URL.");
      }

      client = await pool.connect();

      await client.query("BEGIN");
      transactionStarted = true;

      // Keep only one primary document per legislation.
      if (isPrimary) {
        await client.query(
          `UPDATE legislation_documents
           SET is_primary = FALSE
           WHERE legislation_id = $1`,
          [legislationId],
        );
      }

      const insertResult = await client.query(
        `INSERT INTO legislation_documents (
          legislation_id,
          version_id,
          document_kind,
          title,
          file_name,
          file_url,
          file_size_bytes,
          mime_type,
          storage_provider,
          object_key,
          checksum_sha256,
          is_primary,
          language_code,
          official_gazette_reference,
          publication_date,
          source_name,
          uploaded_by,
          verification_status
        )
        VALUES (
          $1, NULL, $2, $3, $4, $5, $6, $7,
          'CLOUDINARY', $8, $9, $10, $11, $12,
          $13, $14, $15, 'PENDING'
        )
        RETURNING
          id,
          legislation_id,
          version_id,
          document_kind,
          title,
          file_name,
          file_url,
          file_size_bytes,
          mime_type,
          storage_provider,
          checksum_sha256,
          is_primary,
          language_code,
          official_gazette_reference,
          publication_date,
          source_name,
          verification_status,
          created_at`,
        [
          legislationId,
          documentKind,
          title,
          req.file.originalname,
          uploadedAsset.secureUrl,
          uploadedAsset.bytes || req.file.size,
          "application/pdf",
          uploadedAsset.publicId,
          checksum,
          isPrimary,
          languageCode,
          gazetteReference,
          publicationDate,
          sourceName,
          req.currentUser.id,
        ],
      );

      await client.query("COMMIT");
      transactionStarted = false;
      databaseCommitted = true;

      const document = insertResult.rows[0];

      await recordActivity(
        req,
        "LEGISLATION_DOCUMENT_UPLOADED",
        document.id,
        `Uploaded PDF for legislation ID ${legislationId}.`,
      );

      return res.status(201).json({
        success: true,
        message: "PDF uploaded successfully. Verification is pending.",
        document,
      });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Document rollback error:", rollbackError.message);
        }
      }

      // Remove the Cloudinary asset only if database insertion
      // did not successfully commit.
      if (!databaseCommitted && uploadedAsset?.publicId) {
        try {
          await deleteLegislationPdf(uploadedAsset.publicId);
        } catch (deleteError) {
          console.error("Cloudinary cleanup error:", deleteError.message);
        }
      }

      if (error instanceof multer.MulterError) {
        const message =
          error.code === "LIMIT_FILE_SIZE"
            ? "PDF file must not exceed 10 MB."
            : "File upload failed.";

        return sendError(res, 400, message);
      }

      if (error.message === "Only PDF files are allowed.") {
        return sendError(res, 400, error.message);
      }

      console.error("Legislation PDF upload error:", error);

      return sendError(res, 500, "Could not upload legislation PDF.");
    } finally {
      if (client) {
        client.release();
      }
    }
  },
);

// =====================================================
// PATCH /api/admin/legislation/:id/documents/:documentId/verification
// Admin only: Verify or reject a document.
// Body: { "status": "VERIFIED" } or { "status": "REJECTED" }
// =====================================================

router.patch(
  "/:id/documents/:documentId/verification",
  requireRole("admin"),
  async (req, res) => {
    try {
      const legislationId = Number(req.params.id);
      const documentId = Number(req.params.documentId);

      if (!validId(legislationId) || !validId(documentId)) {
        return sendError(res, 400, "Invalid legislation or document ID.");
      }

      const status = String(req.body.status || "")
        .trim()
        .toUpperCase();

      if (!["VERIFIED", "REJECTED"].includes(status)) {
        return sendError(res, 400, "Status must be VERIFIED or REJECTED.");
      }

      const result = await getPool().query(
        `UPDATE legislation_documents
         SET verification_status = $1
         WHERE id = $2
           AND legislation_id = $3
         RETURNING
           id,
           legislation_id,
           document_kind,
           title,
           verification_status,
           is_primary,
           created_at`,
        [status, documentId, legislationId],
      );

      if (!result.rows.length) {
        return sendError(res, 404, "Document not found.");
      }

      await recordActivity(
        req,
        status === "VERIFIED"
          ? "LEGISLATION_DOCUMENT_VERIFIED"
          : "LEGISLATION_DOCUMENT_REJECTED",
        documentId,
        `${status} PDF document for legislation ID ${legislationId}.`,
      );

      return res.json({
        success: true,
        message:
          status === "VERIFIED"
            ? "PDF document verified successfully."
            : "PDF document rejected.",
        document: result.rows[0],
      });
    } catch (error) {
      console.error("Document verification error:", error);

      return sendError(
        res,
        500,
        "Could not update document verification status.",
      );
    }
  },
);

// =====================================================
// PATCH /api/admin/legislation/:id/documents/:documentId/primary
// Admin and Editor: Set a document as primary.
// =====================================================

router.patch(
  "/:id/documents/:documentId/primary",
  requireRole("admin", "editor"),
  async (req, res) => {
    let client = null;

    try {
      const legislationId = Number(req.params.id);
      const documentId = Number(req.params.documentId);

      if (!validId(legislationId) || !validId(documentId)) {
        return sendError(res, 400, "Invalid legislation or document ID.");
      }

      client = await getPool().connect();

      await client.query("BEGIN");

      const documentResult = await client.query(
        `SELECT id
         FROM legislation_documents
         WHERE id = $1
           AND legislation_id = $2
         FOR UPDATE`,
        [documentId, legislationId],
      );

      if (!documentResult.rows.length) {
        await client.query("ROLLBACK");

        return sendError(res, 404, "Document not found.");
      }

      await client.query(
        `UPDATE legislation_documents
         SET is_primary = FALSE
         WHERE legislation_id = $1`,
        [legislationId],
      );

      const result = await client.query(
        `UPDATE legislation_documents
         SET is_primary = TRUE
         WHERE id = $1
           AND legislation_id = $2
         RETURNING
           id,
           legislation_id,
           title,
           document_kind,
           is_primary,
           verification_status`,
        [documentId, legislationId],
      );

      await client.query("COMMIT");

      await recordActivity(
        req,
        "LEGISLATION_DOCUMENT_SET_PRIMARY",
        documentId,
        `Set primary PDF for legislation ID ${legislationId}.`,
      );

      return res.json({
        success: true,
        message: "Primary PDF updated successfully.",
        document: result.rows[0],
      });
    } catch (error) {
      if (client) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            "Primary document rollback error:",
            rollbackError.message,
          );
        }
      }

      console.error("Set primary document error:", error);

      return sendError(res, 500, "Could not update primary document.");
    } finally {
      if (client) {
        client.release();
      }
    }
  },
);

// =====================================================
// DELETE /api/admin/legislation/:id/documents/:documentId
// Admin only: Delete document and its Cloudinary asset.
// =====================================================

router.delete(
  "/:id/documents/:documentId",
  requireRole("admin"),
  async (req, res) => {
    try {
      const legislationId = Number(req.params.id);
      const documentId = Number(req.params.documentId);

      if (!validId(legislationId) || !validId(documentId)) {
        return sendError(res, 400, "Invalid legislation or document ID.");
      }

      const result = await getPool().query(
        `DELETE FROM legislation_documents
         WHERE id = $1
           AND legislation_id = $2
         RETURNING
           id,
           title,
           storage_provider,
           object_key`,
        [documentId, legislationId],
      );

      if (!result.rows.length) {
        return sendError(res, 404, "Document not found.");
      }

      const document = result.rows[0];

      // Remove the Cloudinary asset after deleting its database record.
      if (document.storage_provider === "CLOUDINARY" && document.object_key) {
        try {
          await deleteLegislationPdf(document.object_key);
        } catch (cloudinaryError) {
          console.error(
            "Cloudinary document deletion error:",
            cloudinaryError.message,
          );
        }
      }

      await recordActivity(
        req,
        "LEGISLATION_DOCUMENT_DELETED",
        document.id,
        `Deleted PDF document for legislation ID ${legislationId}.`,
      );

      return res.json({
        success: true,
        message: "PDF document deleted successfully.",
        documentId: document.id,
      });
    } catch (error) {
      console.error("Delete legislation document error:", error);

      return sendError(res, 500, "Could not delete legislation document.");
    }
  },
);

export default router;