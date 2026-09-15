# Jiv Security & Privacy Hardening Backup

This file records the pre-hardening state and the intended product decisions for the security/privacy batch.

## Product decision
- Cycle Tracking should not be publicly available in the current minors-capable Jiv product.
- Prefer a polished, Jiv-style "Coming Soon" state over a broken/blank route where a visible entry point already exists.
- Existing implementation should remain recoverable rather than being irreversibly deleted in this batch.
- Account deletion must include Storage cleanup, not only database/auth deletion.
- Trigger-only database helper functions should not unnecessarily be executable through public/authenticated API roles.
- Verify/fix the Memories storage bucket/policy mismatch before enabling any memory-photo upload flow.

## Safety
Do not merge this hardening work directly to main until the branch has been tested and reviewed.
