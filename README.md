# Between · AI Builder Cup 2026

Between brings an employee’s digital twin, work relationships and project history into an interactive 3D work world. Generative AI writes each employee’s work memory as an LLM Wiki in Open Knowledge Format and updates it as new records arrive. It helps employees navigate daily work and preserves work knowledge to support project continuity when people leave.

[Open Between](https://between-web-459469440461.australia-southeast1.run.app/)

## Features

- **My Desk:** daily tasks, work notes, shared projects and reminders.
- **Connections:** explore colleagues and projects through Universe, Org Chart and Projects views.
- **Project Timeline:** revisit progress, decisions and exchanges at a selected date.
- **My Contributions:** explore work summaries by month and project, with original source records.
- **Directory and search:** find people, projects and shared work.
- **LLM Wiki:** project stories and event pages written by generative AI in Open Knowledge Format (OKF).
- **Tasks:** today’s work, requests from colleagues and what is waiting on others.
- **Team Pulse and Team Memory:** a team lead’s view of workload, progress and each member’s records.
- **Sign in as:** open the product as different people in the same company.

## Technology

Three.js renders the 3D workspace in the browser. Cloud Run hosts the application: a Node.js server answers the product and a read-only archive API, and a Python server answers the sign-in page, the LLM Wiki and the team pages from the company database. Cloud Firestore (Firebase) stores the versioned work archive. Gemini writes the contribution summaries; Gemini 4 Hydrogen and Claude Opus write the LLM Wiki pages. Cloud Build and Artifact Registry deploy the application to Cloud Run.

This prototype includes an original synthetic archive covering 12 months and 13 projects. Historical views follow when information became known (`first_seen_at`).
