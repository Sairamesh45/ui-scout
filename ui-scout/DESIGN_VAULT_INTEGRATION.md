# Design Vault integration contract

Design Vault reads `ui-scout/library/designs.json` directly and serves the corresponding asset from `ui-scout/screenshots`. The agent must use the following contract for every new discovery.

1. Before research, read `preferences/DESIGN_PROFILE.md`, `preferences/weights.json`, `preferences/feedback.jsonl`, `../design-vault-data/vault.json`, and the current design library. Feedback written by Design Vault is authoritative and must guide ranking; component feedback has twice the weight of binary status changes.
2. If `library/review-queue.json` has 30 pending designs, stop without researching. Do not run if `library/.research.lock` already exists and is less than two hours old.
3. Create `library/.research.lock` using exclusive creation before browsing. Remove it in a finally step. This prevents manual and scheduled sessions overlapping.
4. Use only an isolated, headless browser. Avoid OpenClaw's screenshot-description path: run `node scripts/capture-cdp.js <public-url> <unique-name.png>` to capture in a separate process, then inspect the resulting local image with your vision-capable image-reading tool. Verify the source and image before preparing a record. Never record a static image as an interaction capture.
5. Write one candidate record to a temporary JSON file outside `library/`, then run `node scripts/ingest-discovery.js <record.json>` from the project root. Never write `designs.json` or `review-queue.json` directly. The script uses an exclusive lock, atomic updates, source-URL deduplication, and verifies the screenshot.
6. After a successful ingestion, append a factual entry to `logs/research-history.jsonl`; then update the profile/weights based on feedback without deleting original feedback.
7. At most five new designs per session. A failure, blocked source, duplicate, or inaccessible page must be logged rather than retried aggressively.

The Design Vault UI polls the library and will show successfully ingested designs automatically. The agent must not create a second agent, a second scheduler, or a separate design database.

Select the research source and interface pattern after checking recent history. Rotate among public design communities, designer portfolios, engineering blogs, galleries and live product surfaces. Prefer a concrete dashboard, editor, mobile screen, component or workflow when recent entries are marketing pages. Visit the original interface or attributed public concept. Record the discovery page, original URL, creator, reason for selection and observed interface pattern. A static screenshot alone cannot verify motion. Record access failures and move on without bypassing restrictions. Use preference evidence for selection and reserve approximately one discovery in five for exploration.
