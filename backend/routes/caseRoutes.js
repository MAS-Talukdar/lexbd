
import express from "express";
import { getPool } from "../config/db.js";

const router = express.Router();


// =====================================
// GET /api/cases/search
// Advanced Search for Published Cases
// =====================================

router.get("/search", async (req, res) => {
    try {
        const pool = getPool();

        // Pagination
        const page = Math.max(
            1,
            parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            50,
            Math.max(1, parseInt(req.query.limit, 10) || 12)
        );

        const offset = (page - 1) * limit;

        // Search parameters
        const search = String(
            req.query.q || req.query.search || ""
        ).trim();

        const searchMode = String(
            req.query.search_mode || "all"
        ).trim().toLowerCase();

        const allowedModes = ["all", "exact", "judgment"];

        if (!allowedModes.includes(searchMode)) {
            return res.status(400).json({
                success: false,
                message: "Invalid search_mode"
            });
        }

        // Filter parameters
        const courtId = req.query.court_id;
        const judgeId = req.query.judge_id;
        const subjectId = req.query.subject_id;
        const topicId = req.query.topic_id;
        const legislationId = req.query.legislation_id;

        const year = req.query.year;
        const yearFrom = req.query.year_from;
        const yearTo = req.query.year_to;

        const caseNumber = String(
            req.query.case_number || ""
        ).trim();

        const citation = String(
            req.query.citation || ""
        ).trim();

        const conditions = [
            "c.status = 'published'"
        ];

        const values = [];

        // Helper: Validate and apply ID filters
        const addIdFilter = (name, rawValue, column) => {
            if (
                rawValue === undefined ||
                rawValue === ""
            ) {
                return;
            }

            const id = Number(rawValue);

            if (!Number.isSafeInteger(id) || id <= 0) {
                throw new Error(`Invalid ${name}`);
            }

            values.push(id);

            conditions.push(
                `${column} = $${values.length}`
            );
        };


        // -----------------------------
        // General Search
        // -----------------------------

        if (search) {
            values.push(`%${search}%`);

            const searchIndex = values.length;

            if (searchMode === "judgment") {

                conditions.push(
                    `c.judgment_text ILIKE $${searchIndex}`
                );

            } else if (searchMode === "exact") {

                conditions.push(`
                    (
                        c.title ILIKE $${searchIndex}
                        OR c.petitioner ILIKE $${searchIndex}
                        OR c.respondent ILIKE $${searchIndex}
                        OR c.citation ILIKE $${searchIndex}
                        OR c.case_number ILIKE $${searchIndex}
                        OR c.judgment_text ILIKE $${searchIndex}
                    )
                `);

            } else {

                // Full-text search with partial-match fallback
                values.push(search);

                conditions.push(`
                    (
                        c.search_vector @@ plainto_tsquery(
                            'english',
                            $${searchIndex + 1}
                        )

                        OR c.title ILIKE $${searchIndex}
                        OR c.petitioner ILIKE $${searchIndex}
                        OR c.respondent ILIKE $${searchIndex}
                        OR c.citation ILIKE $${searchIndex}
                        OR c.case_number ILIKE $${searchIndex}
                        OR c.judgment_text ILIKE $${searchIndex}
                    )
                `);
            }
        }


        // -----------------------------
        // Court Filter
        // -----------------------------

        addIdFilter(
            "court_id",
            courtId,
            "c.court_id"
        );


        // -----------------------------
        // Judge Filter
        // -----------------------------

        if (
            judgeId !== undefined &&
            judgeId !== ""
        ) {
            const id = Number(judgeId);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid judge_id"
                });
            }

            values.push(id);

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM case_judges cj
                    WHERE cj.case_id = c.id
                    AND cj.judge_id = $${values.length}
                )
            `);
        }


        // -----------------------------
        // Legal Subject Filter
        // Includes its direct child topics
        // -----------------------------

        if (
            subjectId !== undefined &&
            subjectId !== ""
        ) {
            const id = Number(subjectId);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid subject_id"
                });
            }

            values.push(id);

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM case_topics ct

                    JOIN legal_topics t
                        ON t.id = ct.topic_id

                    WHERE ct.case_id = c.id

                    AND (
                        t.id = $${values.length}
                        OR t.parent_id = $${values.length}
                    )
                )
            `);
        }


        // -----------------------------
        // Legal Topic Filter
        // -----------------------------

        if (
            topicId !== undefined &&
            topicId !== ""
        ) {
            const id = Number(topicId);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid topic_id"
                });
            }

            values.push(id);

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM case_topics ct
                    WHERE ct.case_id = c.id
                    AND ct.topic_id = $${values.length}
                )
            `);
        }


        // -----------------------------
        // Legislation Filter
        // -----------------------------

        if (
            legislationId !== undefined &&
            legislationId !== ""
        ) {
            const id = Number(legislationId);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid legislation_id"
                });
            }

            values.push(id);

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM case_legislation cl
                    WHERE cl.case_id = c.id
                    AND cl.legislation_id = $${values.length}
                )
            `);
        }


        // -----------------------------
        // Exact Decision Year Filter
        // -----------------------------

        if (
            year !== undefined &&
            year !== ""
        ) {
            const decisionYear = Number(year);

            if (
                !Number.isInteger(decisionYear) ||
                decisionYear < 1800 ||
                decisionYear > 2100
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid year"
                });
            }

            values.push(decisionYear);

            conditions.push(
                `c.decision_year = $${values.length}`
            );
        }


        // -----------------------------
        // Decision Year From
        // -----------------------------

        if (
            yearFrom !== undefined &&
            yearFrom !== ""
        ) {
            const from = Number(yearFrom);

            if (
                !Number.isInteger(from) ||
                from < 1800 ||
                from > 2100
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid year_from"
                });
            }

            values.push(from);

            conditions.push(
                `c.decision_year >= $${values.length}`
            );
        }


        // -----------------------------
        // Decision Year To
        // -----------------------------

        if (
            yearTo !== undefined &&
            yearTo !== ""
        ) {
            const to = Number(yearTo);

            if (
                !Number.isInteger(to) ||
                to < 1800 ||
                to > 2100
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid year_to"
                });
            }

            values.push(to);

            conditions.push(
                `c.decision_year <= $${values.length}`
            );
        }


        // Validate year range
        if (
            yearFrom !== undefined &&
            yearFrom !== "" &&
            yearTo !== undefined &&
            yearTo !== "" &&
            Number(yearFrom) > Number(yearTo)
        ) {
            return res.status(400).json({
                success: false,
                message: "year_from cannot be greater than year_to"
            });
        }


        // -----------------------------
        // Case Number Filter
        // -----------------------------

        if (caseNumber) {
            values.push(`%${caseNumber}%`);

            conditions.push(
                `c.case_number ILIKE $${values.length}`
            );
        }


        // -----------------------------
        // Citation Filter
        // -----------------------------

        if (citation) {
            values.push(`%${citation}%`);

            conditions.push(
                `c.citation ILIKE $${values.length}`
            );
        }


        const whereClause = conditions.join(" AND ");


        // -----------------------------
        // Count Matching Cases
        // -----------------------------

        const countResult = await pool.query(
            `
                SELECT COUNT(*) AS total
                FROM cases c
                WHERE ${whereClause}
            `,
            values
        );

        const total = Number(
            countResult.rows[0].total
        );


        // -----------------------------
        // Retrieve Search Results
        // -----------------------------

        const casesQuery = `
            SELECT
                c.id,
                c.title,
                c.case_number,
                c.petitioner,
                c.respondent,
                c.citation,
                c.court_id,
                ct.name AS court_name,
                c.decision_year,
                c.decision_date,
                c.source_url,
                c.pdf_url,
                c.created_at,

                (
                    SELECT STRING_AGG(
                        j.name,
                        ', ' ORDER BY j.name
                    )
                    FROM case_judges cj

                    JOIN judges j
                        ON j.id = cj.judge_id

                    WHERE cj.case_id = c.id
                ) AS judge_names

            FROM cases c

            LEFT JOIN courts ct
                ON ct.id = c.court_id

            WHERE ${whereClause}

            ORDER BY
                c.decision_date DESC NULLS LAST,
                c.created_at DESC

            LIMIT $${values.length + 1}
            OFFSET $${values.length + 2}
        `;

        const casesResult = await pool.query(
            casesQuery,
            [...values, limit, offset]
        );


        const totalPages = Math.ceil(total / limit);


        return res.status(200).json({
            success: true,
            message: "Cases retrieved successfully",

            filters: {
                q: search,
                search_mode: searchMode,
                court_id: courtId || null,
                judge_id: judgeId || null,
                subject_id: subjectId || null,
                topic_id: topicId || null,
                legislation_id: legislationId || null,
                year: year || null,
                year_from: yearFrom || null,
                year_to: yearTo || null,
                case_number: caseNumber || null,
                citation: citation || null
            },

            pagination: {
                currentPage: page,
                limit,
                total,
                totalCases: total,
                totalPages
            },

            cases: casesResult.rows
        });

    } catch (error) {
        console.error(
            "Advanced case search error:",
            error.message
        );

        if (error.message.startsWith("Invalid ")) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to search cases"
        });
    }
});


// =====================================
// GET /api/cases/filters
// Get Advanced Search Filter Options
// =====================================

router.get("/filters", async (req, res) => {
    try {
        const pool = getPool();

        const [
            courtsResult,
            judgesResult,
            subjectsResult,
            topicsResult,
            legislationResult,
            yearsResult
        ] = await Promise.all([

            // Courts
            pool.query(`
                SELECT id, name
                FROM courts
                ORDER BY name ASC
            `),

            // Judges
            pool.query(`
                SELECT id, name
                FROM judges
                ORDER BY name ASC
            `),

            // Legal Subjects
            pool.query(`
                SELECT
                    id,
                    name,
                    description
                FROM legal_topics
                WHERE parent_id IS NULL
                ORDER BY name ASC
            `),

            // Legal Topics
            pool.query(`
                SELECT
                    id,
                    name,
                    parent_id,
                    description
                FROM legal_topics
                WHERE parent_id IS NOT NULL
                ORDER BY name ASC
            `),

            // Legislation
            pool.query(`
                SELECT
                    id,
                    title,
                    short_title,
                    year
                FROM legislation
                ORDER BY year DESC NULLS LAST, title ASC
            `),

            // Published Decision Years
            pool.query(`
                SELECT DISTINCT decision_year
                FROM cases
                WHERE status = 'published'
                AND decision_year IS NOT NULL
                ORDER BY decision_year DESC
            `)
        ]);


        return res.status(200).json({
            success: true,
            message: "Search filters retrieved successfully",

            filters: {
                courts: courtsResult.rows,
                judges: judgesResult.rows,
                subjects: subjectsResult.rows,
                topics: topicsResult.rows,
                legislation: legislationResult.rows,

                years: yearsResult.rows.map(
                    item => item.decision_year
                )
            }
        });

    } catch (error) {
        console.error(
            "Search filters error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve search filters"
        });
    }
});


// =====================================
// GET /api/cases
// Get Published Cases with Pagination
// =====================================

router.get("/", async (req, res) => {
    try {
        const pool = getPool();

        const page = Math.max(
            1,
            parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            50,
            Math.max(1, parseInt(req.query.limit, 10) || 10)
        );

        const offset = (page - 1) * limit;

        const search = String(
            req.query.search || ""
        ).trim();

        const values = [];

        const conditions = [
            "c.status = 'published'"
        ];

        if (search) {
            values.push(`%${search}%`);

            conditions.push(`
                (
                    c.title ILIKE $${values.length}
                    OR c.petitioner ILIKE $${values.length}
                    OR c.respondent ILIKE $${values.length}
                    OR c.citation ILIKE $${values.length}
                    OR c.case_number ILIKE $${values.length}
                )
            `);
        }

        const whereClause = conditions.join(" AND ");


        const countResult = await pool.query(
            `
                SELECT COUNT(*) AS total
                FROM cases c
                WHERE ${whereClause}
            `,
            values
        );

        const total = Number(
            countResult.rows[0].total
        );


        const casesResult = await pool.query(
            `
                SELECT
                    c.id,
                    c.title,
                    c.case_number,
                    c.petitioner,
                    c.respondent,
                    c.citation,
                    c.court_id,
                    ct.name AS court_name,
                    c.decision_year,
                    c.decision_date,
                    c.pdf_url,
                    c.source_url,
                    c.created_at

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
            [...values, limit, offset]
        );


        const totalPages = Math.ceil(total / limit);


        return res.status(200).json({
            success: true,
            message: "Published cases retrieved successfully",

            pagination: {
                currentPage: page,
                limit,
                total,
                totalCases: total,
                totalPages
            },

            cases: casesResult.rows
        });

    } catch (error) {
        console.error(
            "Get cases error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve cases"
        });
    }
});


// =====================================
// GET /api/cases/:id
// Get Complete Published Case Details
// =====================================

router.get("/:id", async (req, res) => {
    const caseId = Number(req.params.id);

    if (
        !Number.isSafeInteger(caseId) ||
        caseId <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid case ID"
        });
    }

    try {
        const pool = getPool();

        const caseResult = await pool.query(
            `
                SELECT
                    c.id,
                    c.title,
                    c.case_number,
                    c.petitioner,
                    c.respondent,
                    c.citation,
                    c.decision_year,
                    c.decision_date,
                    c.judgment_text,
                    c.pdf_url,
                    c.source_url,
                    c.created_at,
                    c.updated_at,
                    ct.name AS court_name

                FROM cases c

                LEFT JOIN courts ct
                    ON ct.id = c.court_id

                WHERE c.id = $1
                AND c.status = 'published'

                LIMIT 1
            `,
            [caseId]
        );


        if (caseResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Published case not found"
            });
        }


        // Judges
        const judgeResult = await pool.query(
            `
                SELECT
                    j.id,
                    j.name

                FROM case_judges cj

                JOIN judges j
                    ON j.id = cj.judge_id

                WHERE cj.case_id = $1

                ORDER BY j.name
            `,
            [caseId]
        );


        // Legal Topics
        const topicResult = await pool.query(
            `
                SELECT
                    t.id,
                    t.name,
                    t.parent_id,
                    t.description

                FROM case_topics ct

                JOIN legal_topics t
                    ON t.id = ct.topic_id

                WHERE ct.case_id = $1

                ORDER BY t.name
            `,
            [caseId]
        );


        // Legislation and Sections
        const legislationResult = await pool.query(
            `
                SELECT
                    l.id AS legislation_id,
                    l.title AS legislation_title,
                    l.short_title,
                    l.year AS legislation_year,
                    ls.id AS section_id,
                    ls.section_label,
                    ls.section_title,
                    ls.section_text

                FROM case_legislation cl

                JOIN legislation l
                    ON l.id = cl.legislation_id

                JOIN legislation_sections ls
                    ON ls.id = cl.section_id
                    AND ls.legislation_id = cl.legislation_id

                WHERE cl.case_id = $1

                ORDER BY
                    l.title,
                    ls.section_label
            `,
            [caseId]
        );


        return res.status(200).json({
            success: true,

            case: {
                ...caseResult.rows[0],
                judges: judgeResult.rows,
                topics: topicResult.rows,
                legislation: legislationResult.rows
            }
        });

    } catch (error) {
        console.error(
            "Case details error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Could not retrieve case details"
        });
    }
});


export default router;
