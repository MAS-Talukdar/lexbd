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

      if (searchMode === "exact") {
        conditions.push(`
                    (
                        LOWER(COALESCE(c.title, '')) =
                            LOWER($${searchIndex})

                        OR LOWER(COALESCE(c.citation, '')) =
                            LOWER($${searchIndex})

                        OR LOWER(COALESCE(c.case_number, '')) =
                            LOWER($${searchIndex})

                        OR LOWER(COALESCE(c.petitioner, '')) =
                            LOWER($${searchIndex})

                        OR LOWER(COALESCE(c.respondent, '')) =
                            LOWER($${searchIndex})
                    )
                `);
      } else if (searchMode === "judgment") {
        conditions.push(`
                    COALESCE(c.judgment_text, '') ILIKE $${containsIndex}
                `);
      } else {
        conditions.push(`
                    (
                        c.title ILIKE $${containsIndex}
                        OR c.petitioner ILIKE $${containsIndex}
                        OR c.respondent ILIKE $${containsIndex}
                        OR c.citation ILIKE $${containsIndex}
                        OR c.case_number ILIKE $${containsIndex}
                        OR c.judgment_text ILIKE $${containsIndex}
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

      if (value === undefined || value === "") continue;

      if (!isValidFilterId(value) && key !== "year") {
        return res.status(400).json({
          success: false,
          message: `Invalid ${key}`,
        });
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
        conditions.push(`${column} = $${values.length}`);
        continue;
      }

      const id = Number(value);
      values.push(id);
      const index = values.length;

      if (key === "court_id") {
        conditions.push(`${column} = $${index}`);
      }

      if (key === "judge_id") {
        conditions.push(`
                    EXISTS (
                        SELECT 1
                        FROM case_judges cj
                        WHERE cj.case_id = c.id
                        AND cj.judge_id = $${index}
                    )
                `);
      }

      if (key === "topic_id") {
        conditions.push(`
                    EXISTS (
                        SELECT 1
                        FROM case_topics ct
                        WHERE ct.case_id = c.id
                        AND ct.topic_id = $${index}
                    )
                `);
      }

      if (key === "legislation_id") {
        conditions.push(`
                    EXISTS (
                        SELECT 1
                        FROM case_legislation cl
                        WHERE cl.case_id = c.id
                        AND cl.legislation_id = $${index}
                    )
                `);
      }
    }

    const whereClause = conditions.join(" AND ");

    /* Count */

    const countResult = await pool.query(
      `
                SELECT COUNT(*) AS total
                FROM cases c
                WHERE ${whereClause}
            `,
      values,
    );

    const total = Number(countResult.rows[0].total);

    /* Ranking */

    let rankingSelect = `
            0 AS relevance_score,
            NULL::text AS relevance_reason
        `;

    let rankingOrder = `
            c.decision_date DESC NULLS LAST,
            c.created_at DESC
        `;

    if (search) {
      rankingSelect = `
                CASE
                    WHEN LOWER(COALESCE(c.title, '')) =
                         LOWER($${searchIndex})
                        THEN 1000

                    WHEN c.title ILIKE $${prefixIndex}
                        THEN 900

                    WHEN c.title ILIKE $${containsIndex}
                        THEN 800

                    WHEN LOWER(COALESCE(c.citation, '')) =
                         LOWER($${searchIndex})
                        THEN 750

                    WHEN LOWER(COALESCE(c.case_number, '')) =
                         LOWER($${searchIndex})
                        THEN 700

                    WHEN LOWER(COALESCE(c.petitioner, '')) =
                         LOWER($${searchIndex})
                        OR LOWER(COALESCE(c.respondent, '')) =
                         LOWER($${searchIndex})
                        THEN 650

                    WHEN c.petitioner ILIKE $${prefixIndex}
                        OR c.respondent ILIKE $${prefixIndex}
                        THEN 600

                    WHEN c.citation ILIKE $${containsIndex}
                        THEN 550

                    WHEN c.case_number ILIKE $${containsIndex}
                        THEN 500

                    WHEN c.petitioner ILIKE $${containsIndex}
                        OR c.respondent ILIKE $${containsIndex}
                        THEN 450

                    WHEN COALESCE(c.judgment_text, '') ILIKE $${containsIndex}
                        THEN 300

                    ELSE 0
                END AS relevance_score,

                CASE
                    WHEN LOWER(COALESCE(c.title, '')) =
                         LOWER($${searchIndex})
                        THEN 'Exact case title'

                    WHEN c.title ILIKE $${prefixIndex}
                        THEN 'Case title starts with search term'

                    WHEN c.title ILIKE $${containsIndex}
                        THEN 'Case title contains search term'

                    WHEN LOWER(COALESCE(c.citation, '')) =
                         LOWER($${searchIndex})
                        THEN 'Exact citation match'

                    WHEN LOWER(COALESCE(c.case_number, '')) =
                         LOWER($${searchIndex})
                        THEN 'Exact case number match'

                    WHEN LOWER(COALESCE(c.petitioner, '')) =
                         LOWER($${searchIndex})
                        OR LOWER(COALESCE(c.respondent, '')) =
                         LOWER($${searchIndex})
                        THEN 'Exact party name match'

                    WHEN c.petitioner ILIKE $${containsIndex}
                        OR c.respondent ILIKE $${containsIndex}
                        THEN 'Party name match'

                    WHEN c.citation ILIKE $${containsIndex}
                        THEN 'Citation match'

                    WHEN c.case_number ILIKE $${containsIndex}
                        THEN 'Case number match'

                    WHEN COALESCE(c.judgment_text, '') ILIKE $${containsIndex}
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
                        plainto_tsquery('simple', $${searchIndex})
                    )
                    ELSE 0
                END DESC,

                c.decision_date DESC NULLS LAST,
                c.created_at DESC
            `;
    }

    /* Results */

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

                LIMIT $${values.length + 1}
                OFFSET $${values.length + 2}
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

    return res.status(200).json({
      success: true,
      filters: {
        courts: courts.rows,
        judges: judges.rows,
        subjects: subjects.rows,
        topics: topics.rows,
        legislation: legislation.rows,
        years: years.rows,
      },
      data: {
        courts: courts.rows,
        judges: judges.rows,
        subjects: subjects.rows,
        topics: topics.rows,
        legislation: legislation.rows,
        years: years.rows,
      },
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
    const search = String(req.query.search || "").trim();

    const conditions = ["c.status = 'published'"];
    const values = [];

    if (search) {
      values.push(`%${search}%`);
      const index = values.length;

      conditions.push(`
                (
                    c.title ILIKE $${index}
                    OR c.petitioner ILIKE $${index}
                    OR c.respondent ILIKE $${index}
                    OR c.citation ILIKE $${index}
                    OR c.case_number ILIKE $${index}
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

                LIMIT $${values.length + 1}
                OFFSET $${values.length + 2}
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
   Published case details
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

    const caseResult = await pool.query(
      `
                SELECT
                    c.*,
                    ct.name AS court_name

                FROM cases c

                LEFT JOIN courts ct
                    ON ct.id = c.court_id

                WHERE c.id = $1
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

    const [judges, topics, legislation] = await Promise.all([
      pool.query(
        `
                SELECT j.id, j.name
                FROM case_judges cj
                JOIN judges j ON j.id = cj.judge_id
                WHERE cj.case_id = $1
                ORDER BY j.name
            `,
        [caseId],
      ),

      pool.query(
        `
                SELECT t.id, t.name, t.parent_id, t.description
                FROM case_topics ct
                JOIN legal_topics t ON t.id = ct.topic_id
                WHERE ct.case_id = $1
                ORDER BY t.name
            `,
        [caseId],
      ),

      pool.query(
        `
                SELECT
                    l.id AS legislation_id,
                    l.title AS legislation_title,
                    l.short_title,
                    ls.id AS section_id,
                    ls.section_number

                FROM case_legislation cl

                JOIN legislation l
                    ON l.id = cl.legislation_id

                LEFT JOIN legislation_sections ls
                    ON ls.id = cl.section_id

                WHERE cl.case_id = $1
                ORDER BY l.title, ls.section_number
            `,
        [caseId],
      ),
    ]);

    return res.status(200).json({
      success: true,
      case: {
        ...caseResult.rows[0],
        judges: judges.rows,
        topics: topics.rows,
        legislation: legislation.rows,
      },
    });
  } catch (error) {
    return sendDatabaseError(res, error, "retrieve case details");
  }
});

export default router;
