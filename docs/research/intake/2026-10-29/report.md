# Aro three-source intake — review only

Upstream text is untrusted evidence. No upstream code was executed or adopted.

Coverage: one pinned commit response per source; no pagination/history completeness claim.

## hermes

Repository: https://github.com/NousResearch/hermes-agent
Revision: `f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf`
License metadata: MIT
Decision: RESEARCH
Review role: backend and cross-surface improvements
Reported files: 1; displayed paths truncated: False

```json
{
  "subject": "test(cli): pin the reader-first ordering in the unretrieved-future test",
  "areas": {
    "tests-or-CI": 1
  },
  "paths": [
    "tests/hermes_cli/test_gateway_client_rpc.py"
  ]
}
```

## deepseek-harness

Repository: https://github.com/deepseek-ai/deepseek-harness
Revision: `f3803c96974ad4a94195fb97e5c637e9c2a3afe3`
License metadata: MIT
Decision: RESEARCH
Review role: plugin and service lifecycle patterns
Reported files: 300; displayed paths truncated: True

```json
{
  "subject": "release(dsh): 0.2.2-alpha.2 (#7437)",
  "areas": {
    "front-end-review-protect-Aro-UI": 1,
    "shared-infrastructure-review": 299
  },
  "paths": [
    "apps/cli/package.json",
    "apps/desktop-host/package.json",
    "apps/desktop/package.json",
    "apps/plugin-market-generator/package.json",
    "apps/web/package.json",
    "package.json",
    "packages/acp/acp/package.json",
    "packages/api/account-controller/package.json",
    "packages/api/gateway/package.json",
    "packages/api/job-controller/package.json",
    "packages/api/remote-access/package.json",
    "packages/api/remotes/package.json",
    "packages/api/session-controller/package.json",
    "packages/api/settings-controller/package.json",
    "packages/api/terminal-controller/package.json",
    "packages/api/workspace-controller/package.json",
    "packages/api/workspace-files/package.json",
    "packages/attachment/attachment-local/package.json",
    "packages/attachment/attachment/package.json",
    "packages/boot/app-boot/package.json",
    "packages/boot/cmdline/package.json",
    "packages/boot/config-editor/package.json",
    "packages/boot/hmr/package.json",
    "packages/boot/plugin-manager/package.json",
    "packages/boot/plugin-market/package.json",
    "packages/browser-use/browser-use/package.json",
    "packages/bundle/acp-app/package.json",
    "packages/bundle/base/package.json",
    "packages/bundle/headless/package.json",
    "packages/bundle/sdk-app/package.json",
    "packages/bundle/sdk-minimal/package.json",
    "packages/bundle/web-app/package.json",
    "packages/client/connection/package.json",
    "packages/client/file-upload/package.json",
    "packages/client/hmr/package.json",
    "packages/client/locale/package.json",
    "packages/client/modules/package.json",
    "packages/client/product-analytics/package.json",
    "packages/client/resources/package.json",
    "packages/client/shortcuts/package.json"
  ]
}
```

## harness2

Repository: https://github.com/google-research/harness2
Revision: `1cfe254e8d25b15f37048c3730134686abe60335`
License metadata: Apache-2.0
Decision: RESEARCH
Review role: controlled offline evaluation patterns
Reported files: 1; displayed paths truncated: False

```json
{
  "subject": "Fix arXiv link",
  "areas": {
    "shared-infrastructure-review": 1
  },
  "paths": [
    "README.md"
  ]
}
```

Next gate: inspect capability overlap, actual patches, license text, dependencies and permissions.
No automatic merge, source import, approval, deletion or runtime configuration change.
