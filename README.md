# LEXBD — Bangladesh Legal Research Platform

**LEXBD** is a digital legal research platform designed to make published judgments of Bangladesh courts easier to discover, search, organise, and study.

The platform provides a searchable case law directory with advanced search capabilities, legal classification, user accounts, saved judgments, and administrative tools for managing legal case records.

**Live Website:** [https://lexbd.vercel.app/](https://lexbd.vercel.app/)
**Backend API:** [https://lexbd-backend.onrender.com/](https://lexbd-backend.onrender.com/)
**GitHub Repository:** [https://github.com/MAS-Talukdar/lexbd](https://github.com/MAS-Talukdar/lexbd)

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [User Roles and Permissions](#user-roles-and-permissions)
- [Case Management and Classification](#case-management-and-classification)
- [Advanced Case Search](#advanced-case-search)
- [Database Structure](#database-structure)
- [Installation and Local Development](#installation-and-local-development)
- [Environment Configuration](#environment-configuration)
- [API Overview](#api-overview)
- [Deployment](#deployment)
- [Security](#security)
- [Development Guidelines](#development-guidelines)
- [Future Development](#future-development)

---

## Overview

LEXBD aims to provide a structured digital environment for researching Bangladesh case law.

Traditional legal research often requires searching through multiple sources, identifying relevant judgments, and manually organising legal authorities. LEXBD addresses these challenges through a centralised case directory and structured legal classification.

The platform is designed for:

- Law students and academic researchers.
- Legal practitioners and advocates.
- Legal academics and teachers.
- Researchers studying Bangladesh jurisprudence.
- Individuals interested in Bangladesh case law.

The long-term objective is to develop LEXBD into a comprehensive legal research platform with reliable case discovery, advanced search, and organised legal knowledge.

## Key Features

### 1. Case Law Directory

- Centralised directory of published judgments.
- Individual case detail pages.
- Case titles, case numbers and citations.
- Petitioner and respondent information.
- Court and decision date information.
- Judgment text and source references.
- Structured legal classification.

### 2. Advanced Case Search

- Search across case information.
- Exact-match search mode.
- Judgment-text search mode.
- Court-based filtering.
- Judge-based filtering.
- Legal subject filtering.
- Legal topic filtering.
- Legislation filtering.
- Decision-year filtering.
- Relevance-based search ordering.

### 3. User Dashboard

- User authentication.
- Personal research workspace.
- Advanced search interface.
- Saved judgments section.
- Account information.
- User session management.

### 4. Saved Judgments

Users can organise important judgments for future research through their personal saved-case collection.

### 5. Administrative Management

Administrative tools support the management of legal case records and platform information.

- Case creation and editing.
- Case publication management.
- Draft and published case workflows.
- Case archiving and restoration.
- Legal subject management.
- Legal topic management.
- Classification management.

### 6. Editor Workflow

The platform supports an editor role for legal case data management, with administrative control over publication.

The intended workflow separates case preparation from publication approval.

---

## Technology Stack

### Frontend

| Technology         | Purpose               |
| ------------------ | --------------------- |
| HTML5              | Page structure        |
| CSS3               | Custom styling        |
| Vanilla JavaScript | Application logic     |
| Tailwind CSS       | Utility-first styling |
| Lucide             | Interface icons       |

The frontend uses a lightweight, framework-free architecture.

### Backend

| Technology           | Purpose                       |
| -------------------- | ----------------------------- |
| Node.js              | JavaScript runtime            |
| Express.js           | REST API framework            |
| PostgreSQL           | Relational database           |
| Neon                 | Serverless PostgreSQL hosting |
| node-postgres (`pg`) | Database connectivity         |
| express-session      | Session management            |
| connect-pg-simple    | PostgreSQL session storage    |
| bcrypt               | Password hashing              |
| Helmet               | HTTP security headers         |
| CORS                 | Cross-origin access control   |
| express-rate-limit   | Request rate limiting         |
| dotenv               | Environment configuration     |

### Hosting and Deployment

| Service | Purpose                |
| ------- | ---------------------- |
| GitHub  | Source code repository |
| Vercel  | Frontend hosting       |
| Render  | Backend hosting        |
| Neon    | Database hosting       |

---

## System Architecture

LEXBD follows a separated frontend and backend architecture.

```text
                 USER
                   |
                   v
          LEXBD FRONTEND
          HTML / CSS / JS
                   |
                   v
             API REQUESTS
                   |
                   v
          EXPRESS BACKEND
                   |
          +--------+--------+
          |        |        |
          v        v        v
       ROUTES   MIDDLEWARE  AUTH
          |
          v
      PostgreSQL
        (Neon)
          |
          v
    CASE LAW DATA
```

### Frontend

The frontend handles:

- Page rendering.
- User interactions.
- Search forms and filters.
- Case result presentation.
- Case detail pages.
- Dashboard navigation.
- API communication.

### Backend

The backend handles:

- Authentication and authorisation.
- Session management.
- Case management.
- Advanced search.
- Database queries.
- Legal classification.
- Administrative operations.
- API responses.

### Database

PostgreSQL stores structured information about users, cases, courts, judges, legislation, legal topics, saved judgments, and user sessions.

---

## Project Structure

The repository is organised into separate frontend and backend directories.

```text
lexbd/
│
├── backend/
│   ├── config/
│   │   └── db.js
│   │
│   ├── middleware/
│   │
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── caseRoutes.js
│   │   ├── topicRoutes.js
│   │   ├── adminRoutes.js
│   │   ├── adminCaseRoutes.js
│   │   └── adminClassificationRoutes.js
│   │
│   ├── package.json
│   └── server.js
│
├── frontend/
│   ├── js/
│   │   ├── api.js
│   │   ├── user-dashboard.js
│   │   └── ...
│   │
│   ├── index.html
│   ├── login.html
│   ├── user-dashboard.html
│   ├── case.html
│   └── ...
│
├── .gitignore
└── README.md
```

*Note: This is a high-level structural overview. Additional files and directories may exist in the repository.*

---

## User Roles and Permissions

LEXBD uses role-based access control.

| Role   | Main Responsibilities                 |
| ------ | ------------------------------------- |
| Admin  | Full administrative control           |
| Editor | Create and edit case records          |
| User   | Search and access published judgments |

### Admin

Administrators are responsible for:

- Managing case records.
- Publishing and unpublishing cases.
- Archiving and restoring records.
- Managing legal classifications.
- Managing administrative workflows.

### Editor

Editors are responsible for:

- Creating case records.
- Editing case information.
- Preparing legal case data for publication.
- Updating classification information.

### User

Regular users can:

- Access their accounts.
- Search published judgments.
- Apply advanced search filters.
- View case details.
- Organise saved judgments.

---

## Case Management and Classification

Each case record is designed to contain structured legal information.

| Field                | Description                         |
| -------------------- | ----------------------------------- |
| Case Title           | Official title of the case          |
| Case Number          | Court case identification number    |
| Citation             | Published legal citation            |
| Petitioner/Appellant | Name of the petitioner or appellant |
| Respondent           | Name of the respondent              |
| Court                | Court that delivered the judgment   |
| Decision Year        | Year of the decision                |
| Decision Date        | Date of the judgment                |
| Legal Subject        | Primary legal subject               |
| Legal Topics         | Related legal topics                |
| Judges               | Judges associated with the case     |
| Legislation          | Relevant legislation                |
| Judgment Text        | Full or available judgment text     |
| PDF URL              | Link to the judgment PDF            |
| Source URL           | Original source reference           |

### Legal Classification

The classification system is designed to organise judgments by:

- Primary legal subjects.
- Related legal topics.
- Parent-child topic relationships.
- Relevant legislation.
- Statutory sections.

This structure helps users discover judgments through legal concepts rather than relying exclusively on keywords.

---

## Advanced Case Search

LEXBD uses PostgreSQL-based search functionality.

The case search system supports:

- General search.
- Exact-match search.
- Judgment-text search.
- Court filters.
- Judge filters.
- Legal subject filters.
- Legal topic filters.
- Legislation filters.
- Decision-year filters.

### Search Relevance

Search results should prioritise more directly relevant case information.

The intended ranking considers:

1. Exact case-title matches.
2. Case-title prefix matches.
3. Case-title partial matches.
4. Exact citation matches.
5. Case-number matches.
6. Petitioner and respondent matches.
7. Judgment-text matches.

PostgreSQL full-text search can also contribute to relevance ranking.

The purpose is to help legal researchers identify the most relevant judgments without manually examining every search result.

---

## Database Structure

LEXBD uses PostgreSQL with Neon as its hosted database provider.

The known database tables include:

| Table                | Purpose                             |
| -------------------- | ----------------------------------- |
| users                | User account information            |
| user_sessions        | Session storage                     |
| oauth_accounts       | OAuth account associations          |
| cases                | Main case records                   |
| courts               | Court information                   |
| judges               | Judge information                   |
| case_judges          | Case and judge relationships        |
| legal_topics         | Legal subject and topic information |
| case_topics          | Case and topic relationships        |
| legislation          | Legislation records                 |
| legislation_sections | Statutory sections                  |
| case_legislation     | Case and legislation relationships  |
| saved_cases          | User-saved judgments                |
| activity_logs        | Activity records                    |

### Database Relationships

The database uses relational structures to connect cases with courts, judges, topics, legislation, and users.

For example:

```text
                 CASES
                   |
       +-----------+-----------+
       |           |           |
       v           v           v
  CASE_JUDGES  CASE_TOPICS  CASE_LEGISLATION
       |           |           |
       v           v           v
     JUDGES    LEGAL_TOPICS  LEGISLATION
                               |
                               v
                      LEGISLATION_SECTIONS
```

### Search Optimisation

The case search implementation uses PostgreSQL full-text search capabilities, including a `search_vector` field.

This field is designed to support searches across case titles, parties, citations, case numbers, and judgment text.

---

## Installation and Local Development

### Prerequisites

Before running LEXBD locally, install:

- Node.js
- npm
- Git
- Visual Studio Code
- Access to a PostgreSQL database

### 1. Clone the Repository

```bash
git clone https://github.com/MAS-Talukdar/lexbd.git
```

Move into the project directory:

```bash
cd lexbd
```

### 2. Install Backend Dependencies

```bash
cd backend
npm install
```

### 3. Configure Environment Variables

Create a `.env` file inside the backend directory.

Use the configuration described in the Environment Configuration section.

Do not commit the actual `.env` file to GitHub.

### 4. Start the Backend

```bash
npm run dev
```

The local backend is configured to run at:

```text
http://localhost:5000
```

### 5. Start the Frontend

Open a second terminal:

```bash
cd frontend
```

Open the frontend directory in Visual Studio Code and launch `index.html` using the Live Server extension.

The frontend will typically be available at:

```text
http://localhost:5500
```

### 6. Test the Application

Open:

```text
http://localhost:5500
```

Check the following:

- Homepage.
- User registration and login.
- User dashboard.
- Advanced case search.
- Search filters.
- Case detail pages.
- Saved judgments.
- Admin and editor access.

The frontend and backend must use compatible local origins and API configuration.

---

## Environment Configuration

Create:

```text
backend/.env
```

Example configuration:

```env
NODE_ENV=development

PORT=5000

DATABASE_URL=your_postgresql_connection_string

SESSION_SECRET=your_long_random_session_secret

CLIENT_ORIGINS=http://localhost:5500
```

### Environment Variables

| Variable       | Purpose                      |
| -------------- | ---------------------------- |
| NODE_ENV       | Application environment      |
| PORT           | Backend server port          |
| DATABASE_URL   | PostgreSQL connection string |
| SESSION_SECRET | Session encryption secret    |
| CLIENT_ORIGINS | Allowed frontend origins     |

Additional variables may be required depending on the authentication and deployment configuration.

**Important:**

- Never publish database credentials.
- Never commit real session secrets.
- Do not expose private API credentials.
- Keep production and development environment variables separate.

---

## API Overview

The backend exposes REST API endpoints under `/api`.

The main API groups include:

| API Group                    | Purpose                          |
| ---------------------------- | -------------------------------- |
| `/api/auth`                  | Authentication and user sessions |
| `/api/cases`                 | Case directory and search        |
| `/api/topics`                | Legal classification             |
| `/api/admin`                 | Administrative operations        |
| `/api/admin/cases`           | Case administration              |
| `/api/admin/classifications` | Classification administration    |

### Case API

Important case operations include:

```text
GET /api/cases/search
GET /api/cases/filters
GET /api/cases/:id
```

### Authentication API

Authentication operations are provided through the authentication routes.

These include account login, current-user authentication checks, and logout.

The exact request parameters and response schemas should be taken from the corresponding backend route implementations.

---

## Deployment

LEXBD uses separate hosting services for the frontend and backend.

### Frontend — Vercel

Production URL:

[https://lexbd.vercel.app/](https://lexbd.vercel.app/)

The frontend is deployed through the GitHub repository.

### Backend — Render

Production API:

[https://lexbd-backend.onrender.com/](https://lexbd-backend.onrender.com/)

The Express backend runs as a Render web service.

### Database — Neon

Neon PostgreSQL provides the hosted relational database.

### Deployment Workflow

```text
Local Development
       |
       v
Visual Studio Code
       |
       v
Git Commit
       |
       v
GitHub (main branch)
       |
       +-------------------+
       |                   |
       v                   v
     Vercel              Render
   Frontend             Backend
       |                   |
       +---------+---------+
                 |
                 v
          Neon PostgreSQL
```

### Push Changes to GitHub

After making changes:

```bash
git add .
git commit -m "Update LEXBD"
git push origin main
```

Vercel and Render deployments should be checked after pushing changes.

---

## Security

Security is an important part of the LEXBD architecture.

The backend uses security-related middleware and authentication mechanisms, including:

- Password hashing with bcrypt.
- Session-based authentication.
- PostgreSQL-backed session storage.
- Role-based access control.
- Helmet security headers.
- CORS configuration.
- Rate limiting.
- Environment-based secret management.

Administrative operations should always be protected by backend authorisation checks.

Frontend visibility alone must never be treated as an access-control mechanism.

---

## Development Guidelines

To maintain the reliability of LEXBD:

1. Preserve the existing frontend and backend architecture.
2. Use PostgreSQL-compatible queries.
3. Validate user input before database operations.
4. Apply server-side role checks to protected endpoints.
5. Keep sensitive configuration outside source control.
6. Maintain consistent API response structures.
7. Avoid unverified legal case information.
8. Preserve original judgment sources wherever possible.
9. Test search and case-detail functionality after backend changes.
10. Avoid unnecessary database schema modifications.

### Legal Data Accuracy

LEXBD is intended to support legal research.

Case titles, citations, court names, dates, judgment texts, and statutory references should be based on reliable sources.

Unverified legal information should not be presented as authoritative.

---

## Future Development

The long-term development roadmap may include:

- More comprehensive Bangladesh case law coverage.
- Improved legal search and relevance ranking.
- Advanced citation-based search.
- Better judgment PDF access and organisation.
- More detailed legal topic classification.
- Improved case-to-legislation relationships.
- Enhanced saved research collections.
- Case comparison tools.
- Citation analysis.
- Judicial decision research tools.
- Improved research analytics.
- A more comprehensive legal research workspace.

---

## Project Information

**Project Name:** LEXBD
**Category:** Legal Technology / Legal Research
**Primary Jurisdiction:** Bangladesh
**Frontend:** HTML, CSS, JavaScript, Tailwind CSS
**Backend:** Node.js and Express.js
**Database:** PostgreSQL (Neon)
**Frontend Hosting:** Vercel
**Backend Hosting:** Render

**Repository:** [https://github.com/MAS-Talukdar/lexbd](https://github.com/MAS-Talukdar/lexbd)

---

*LEXBD is being developed as a legal research and case law discovery platform. Its objective is to make Bangladesh case law more accessible, searchable, and systematically organised.*
