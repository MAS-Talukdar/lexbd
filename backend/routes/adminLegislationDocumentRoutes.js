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

const storage = multer.memoryStorage();

const upload = multer({
  storage,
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

const parseOptionalId = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : NaN;
};

const parseBoolean = (value) => {
  return value === true || value === "true" || value === "1";
};

// POST /api/admin/legislation/:id/documents
router.post(
  "/:id/documents",
  requireRole("admin", "editor"),
  upload.single("file"),
  async (req, res) => {
    let uploadedAsset = null;
    let client = null;

    try {
      const legislationId = Number(req.params.id);

      if (!Number.isSafeInteger(legislationId) || legislationId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid legislation ID.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Please select a PDF file.",
        });
      }

      // Verify actual PDF signature, not only file extension/MIME.
      const pdfSignature = req.file.buffer.subarray(0, 5).toString();

      if (pdfSignature !== "%PDF-") {
        return res.status(400).json({
          success: false,
          message: "The uploaded file is not a valid PDF.",
        });
      }

      const documentKind = String(req.body.document_kind || "")
        .trim()
        .toUpperCase();

      if (
        !documentKind ||
        documentKind.length > 60 ||
        !/^[A-Z0-9_ -]+$/.test(documentKind)
      ) {
        return res.status(400).json({
          success: false,
          message: "A valid document_kind is required.",
        });
      }

      const versionId = parseOptionalId(req.body.version_id);

      if (Number.isNaN(versionId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid version ID.",
        });
      }

      const publicationDate = req.body.publication_date
        ? String(req.body.publication_date).trim()
        : null;

      if (publicationDate && !/^\d{4}-\d{2}-\d{2}$/.test(publicationDate)) {
        return res.status(400).json({
          success: false,
          message: "Publication date must use YYYY-MM-DD format.",
        });
      }

      const pool = getPool();

      const legislationResult = await pool.query(
        `SELECT id, title
         FROM legislation
         WHERE id = $1
         LIMIT 1`,
        [legislationId],
      );

      if (legislationResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Legislation not found.",
        });
      }

      if (versionId !== null) {
        const versionResult = await pool.query(
          `SELECT id
           FROM legislation_versions
           WHERE id = $1
             AND legislation_id = $2
           LIMIT 1`,
          [versionId, legislationId],
        );

        if (versionResult.rows.length === 0) {
          return res.status(400).json({
            success: false,
            message:
              "The selected version does not belong to this legislation.",
          });
        }
      }

      const checksum = crypto
        .createHash("sha256")
        .update(req.file.buffer)
        .digest("hex");

      const title =
        String(req.body.title || "").trim() || req.file.originalname;

      const isPrimary = parseBoolean(req.body.is_primary);

      // Upload to Cloudinary before inserting database metadata.
      uploadedAsset = await uploadLegislationPdf({
        buffer: req.file.buffer,
        legislationId,
        originalName: req.file.originalname,
      });

      client = await pool.connect();

      await client.query("BEGIN");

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
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          $10, $11, $12, $13, $14, $15, $16, $17, $18
        )
        RETURNING
          id,
          legislation_id,
          version_id,
          document_kind,
          title,
          file_name,
          file_size_bytes,
          mime_type,
          is_primary,
          verification_status,
          created_at`,
        [
          legislationId,
          versionId,
          documentKind,
          title,
          req.file.originalname,
          uploadedAsset.secureUrl,
          uploadedAsset.bytes,
          "application/pdf",
          "CLOUDINARY",
          uploadedAsset.publicId,
          checksum,
          isPrimary,
          req.body.language_code || null,
          req.body.official_gazette_reference || null,
          publicationDate,
          req.body.source_name || null,
          req.currentUser.id,
          "PENDING",
        ],
      );

      await client.query("COMMIT");

      const document = insertResult.rows[0];

      await logActivity({
        actorUserId: req.currentUser.id,
        action: "LEGISLATION_DOCUMENT_UPLOADED",
        entityType: "LEGISLATION_DOCUMENT",
        entityId: document.id,
        description: `Uploaded PDF document for legislation ID ${legislationId}.`,
      });

      return res.status(201).json({
        success: true,
        message: "PDF uploaded successfully. Verification is pending.",
        document,
      });
    } catch (error) {
      if (client) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Document rollback error:", rollbackError.message);
        }
      }

      if (uploadedAsset?.publicId) {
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

        return res.status(400).json({
          success: false,
          message,
        });
      }

      if (error.message === "Only PDF files are allowed.") {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      console.error("Legislation PDF upload error:", error);

      return res.status(500).json({
        success: false,
        message: "Could not upload legislation PDF.",
      });
    } finally {
      if (client) client.release();
    }
  },
);

export default router;
