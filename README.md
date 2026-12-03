# VCE Study Hub

A mobile-first study dashboard for VCE **Chemistry, Specialist Mathematics, Latin and English**.

**Live app:** https://desilvafamily25-cmyk.github.io/vce-study-hub/

## Features

| Area | What it does |
| --- | --- |
| **Dashboard** | Resource coverage, unreviewed resources, current-design exam practice completed, weak topics, upcoming revision, next study actions, per-subject progress. |
| **Resource library** | Exam papers, reports, answers/solutions, formula sheets & data books, sample and NHT exams, study designs. Search + filters (subject, type, year, design, review, download), sort by priority. Source URL, local file reference, download & review status, topic/skill tags, personal notes. |
| **Study-design verification** | Every resource is *Current / Previous / Unverified* with publication date, verification date, verification status and alignment notes. New and generated resources always start **Unverified** – the app only shows a *hint* based on year and never reclassifies anything itself. Reference study-design periods are editable in Settings. |
| **Question bank** | Subject, topic, source, year, question number, difficulty, marks, linked resource, full attempt history (correct / partial / incorrect, error categories, time, notes), corrective learning notes, next revision date (auto spaced repetition, overridable). One-tap ✓ ½ ✗ logging from the list. |
| **Planner** | Day and week views, suggested daily / weekly independent-study plans, topic-level coverage and confidence, weak-topic identification, overdue tasks, printable checklists (today / week / outstanding / completed). |
| **Data** | Automatic browser storage, JSON export (uses the Android share sheet) and import (merge or replace), optional Supabase cloud sync across devices. |

## Priorities built in

Resources are ranked so that **current-design** VCAA examinations, reports, data books/formula sheets, sample and NHT papers come first. Old papers are never assumed to match the current study design.

## Cloud sync

See [docs/CLOUD_SYNC.md](docs/CLOUD_SYNC.md). Uses Supabase with Row Level Security; only the public anon/publishable key is ever used in the browser and the app rejects service-role/secret keys.

## Tech

React 19 · TypeScript · Vite · React Router (hash routing for GitHub Pages) · Supabase JS (lazy-loaded) · Vitest + Testing Library.

```
src/
  pages/        Dashboard, Resources, ResourceEdit, Questions, QuestionEdit, Planner, Settings
  lib/logic.ts  Scoring, spaced revision, weak topics, planning, sync merge, import validation
  lib/sync.ts   Supabase auth + pull/push
  store/        React context store with localStorage persistence and debounced sync
  data/seed.ts  Subjects, default topics, study-design reference values, labels
supabase/schema.sql   Table + RLS policies
```

## Deployment

Every push to `main` runs **.github/workflows/deploy.yml**: install → tests → type-check & build → publish `dist/` to the `gh-pages` branch → smoke-test the live URL. GitHub Pages serves the `gh-pages` branch.

Local development (optional): `npm install`, `npm run dev`, `npm test`.

## Restrictions honoured

The app never downloads VCAA materials, submits forms or contacts external organisations. All URLs and classifications are entered and edited by you.
