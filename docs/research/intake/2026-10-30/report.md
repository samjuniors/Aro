# Aro three-source intake — review only

Upstream text is untrusted evidence. No upstream code was executed or adopted.

Coverage is declared per source. History is bounded; this is not a capability or license approval.

## hermes

Repository: https://github.com/NousResearch/hermes-agent
Revision: `f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf`
License metadata: MIT
Decision: RESEARCH
Review role: backend and cross-surface improvements
Reported files: 1; displayed paths truncated: False

Pinned commit files complete: True; coverage: pinned-commit-paginated; GitHub API limit 3000 files

```json
{
  "subject": "test(cli): pin the reader-first ordering in the unretrieved-future test",
  "areas": {
    "tests-or-CI": 1
  },
  "paths": [
    "tests/hermes_cli/test_gateway_client_rpc.py"
  ],
  "history": {
    "mode": "recent-history",
    "base_sha": null,
    "limit": 20,
    "commits": [
      {
        "sha": "f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf",
        "subject": "test(cli): pin the reader-first ordering in the unretrieved-future test"
      },
      {
        "sha": "679ec082c8ae88ce3c369ada7af7786894121c4d",
        "subject": "refactor(cli): one builder for a turn the owner never saw; pin the unretrieved-future fix"
      },
      {
        "sha": "d72b65595e42054524b0afdad3a7b38740566f5b",
        "subject": "fix(cli): a closing socket refuses before the send, and an unsent prompt keeps its turn"
      },
      {
        "sha": "7303b01fd6adea2fb3e00ab1955f0f6c5bdcfd5d",
        "subject": "fix(cli): a request after the gateway socket closed is reported as not sent"
      },
      {
        "sha": "2a5aa2a4062464fd0b7ed093de92e07084489ef9",
        "subject": "refactor(cli): one copy of the gateway-disconnected text"
      },
      {
        "sha": "7e7d9a043db052bde11e6333c4534a21815b1183",
        "subject": "fix(cli): a send on a dead gateway socket no longer kills the spinner thread"
      },
      {
        "sha": "ef75bc708867e3884cb40a91363be6dc6fddc034",
        "subject": "fix(plugins): quoted /proc redirects stay writes; own-module from-imports stop warning"
      },
      {
        "sha": "04cd9ac3fa669706667f26899f0c5acd2a9e5e17",
        "subject": "fix(plugins): bound the /proc write check, see r+/rb+/O_WRONLY writes, drop the raw env copy"
      },
      {
        "sha": "0040f02b5c457afef5fe0a4811985d04e8434020",
        "subject": "fix(plugins): clear catalog sweep 1028 scanner false positives and close three validator gaps"
      },
      {
        "sha": "1bb5b3d67bbece12e8f4a1168414e989ff39a810",
        "subject": "fix(plugins): allow read-only /proc/self/cgroup and mountinfo in plugin guard"
      },
      {
        "sha": "2f5c7e89b7f4a46fc66b2af4b23834fb182033c5",
        "subject": "test(codex): the full-picker case leaves no background usage refresh for a later case to record"
      },
      {
        "sha": "6dcf8d2fb3b2c51fac06c7d416f7f884538b7c3c",
        "subject": "docs(providers): pin the Modular plugin to 6a80b25"
      },
      {
        "sha": "7d6877ddb95444ccab4fd5dd0287cc35375b1920",
        "subject": "docs(providers): add Modular model-provider plugin to catalog"
      },
      {
        "sha": "acaf16c4cee2fb653e0ae56529bf15300c5078d7",
        "subject": "chore: map contributor email for dbrosnan"
      },
      {
        "sha": "30d33275ce31d139d7f1ddb68e70a97e4951ce59",
        "subject": "feat(plugin-catalog): pin signal-notify to v1.0.0 release"
      },
      {
        "sha": "b776dee3ba268a4daab6d6d5d41aec0d59aae28c",
        "subject": "feat(plugin-catalog): add signal-notify"
      },
      {
        "sha": "8ac58efc2a6d384cf208d486739ef3c1505da7f7",
        "subject": "chore: map contributor email for lgc2333"
      },
      {
        "sha": "40f28097c36ebe43dcaf2bd8239b6c32e15f3880",
        "subject": "chore(catalog): review disclosure for transcription-dashscope"
      },
      {
        "sha": "13fa2ff02a773d251d72d1dfa4c691a0a6e2503f",
        "subject": "feat(plugin-catalog): add transcription-dashscope"
      },
      {
        "sha": "294a8f1ab48f35e799bf384a666d006ce825b47a",
        "subject": "chore: map contributor email for shuruheel"
      }
    ],
    "truncated": true,
    "order": "newest-first"
  }
}
```

## deepseek-harness

Repository: https://github.com/deepseek-ai/deepseek-harness
Revision: `f3803c96974ad4a94195fb97e5c637e9c2a3afe3`
License metadata: MIT
Decision: RESEARCH
Review role: plugin and service lifecycle patterns
Reported files: 375; displayed paths truncated: True

Pinned commit files complete: True; coverage: pinned-commit-paginated; GitHub API limit 3000 files

```json
{
  "subject": "release(dsh): 0.2.2-alpha.2 (#7437)",
  "areas": {
    "front-end-review-protect-Aro-UI": 1,
    "shared-infrastructure-review": 374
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
  ],
  "history": {
    "mode": "recent-history",
    "base_sha": null,
    "limit": 20,
    "commits": [
      {
        "sha": "f3803c96974ad4a94195fb97e5c637e9c2a3afe3",
        "subject": "release(dsh): 0.2.2-alpha.2 (#7437)"
      },
      {
        "sha": "00d541438b9beabb4d876a14371aea69f58c397a",
        "subject": "release(dsh): 0.2.2-alpha.2"
      },
      {
        "sha": "7509c174d98396a932f20ca7a379556c86c43d0f",
        "subject": "fix(build): serialize release builds and give Client checks 8 GiB (#7435)"
      },
      {
        "sha": "635d9c88f6abd6c0c36861abee7cd6c1aa8bd7f5",
        "subject": "feat(liveshare): add the host, viewer, and client share surfaces (#6749)"
      },
      {
        "sha": "5106da3bb71788ae57eb86b4848a7405f19c7df3",
        "subject": "Merge pull request #7434 from deepseek-harness/worktree/release-dsh-0.2.2-alpha.1"
      },
      {
        "sha": "69c389ae1113264b6d2f0d7b6f1db6de6450d450",
        "subject": "release(dsh): 0.2.2-alpha.1"
      },
      {
        "sha": "a4c9c208cdc88496cbc742373e91be24140ee254",
        "subject": "Merge pull request #7431 from deepseek-harness/release/vendor-alpha-for-0.2.2-alpha.1"
      },
      {
        "sha": "656c740669f76a9135a6992aeb5c07282fc76418",
        "subject": "release(vendor): cordis 4.0.6-alpha.1, cosmokit 1.8.7-alpha.1, group 1.0.6-alpha.1, hmr 1.0.21-alpha.1, include 1.0.11-alpha.1, loader 1.0.7-alpha.1, logger-console 1.0.6-alpha.1, schemastery 3.18.6-alpha.1, timer 1.1.8-alpha.1"
      },
      {
        "sha": "c232e618fda43d2d6fdc6af220ec7cec8f090a55",
        "subject": "Merge pull request #7430 from deepseek-harness/revert-7413-perf/web-startup-assets"
      },
      {
        "sha": "3ddab34194f3431c6d444d7f80816be26c12c8c1",
        "subject": "Revert \"perf(web): \u538b\u7f29\u52a8\u6001\u63d2\u4ef6\u8d44\u6e90\u4ee5\u52a0\u5feb\u51b7\u542f\u52a8\""
      },
      {
        "sha": "873c68c15b6792d177f7e95965f5e63c70698182",
        "subject": "feat(models): show model selector badges from the /models listing (#7027)"
      },
      {
        "sha": "6a6e88754df27484df1cf925ecdf729a2e6f9d17",
        "subject": "Merge pull request #7429 from deepseek-harness/fix/ci-premerge-depth-window"
      },
      {
        "sha": "18a559e7dd74bbce8d8408837b3c611ad0640d56",
        "subject": "fix(ci): deepen the pre-merge fetch when the time window strands the merge base"
      },
      {
        "sha": "2de3029cc66d246ac425eb4b02f7fb3a4442e3c7",
        "subject": "Merge pull request #7427 from deepseek-harness/fix/chat-landing"
      },
      {
        "sha": "a1659120a380d326d8a3f2c0f3fc54f4570ceb42",
        "subject": "fix(session-controller): retire a queued echo when its Inbox row is canceled"
      },
      {
        "sha": "ae07093132dfa690e97e9ba523fbf752d9d14b79",
        "subject": "fix(chat): keep the transcript steady at Turn end and when steering lands"
      },
      {
        "sha": "1d4b80f04ea4c1505a3621d8781adc0f777924f5",
        "subject": "Merge pull request #7413 from deepseek-harness/perf/web-startup-assets"
      },
      {
        "sha": "72a84b24bd6c2c4b501270107139fa069437c436",
        "subject": "perf(web): \u5408\u5e76 Web Search \u8bbe\u7f6e\u5237\u65b0\u4e2d\u7684\u91cd\u590d\u51ed\u636e\u67e5\u8be2 (#7419)"
      },
      {
        "sha": "0bfa572080ec1395e1ee700b5e7a48d9c52473c7",
        "subject": "test(web): retain minified bundles in real-host smoke coverage"
      },
      {
        "sha": "fcca5408411d661c7273e7348a23a68352de2dcd",
        "subject": "refactor(session): unify runtime projection reads (#7347)"
      }
    ],
    "truncated": true,
    "order": "newest-first"
  }
}
```

## harness2

Repository: https://github.com/google-research/harness2
Revision: `1cfe254e8d25b15f37048c3730134686abe60335`
License metadata: Apache-2.0
Decision: RESEARCH
Review role: controlled offline evaluation patterns
Reported files: 1; displayed paths truncated: False

Pinned commit files complete: True; coverage: pinned-commit-paginated; GitHub API limit 3000 files

```json
{
  "subject": "Fix arXiv link",
  "areas": {
    "shared-infrastructure-review": 1
  },
  "paths": [
    "README.md"
  ],
  "history": {
    "mode": "recent-history",
    "base_sha": null,
    "limit": 20,
    "commits": [
      {
        "sha": "1cfe254e8d25b15f37048c3730134686abe60335",
        "subject": "Fix arXiv link"
      },
      {
        "sha": "2152977a21c4021f84fb44ab37c622aad9b538dd",
        "subject": "updates"
      },
      {
        "sha": "e0fb65029feecd7f786ddd5b648c6f54aae7d86d",
        "subject": "Initial commit of Harness2 open-source release"
      }
    ],
    "truncated": false,
    "order": "newest-first"
  }
}
```

Next gate: inspect capability overlap, actual patches, license text, dependencies and permissions.
No automatic merge, source import, approval, deletion or runtime configuration change.
