# Design Vault local read-only integration

The local service binds to `127.0.0.1:4173`. Authorized local coding agents may request `GET http://127.0.0.1:4173/api/agent-library`. The response contains the current derived profile, approved designs with original attribution and absolute screenshot paths, component references, collections, and negative preference signals. `GET /api/preferences` returns the inspectable profile. Existing screenshots are available through `/media/<design-id>`.

An empty approved list or preference profile means there is not yet evidence; do not invent references. Use designs for inspiration, not proprietary asset copying. This endpoint exposes no credentials and has no write operation.

Each project includes its direction, constraints, approved design references, saved components and preference evidence. The original collection membership remains in `items`. Use `references` for approved design handoffs. Components carry original screenshot paths, attribution and source URLs. Region saves also include pixel coordinates measured from the original top-left corner and an absolute PNG crop path.

Download a project handoff with `GET /api/projects/<collection-id>/brief`. Open the original local paths in the brief to inspect the images. Rejected patterns come from signed preference evidence. Observe the context, confidence, conflict flag and evidence counts when applying a preference.

The Design DNA model setting uses the existing authenticated Codex CLI. The environment setting `VAULT_FEEDBACK_MODEL` overrides it. Raw events stay in feedback.jsonl. Use Design DNA → Inspect feedback evidence to exclude or restore an interpretation. Search runs locally with the Potion Base 2M tokenizer and static embeddings under `~/.cache/design-vault/potion-base-2M`, using the installed Python numpy, safetensors and tokenizers packages. When unavailable the search endpoint uses multi-term text matching.

For a different Windows account, place `tokenizer.json` and `model.safetensors` from [minishlab/potion-base-2M at the tested revision](https://huggingface.co/minishlab/potion-base-2M/tree/389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da) in that cache folder, or set `VAULT_EMBEDDING_DIR` to their directory. Search requests remain local.
