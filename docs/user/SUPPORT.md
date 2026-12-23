# Get help with OLYQA

1. Run `olyqa doctor`. It checks your setup and lists what to fix.
2. Look through the [installation troubleshooting](../../INSTALL.md#troubleshooting) and [known issues](KNOWN-ISSUES.md).
3. Search the [existing issues](https://github.com/samjuniors/OLYQA/issues?q=is%3Aissue).
4. Still stuck? [Open an issue](https://github.com/samjuniors/OLYQA/issues/new/choose) and choose the bug, setup help or feature form.

OLYQA is maintained by one person, so replies can take a while.

## What to include in a bug report

- The output of `olyqa --version`, and your operating system.
- The steps that cause the problem.
- What you expected, and what happened instead.
- The relevant part of `olyqa logs errors`, or the output of `olyqa dump`.

To share a session, export it with secrets masked:

```bash
olyqa sessions export --redact
```

Read any file before you post it. Masking can miss things, so remove remaining keys, private paths and personal data yourself.

## Security problems

Don't open a public issue. Follow [SECURITY.md](../../SECURITY.md) to report it privately.
