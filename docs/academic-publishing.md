# Academic Content Publishing

Open **Admin → Academic Content** with an existing Tutorama admin account. Chapter 1 loads in review mode. To publish, upload both chapter files, select **Publish**, choose **Validate and preview**, then review the student notes and changes before confirming. **Load version history** shows the active release and audit events for the loaded chapter. Reactivation selects an earlier release without editing either version.

## Setup

Apply `supabase/migrations/20261222090000_academic_publishing.sql` after the existing migrations in staging. Import and activate the appropriate Topics Bank curriculum before trying to resolve a chapter. The application uses the current admin profile role and its existing server-only `SUPABASE_SERVICE_ROLE_KEY`. No browser-side privilege or new secret is required.

## Repository format

The original 0.1.0 sample remains reviewable. A publish candidate uses schema 0.2.0 and matching Markdown version and chapter metadata. Add a nonempty, ordered `student_notes` array to the canonical JSON. Each note supplies `id`, `title`, and Markdown `body`. An optional `concept_id` points to an existing concept. Omit it for a chapter-wide note. Keep IDs stable between releases so the comparison can distinguish edits from removals and additions.

Student Preview renders those notes alone. Practice questions, diagnostic material, and other reviewer-only content are kept in the internal repository snapshot.

## Verification

- Run `npm run lint`, `npm run build`, and `node tests/academic-publishing.mjs`.
- With the app and the disposable local Supabase stack running, set the normal local Supabase and site URL variables and run `node tests/academic-publishing-local.mjs`. That test uses the local Docker database container named `supabase_db_tutorama-local`, provisions temporary users and a fixture topic, and removes its data after the run.
- Before staging acceptance, use an academically approved Chapter 1 notes candidate. The generated fixture in the tests exercises the service without serving as approved academic content.
