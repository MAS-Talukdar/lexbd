import express from "express";
import { getPool } from "../config/db.js";

const router = express.Router();

/* =====================================================
   HELPERS
===================================================== */

const sendDatabaseError = (res, error, operation) => {
  console.error(`LEXBD ${operation} ERROR:`, {
    message: error.message,
    code: error.code,
    detail: error.detail,
    hint: error.hint,
    position: error.position,
    where: error.where,
    table: error.table,
    column: error.column,
    constraint: error.constraint,
    stack: error.stack,
  });

  const response = {
    success: false,
    message: `Failed to ${operation.toLowerCase()}`,
  };

  if (process.env.NODE_ENV !== "production") {
    response.debug = {
      message: error.message,
      code: error.code,
      detail: error.detail,
      hint: error.hint,
      table: error.table,
      column: error.column,
    };
  }

  return res.status(500).json(response);
};

const parsePositiveInteger = (value, fallback) => {
  if (value === undefined || value === "") return fallback;

  const number = Number(value);

  if (!Number.isSafeInteger(number) || number <= 0) {
    return null;
  }

  return number;
};

const isValidFilterId = (value) => {
  const number = Number(value);

  return Number.isSafeInteger(number) && number > 0;
};

/* =====================================================
   GET /search
   Relevance-ranked advanced case search
===================================================== */

router.get("/search", async (req, res) => {
  try {
    const pool = getPool();

    const page = parsePositiveInteger(req.query.page, 1);
    const limit = parsePositiveInteger(req.query.limit, 12);

    if (!page || !limit || limit > 50) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters",
      });
    }

    const offset = (page - 1) * limit;

    if (!Number.isSafeInteger(offset)) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination offset",
      });
    }

    const search = String(req.query.q || req.query.search || "").trim();

    const searchMode = String(req.query.search_mode || "all").toLowerCase();

    if (!["all", "exact", "judgment"].includes(searchMode)) {
      return res.status(400).json({
        success: false,
        message: "Invalid search mode",
      });
    }

    const conditions = ["c.status = 'published'"];

    const values = [];

    let searchIndex = null;
    let containsIndex = null;
    let prefixIndex = null;

    /* Search parameters */

    if (search) {
      values.push(search);
      searchIndex = values.length;

      values.push(`%${search}%`);
      containsIndex = values.length;

      values.push(`${search}%`);
      prefixIndex = values.length;

      const searchText = `$${searchIndex}::text`;
      const containsText = `$${containsIndex}::text`;
      const prefixText = `$${prefixIndex}::text`;

      if (searchMode === "exact") {
        conditions.push(`
          (
            LOWER(COALESCE(c.title, '')) =
              LOWER(${searchText})

            OR LOWER(COALESCE(c.citation, '')) =
              LOWER(${searchText})

            OR LOWER(COALESCE(c.case_number, '')) =
              LOWER(${searchText})

            OR LOWER(COALESCE(c.petitioner, '')) =
              LOWER(${searchText})

            OR LOWER(COALESCE(c.respondent, '')) =
              LOWER(${searchText})
          )
        `);
      } else if (searchMode === "judgment") {
        conditions.push(`
          COALESCE(c.judgment_text, '') ILIKE ${containsText}
        `);
      } else {
        conditions.push(`
          (
            COALESCE(c.title, '') ILIKE ${containsText}

            OR COALESCE(c.petitioner, '') ILIKE ${containsText}

            OR COALESCE(c.respondent, '') ILIKE ${containsText}

            OR COALESCE(c.citation, '') ILIKE ${containsText}

            OR COALESCE(c.case_number, '') ILIKE ${containsText}

            OR COALESCE(c.judgment_text, '') ILIKE ${containsText}
          )
        `);
      }
    }

    /* Filter validation and conditions */

    const filters = [
      ["court_id", "c.court_id"],
      ["judge_id", null],
      ["topic_id", null],
      ["legislation_id", null],
      ["year", "c.decision_year"],
    ];

    for (const [key, column] of filters) {
      const value = req.query[key];

      if (value === undefined || value === "") {
        continue;
      }

      if (key === "year") {
        const parsedYear = Number(value);

        if (
          !Number.isInteger(parsedYear) ||
          parsedYear < 1800 ||
          parsedYear > 2100
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid year",
          });
        }

        values.push(parsedYear);

        conditions.push(`${column} = $${values.length}::integer`);

        continue;
      }

      if (!isValidFilterId(value)) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${key}`,
        });
      }

      values.push(Number(value));

      const index = values.length;

      if (key === "court_id") {
        conditions.push(`
          ${column} = $${index}::integer
        `);
      }

      if (key === "judge_id") {
        conditions.push(`
          EXISTS (
            SELECT 1
            FROM case_judges cj
            WHERE cj.case_id = c.id
            AND cj.judge_id = $${index}::integer
          )
        `);
      }

      if (key === "topic_id") {
        conditions.push(`
          EXISTS (
            SELECT 1
            FROM case_topics ctp
            WHERE ctp.case_id = c.id
            AND ctp.topic_id = $${index}::integer
          )
        `);
      }

      if (key === "legislation_id") {
        conditions.push(`
          EXISTS (
            SELECT 1
            FROM case_legislation cl
            WHERE cl.case_id = c.id
            AND cl.legislation_id = $${index}::integer
          )
        `);
      }
    }

    const whereClause = conditions.join(" AND ");

    /* =================================================
       COUNT QUERY
    ================================================= */

    const countParameterIndexes = [
      ...new Set(
        [...whereClause.matchAll(/\$(\d+)/g)].map((match) => Number(match[1])),
      ),
    ].sort((a, b) => a - b);

    const countParameterMap = new Map(
      countParameterIndexes.map((oldIndex, newIndex) => [
        oldIndex,
        newIndex + 1,
      ]),
    );

    const countWhereClause = whereClause.replace(/\$(\d+)/g, (_, oldIndex) => {
      const newIndex = countParameterMap.get(Number(oldIndex));

      return `$${newIndex}`;
    });

    const countValues = countParameterIndexes.map((index) => values[index - 1]);

    const countResult = await pool.query(
      `
        SELECT COUNT(*) AS total
        FROM cases c
        WHERE ${countWhereClause}
      `,
      countValues,
    );

    const total = Number(countResult.rows[0].total);

    /* =================================================
       RELEVANCE RANKING
    ================================================= */

    let rankingSelect = `
      0 AS relevance_score,
      NULL::text AS relevance_reason
    `;

    let rankingOrder = `
      c.decision_date DESC NULLS LAST,
      c.created_at DESC
    `;

    if (search) {
      const searchText = `$${searchIndex}::text`;
      const containsText = `$${containsIndex}::text`;
      const prefixText = `$${prefixIndex}::text`;

      rankingSelect = `
        CASE
          WHEN LOWER(COALESCE(c.title, '')) =
               LOWER(${searchText})
            THEN 1000

          WHEN COALESCE(c.title, '') ILIKE ${prefixText}
            THEN 900

          WHEN COALESCE(c.title, '') ILIKE ${containsText}
            THEN 800

          WHEN LOWER(COALESCE(c.citation, '')) =
               LOWER(${searchText})
            THEN 750

          WHEN LOWER(COALESCE(c.case_number, '')) =
               LOWER(${searchText})
            THEN 700

          WHEN LOWER(COALESCE(c.petitioner, '')) =
               LOWER(${searchText})
            OR LOWER(COALESCE(c.respondent, '')) =
               LOWER(${searchText})
            THEN 650

          WHEN COALESCE(c.petitioner, '') ILIKE ${prefixText}
            OR COALESCE(c.respondent, '') ILIKE ${prefixText}
            THEN 600

          WHEN COALESCE(c.citation, '') ILIKE ${containsText}
            THEN 550

          WHEN COALESCE(c.case_number, '') ILIKE ${containsText}
            THEN 500

          WHEN COALESCE(c.petitioner, '') ILIKE ${containsText}
            OR COALESCE(c.respondent, '') ILIKE ${containsText}
            THEN 450

          WHEN COALESCE(c.judgment_text, '') ILIKE ${containsText}
            THEN 300

          ELSE 0
        END AS relevance_score,

        CASE
          WHEN LOWER(COALESCE(c.title, '')) =
               LOWER(${searchText})
            THEN 'Exact case title'

          WHEN COALESCE(c.title, '') ILIKE ${prefixText}
            THEN 'Case title starts with search term'

          WHEN COALESCE(c.title, '') ILIKE ${containsText}
            THEN 'Case title contains search term'

          WHEN LOWER(COALESCE(c.citation, '')) =
               LOWER(${searchText})
            THEN 'Exact citation match'

          WHEN LOWER(COALESCE(c.case_number, '')) =
               LOWER(${searchText})
            THEN 'Exact case number match'

          WHEN LOWER(COALESCE(c.petitioner, '')) =
               LOWER(${searchText})
            OR LOWER(COALESCE(c.respondent, '')) =
               LOWER(${searchText})
            THEN 'Exact party name match'

          WHEN COALESCE(c.petitioner, '') ILIKE ${containsText}
            OR COALESCE(c.respondent, '') ILIKE ${containsText}
            THEN 'Party name match'

          WHEN COALESCE(c.citation, '') ILIKE ${containsText}
            THEN 'Citation match'

          WHEN COALESCE(c.case_number, '') ILIKE ${containsText}
            THEN 'Case number match'

          WHEN COALESCE(c.judgment_text, '') ILIKE ${containsText}
            THEN 'Judgment text match'

          ELSE 'Related match'
        END AS relevance_reason
      `;

      rankingOrder = `
        relevance_score DESC,

        CASE
          WHEN c.search_vector IS NOT NULL
          THEN ts_rank_cd(
            c.search_vector,
            plainto_tsquery(
              'simple'::regconfig,
              ${searchText}
            )
          )
          ELSE 0
        END DESC,

        c.decision_date DESC NULLS LAST,
        c.created_at DESC
      `;
    }

    /* =================================================
       SEARCH RESULTS
    ================================================= */

    const limitIndex = values.length + 1;
    const offsetIndex = values.length + 2;

    const result = await pool.query(
      `
        SELECT
          c.*,
          ct.name AS court_name,
          ${rankingSelect}

        FROM cases c

        LEFT JOIN courts ct
          ON ct.id = c.court_id

        WHERE ${whereClause}

        ORDER BY ${rankingOrder}

        LIMIT $${limitIndex}::integer
        OFFSET $${offsetIndex}::integer
      `,
      [...values, limit, offset],
    );

    return res.status(200).json({
      success: true,
      message: "Cases retrieved successfully",
      cases: result.rows,
      pagination: {
        currentPage: page,
        page,
        limit,
        total,
        totalCases: total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return sendDatabaseError(res, error, "search cases");
  }
});

/* =====================================================
   GET /filters
   Search filter data
===================================================== */

router.get("/filters", async (req, res) => {
  try {
    const pool = getPool();

    const [courts, judges, subjects, topics, legislation, years] =
      await Promise.all([
        pool.query(`
        SELECT id, name
        FROM courts
        ORDER BY name
      `),

        pool.query(`
        SELECT id, name
        FROM judges
        ORDER BY name
      `),

        pool.query(`
        SELECT id, name
        FROM legal_topics
        WHERE parent_id IS NULL
        ORDER BY name
      `),

        pool.query(`
        SELECT id, name, parent_id
        FROM legal_topics
        ORDER BY name
      `),

        pool.query(`
        SELECT id, title, short_title, year
        FROM legislation
        ORDER BY title
      `),

        pool.query(`
        SELECT DISTINCT decision_year AS year
        FROM cases
        WHERE status = 'published'
        AND decision_year IS NOT NULL
        ORDER BY year DESC
      `),
      ]);

    const filterData = {
      courts: courts.rows,
      judges: judges.rows,
      subjects: subjects.rows,
      topics: topics.rows,
      legislation: legislation.rows,
      years: years.rows,
    };

    return res.status(200).json({
      success: true,
      filters: filterData,
      data: filterData,
    });
  } catch (error) {
    return sendDatabaseError(res, error, "load search filters");
  }
});

/* =====================================================
   GET /
   Published cases
===================================================== */

router.get("/", async (req, res) => {
  try {
    const pool = getPool();

    const page = parsePositiveInteger(req.query.page, 1);
    const limit = parsePositiveInteger(req.query.limit, 10);

    if (!page || !limit || limit > 50) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters",
      });
    }

    const offset = (page - 1) * limit;

    if (!Number.isSafeInteger(offset)) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination offset",
      });
    }

    const search = String(req.query.search || "").trim();

    const conditions = ["c.status = 'published'"];

    const values = [];

    if (search) {
      values.push(`%${search}%`);

      const index = values.length;

      conditions.push(`
        (
          COALESCE(c.title, '') ILIKE $${index}::text
          OR COALESCE(c.petitioner, '') ILIKE $${index}::text
          OR COALESCE(c.respondent, '') ILIKE $${index}::text
          OR COALESCE(c.citation, '') ILIKE $${index}::text
          OR COALESCE(c.case_number, '') ILIKE $${index}::text
        )
      `);
    }

    const whereClause = conditions.join(" AND ");

    const count = await pool.query(
      `
        SELECT COUNT(*) AS total
        FROM cases c
        WHERE ${whereClause}
      `,
      values,
    );

    const total = Number(count.rows[0].total);

    const result = await pool.query(
      `
        SELECT
          c.*,
          ct.name AS court_name

        FROM cases c

        LEFT JOIN courts ct
          ON ct.id = c.court_id

        WHERE ${whereClause}

        ORDER BY
          c.decision_date DESC NULLS LAST,
          c.created_at DESC

        LIMIT $${values.length + 1}::integer
        OFFSET $${values.length + 2}::integer
      `,
      [...values, limit, offset],
    );

    return res.status(200).json({
      success: true,
      cases: result.rows,
      pagination: {
        currentPage: page,
        page,
        limit,
        total,
        totalCases: total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return sendDatabaseError(res, error, "retrieve cases");
  }
});

/* =====================================================
   GET /:id
   Published Case Details
   Related queries handled independently
===================================================== */

router.get("/:id", async (req, res) => {
  const caseId = Number(req.params.id);

  if (!Number.isSafeInteger(caseId) || caseId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid case ID",
    });
  }

  try {
    const pool = getPool();

    // 1. Retrieve the main case first.
    const caseResult = await pool.query(
      `
        SELECT
          c.*,
          ct.name AS court_name
        FROM cases c
        LEFT JOIN courts ct
          ON ct.id = c.court_id
        WHERE c.id = $1::integer
          AND c.status = 'published'
        LIMIT 1
      `,
      [caseId],
    );

    if (caseResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Published case not found",
      });
    }

    // Each related query fails independently.
    const runRelatedQuery = async (label, query) => {
      try {
        const result = await pool.query(query, [caseId]);
        return result.rows;
      } catch (error) {
        console.error(`LEXBD CASE ${label} ERROR:`, {
          caseId,
          message: error.message,
          code: error.code,
          detail: error.detail,
          table: error.table,
          column: error.column,
        });

        return [];
      }
    };

    // 2. Judges
    const judgesPromise = runRelatedQuery(
      "JUDGES",
      `
        SELECT
          j.id,
          j.name
        FROM case_judges cj
        JOIN judges j
          ON j.id = cj.judge_id
        WHERE cj.case_id = $1::integer
        ORDER BY j.name
      `,
    );

    // 3. Legal Topics
    const topicsPromise = runRelatedQuery(
      "TOPICS",
      `
        SELECT
          t.id,
          t.name,
          t.parent_id,
          t.description
        FROM case_topics ct
        JOIN legal_topics t
          ON t.id = ct.topic_id
        WHERE ct.case_id = $1::integer
        ORDER BY t.name
      `,
    );

    
    // 4. Legislation, provisions and verified official PDFs
    const legislationPromise = runRelatedQuery(
      "LEGISLATION",
      `
        SELECT
          cl.id AS case_legislation_link_id,

          l.id AS legislation_id,
          l.title AS legislation_title,
          l.short_title,

          -- New provision relationship
          cl.provision_id,
          cl.relationship_type,
          cl.research_notes,
          cl.source_reference,

          p.provision_type,
          p.provision_label,
          p.provision_title,
          p.provision_text,
          p.language_code AS provision_language,

          -- Preserve the old section relationship
          ls.id AS section_id,
          ls.section_number,

          -- Only verified documents of published legislation
          COALESCE(
            documents.verified_documents,
            '[]'::json
          ) AS verified_documents

        FROM case_legislation cl

        INNER JOIN legislation l
          ON l.id = cl.legislation_id

        LEFT JOIN legislation_provisions p
          ON p.id = cl.provision_id
         AND p.legislation_id = l.id

        LEFT JOIN legislation_sections ls
          ON ls.id = cl.section_id

        LEFT JOIN LATERAL (
          SELECT
            json_agg(
              json_build_object(
                'id', d.id,
                'title', d.title,
                'document_kind', d.document_kind,
                'file_name', d.file_name,
                'language_code', d.language_code,
                'publication_date', d.publication_date,
                'source_name', d.source_name,
                'official_gazette_reference',
                  d.official_gazette_reference,
                'is_primary', d.is_primary,
                'open_url',
                  '/api/legislation/' ||
                  d.legislation_id ||
                  '/documents/' ||
                  d.id ||
                  '/open'
              )
              ORDER BY
                d.is_primary DESC,
                d.publication_date DESC NULLS LAST,
                d.created_at DESC
            ) AS verified_documents

          FROM legislation_documents d

          WHERE d.legislation_id = l.id
            AND d.verification_status = 'VERIFIED'
            AND LOWER(COALESCE(l.publication_status, '')) = 'published'
        ) documents ON TRUE

        WHERE cl.case_id = $1::integer

        ORDER BY
          l.title,
          p.display_order NULLS LAST,
          ls.section_number
      `
    );


    const [judges, topics, legislation] = await Promise.all([
      judgesPromise,
      topicsPromise,
      legislationPromise,
    ]);

    // 5. Return the case even if a related query fails.
    return res.status(200).json({
      success: true,
      message: "Case details retrieved successfully",
      case: {
        ...caseResult.rows[0],
        judges,
        topics,
        legislation,
      },
    });
  } catch (error) {
    console.error("LEXBD RETRIEVE CASE DETAILS ERROR:", {
      message: error.message,
      code: error.code,
      detail: error.detail,
      table: error.table,
      column: error.column,
      stack: error.stack,
    });

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve case details",
    });
  }
});

export default router;
