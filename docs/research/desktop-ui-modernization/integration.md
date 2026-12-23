# Integration and rollback

Target the draft at `feat/aro-vercel-ui-sdk`. Its base is `4a5caf42b059fa54f71d5800ff764b913e1c1565`. The first commit, `e8a48816e6e3`, is the checkpoint of 38 inherited working files. Review that commit separately from modernization. The source files and original index in the owner checkout are protected by the preflight inventory and byte hashes.

PR #42 (release contract), PR #43 (startup), and the independent runtime branch are separate streams. When their changes are ready, reconcile them in a new integration checkout and rerun boot, update/packaging, browser and terminal scenarios together. Resolve conflicts against the authoritative runtime and startup behavior. Do not take generated screenshots, build products or test profiles into the integration branch.

To roll back a proposed UI change before integration, abandon this draft branch and keep the original checkout. If changes have already been integrated later, revert the integration commit or the modernization commits in reverse order through a new PR. The inherited checkpoint can remain in place when only modernization needs reversal. No profile data migration, runtime identifier rename, provider migration or storage schema change is required by this UI work.

Keep this PR in draft until the open Windows acceptance gates in the validation report have evidence. Review and merge decisions are separate from this delivery.
