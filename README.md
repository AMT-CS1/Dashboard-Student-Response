# Student Response & Misconception Dashboard

A local Next.js and TypeScript dashboard for exploring `Dataset_Real_Response_Mahasiswa.xlsx`, comparing McMiner LLM misconception detections against multiple-choice hits, annotating human review sheets, and importing new Excel or CSV batches.

## Requirements

- Node.js 22 or newer (uses the built-in `node:sqlite` module, so no native SQLite compilation is required)
- `Dataset_Real_Response_Mahasiswa.xlsx` placed in the repository root for initial seeding

## Setup

```bash
npm install
npm run seed
npm run dev
```

Open `http://localhost:3000`.

`npm run seed` parses `Dataset_Real_Response_Mahasiswa.xlsx` and creates `data/dashboard.db` with 71,618 rows across 12 indexed tables. Re-run `npm run seed` at any time to reset the database back to the original workbook.

## Views

- **Overview (`/`)**: Totals for responses, students, classes, MP misconception hit rates, PS all-tests pass rates, and human review progress. Filterable by class and week.
- **Misconceptions & Clusters (`/misconceptions`)**: Class-by-misconception hit-rate heatmap, weekly HW-to-LAB progression chart, and a searchable cluster table for IF-50-02 and IF-50-03.
- **LLM Single vs Multiple (`/llm-comparison`)**: Side-by-side counts for `comparison_status` and LLM-Judge labels (`semantic_match`, `novel_valid`, `invalid`, `judge_error`), plus a paginated student-week explorer.
- **Review Workbench (`/review`)**: Split-pane editor for the `Review` (2,933 rows) and `No detection` (227 rows) tabs. Shows evidence code, model explanation, and LLM-Judge reasoning next to editable fields (`Reviewer`, `Q1`, `Q2`, `Q3`, `Notes`, `Did it miss?`). Edits save to SQLite immediately and can be exported back to `.xlsx` via the Export Reviewed button.
- **Question Bank (`/questions`)**: Browse all 145 multiple-choice questions with live A/B/C/D student answer distributions and feedback, or switch to the 57 problem-solving questions with compiler pass rates.
- **Data Explorer (`/explorer`)**: Server-side search and pagination across all 59,354+ raw responses, with filters for Week, Activity Type (`HW_MP`, `HW_PS`, `LAB_MP`), MP Result, MC Tested, and Class, plus a modal for reading submitted pseudocode.
- **Add Data (`/upload`)**: Upload a full multi-sheet `.xlsx` workbook or a single-sheet `.xlsx`/`.csv` file. Headers are matched automatically to SQLite tables, with a preview step and a choice between appending rows or replacing target tables.

Click any student NIM anywhere in the app, or enter a NIM in the top search bar, to open the Student 360° drawer with that student's weekly timeline, submitted pseudocode, compiler output, and LLM detections.

## Project Structure

```text
scripts/
  seed.mjs                  # Seeds data/dashboard.db from Dataset_Real_Response_Mahasiswa.xlsx
src/
  lib/
    db.ts                   # SQLite connection and schema (node:sqlite)
    ingest.ts               # SheetJS preview, header detection, and transactional import
  components/
    DashboardShell.tsx      # Sidebar navigation, theme toggle, quick NIM lookup
    StudentDrawer.tsx       # Slide-over Student 360° profile
  app/
    page.tsx                # Overview
    misconceptions/         # Heatmap, HW->LAB progression, cluster explorer
    llm-comparison/         # Single vs Multiple comparison
    review/                 # Human review workbench + Excel export
    questions/              # MP distractor analyzer & PS pass rates
    explorer/               # Paginated raw response explorer
    upload/                 # File upload & import history
    api/                    # Next.js route handlers querying SQLite
```

## Scripts

- `npm run dev` starts the development server
- `npm run build` runs TypeScript checks and builds the production bundle
- `npm run start` serves the production build
- `npm run seed` rebuilds `data/dashboard.db` from `Dataset_Real_Response_Mahasiswa.xlsx`
