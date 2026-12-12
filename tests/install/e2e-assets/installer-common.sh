#!/usr/bin/env bash
# Driver-only setup; these helpers never install into the caller's real HOME.
ARO_E2E_PUBLIC_HTTPS='https://github.com/samjuniors/aro-public.git'
ARO_E2E_PUBLIC_SSH='git@github.com:samjuniors/aro-public.git'
# beta.1 shipped the upstream clone URL. Rehearse those immutable installer
# bytes against the staged Aro commit, not upstream's moving main.
ARO_E2E_BETA1_HTTPS='https://github.com/NousResearch/hermes-agent.git'

arm_source_redirect() {
  local repo="$1" work="$2" serve="$3"
  local actual real_git quoted_git url cfg="$work/gitconfig" shim="$work/shim"
  actual="$(git -C "$repo" remote get-url origin)"
  real_git="$(command -v git)"
  quoted_git="$(printf '%q' "$real_git")"
  # Export the real git so later checks can observe the TRANSPORT url. After
  # this function the shim shadows `git` and reports the official origin for
  # `remote get-url origin` (so fork detection sees it); any check that must see
  # the file:// redirect instead has to bypass the shim via this path.
  export HERMES_E2E_REAL_GIT="$real_git"
  # A global file survives install.sh replacing GIT_CONFIG_COUNT/KEY_n/VALUE_n.
  printf '' > "$cfg"
  for url in "$actual" "$ARO_E2E_PUBLIC_HTTPS" "$ARO_E2E_PUBLIC_SSH" "$ARO_E2E_BETA1_HTTPS"; do
    "$real_git" config --file "$cfg" --add "url.file://$serve.insteadOf" "$url"
  done
  export GIT_CONFIG_GLOBAL="$cfg"
  [ "$(git -C "$repo" remote get-url origin)" = "file://$serve" ] \
    || fail 'git URL redirect did not reach the staged repository'

  # Transport is local, but fork detection must still see the official origin.
  mkdir -p "$shim"
  cat > "$shim/git" <<EOF
#!/usr/bin/env bash
prev2=""
prev1=""
for arg in "\$@"; do
  if [ "\$prev2" = remote ] && [ "\$prev1" = get-url ] && [ "\$arg" = origin ]; then
    printf '%s\n' '$ARO_E2E_PUBLIC_HTTPS'
    exit 0
  fi
  prev2="\$prev1"
  prev1="\$arg"
done
exec $quoted_git "\$@"
EOF
  chmod +x "$shim/git"
  export PATH="$shim:$PATH"
  [ "$(git -C "$repo" remote get-url origin)" = "$ARO_E2E_PUBLIC_HTTPS" ] \
    || fail 'git origin shim did not report the official repository'
  ok "git transport redirected via $cfg; origin reported by $shim/git"
}

# Keep the real release URL in .git/config while making sure it cannot
# reach the network in this rehearsal. The shim hides the rewritten URL.
assert_source_redirect() {
  local install="$1" serve="$2" configured observed
  configured="$(git -C "$install" config --get remote.origin.url)" || return
  case "$configured" in
    "$ARO_E2E_PUBLIC_HTTPS"|"$ARO_E2E_PUBLIC_SSH"|"$ARO_E2E_BETA1_HTTPS") ;;
    *) fail "origin is configured as '$configured', not a known installer origin"; return 1 ;;
  esac
  observed="$("${HERMES_E2E_REAL_GIT:-git}" -C "$install" remote get-url origin)" || return
  [ "$observed" = "file://$serve" ] || {
    fail "origin transport '$observed' is not redirected to the staged repo"; return 1;
  }
  ok "redirect is transport-only (configured: $configured, transport: $observed)"
}

# Print the commit an update ref names. NEXT is not a git ref: it mints a
# synthetic child of the install commit, so a leg that starts AT HEAD still
# has an update to take -- the one HEAD's own updater must handle. The child
# adds one marker file (a real tree diff, not an empty fast-forward) and
# lives only in the object store: no ref, no worktree change. A local
# `git clone --bare` copies objects/ wholesale, which is how it reaches
# serve.git; the drivers assert it arrived.
resolve_update_ref() {
  local repo="$1" parent="$2" ref="$3" blob tree
  if [ "$ref" != NEXT ]; then
    git -C "$repo" rev-parse "${ref}^{commit}"
    return
  fi
  blob="$(printf 'synthetic next commit for the HEAD -> NEXT install E2E leg\n' \
    | git -C "$repo" hash-object -w --stdin)" || return
  tree="$( { git -C "$repo" ls-tree -z "$parent"; printf '100644 blob %s\t.hermes-e2e-next\0' "$blob"; } \
    | git -C "$repo" mktree -z)" || return
  GIT_AUTHOR_NAME='Hermes E2E' GIT_AUTHOR_EMAIL='e2e@hermes.invalid' \
    GIT_COMMITTER_NAME='Hermes E2E' GIT_COMMITTER_EMAIL='e2e@hermes.invalid' \
    git -C "$repo" commit-tree "$tree" -p "$parent" -m 'e2e: synthetic next commit'
}

run_source_installer() {
  local repo="$1" work="$2" logs="$3" ref="$4" label="$5" desktop="${6:-}"
  local script="$work/install-$label.sh" text help_text rc=0
  # Buffer before grep: git show | grep -q can lose to SIGPIPE under pipefail.
  text="$(git -C "$repo" show "$ref:scripts/install.sh")" || return
  git -C "$repo" show "$ref:scripts/install.sh" > "$script" || return

  # v1.0.0-beta.1's tracked install.sh calls hermes_cli/source_completion.py,
  # but that tag already moved the implementation to aro_cli/source_completion.py
  # and contains no file at the legacy path. A fresh install from that tag is
  # therefore impossible; the supported scenario is an ALREADY-installed beta.1
  # checkout upgrading to HEAD. For this E2E seed only, adapt the temporary copy
  # of the historical installer to invoke the canonical file from the SAME tag.
  # The installed tree and its git SHA remain untouched; the real update path
  # still runs against HEAD, where the compatibility shim is tested separately.
  if grep -qF 'hermes_cli/source_completion.py' <<< "$text" \
    && ! git -C "$repo" cat-file -e "$ref:hermes_cli/source_completion.py" 2>/dev/null \
    && git -C "$repo" cat-file -e "$ref:aro_cli/source_completion.py" 2>/dev/null; then
    sed 's#hermes_cli/source_completion.py#aro_cli/source_completion.py#g' "$script" > "$script.compat" || return
    mv "$script.compat" "$script" || return

    # The same migration left the old build helper's generated-output allowlist
    # on hermes_cli/web_dist even though this tag's source_build.py writes to
    # aro_cli/web_dist. Adapt the temporary installer script so it adds that
    # destination only during the seed build, then restores the file before the
    # updater runs. The old checkout SHA and final worktree stay unchanged.
    python3 - "$script" <<'PY' || return
from pathlib import Path
import sys

path = Path(sys.argv[1])
text = path.read_text()
old = """    (cd "$INSTALL_DIR" && run_logged "Building the hermes command and apps" \\\n        "$boot_py" -I -B -X utf8 aro_cli/source_completion.py "${args[@]}") \\\n        || fail "app products or command publication failed"
"""
new = """    local compat_frontend="$INSTALL_DIR/scripts/build/frontend-common.mjs"
    local compat_backup="$compat_frontend.e2e-backup"
    local completion_status=0
    if [ -f "$compat_frontend" ] && grep -q "hermes_cli/web_dist" "$compat_frontend" && ! grep -q "aro_cli/web_dist" "$compat_frontend"; then
      cp "$compat_frontend" "$compat_backup" || fail "cannot back up historical frontend output allowlist"
      sed "s#'ui-tui/dist', 'hermes_cli/web_dist'#'ui-tui/dist', 'aro_cli/web_dist', 'hermes_cli/web_dist'#" "$compat_frontend" > "$compat_frontend.tmp" || fail "cannot adapt historical frontend output allowlist"
      mv "$compat_frontend.tmp" "$compat_frontend" || fail "cannot apply historical frontend output allowlist"
      printf '  [compat] historical seed: temporarily allowed aro_cli/web_dist in the beta.1 build helper\\n'
    fi
    (cd "$INSTALL_DIR" && run_logged "Building the hermes command and apps" \\\n        "$boot_py" -I -B -X utf8 aro_cli/source_completion.py "${args[@]}") || completion_status=$?
    if [ -f "$compat_backup" ]; then
      mv "$compat_backup" "$compat_frontend" || fail "cannot restore historical frontend output allowlist"
    fi
    [ "$completion_status" -eq 0 ] || fail "app products or command publication failed"
"""
if old not in text:
    raise SystemExit("historical stage_products block not found")
path.write_text(text.replace(old, new, 1))
PY
    printf '  [compat] historical seed: adapted the missing entrypoint and generated-output allowlist in the temporary installer only; restored the checkout before update\\n'
  fi
  local flags=(--skip-setup)
  # Historical (pre-PM) installers ran their own Playwright/npm browser
  # install, which is slow and can prompt for sudo; skip it there. A PM
  # installer (it enters `pm.cli`) gets no flag: its default install carries
  # agent-browser + Chromium, which is what users get, so the leg exercises it.
  # Rejection messages also mention --skip-browser, so trust only the help.
  help_text="$(bash "$script" --help < /dev/null 2>/dev/null)" || help_text=""
  if grep -qF -- --skip-browser <<< "$help_text" && ! grep -qF 'pm.cli' <<< "$text"; then
    flags+=(--skip-browser)
  fi
  if [ "$desktop" = desktop ]; then
    grep -qF -- --include-desktop <<< "$text" \
      || { fail "ref $ref does not support --include-desktop; this leg cannot mean what it claims"; return 1; }
    flags+=(--include-desktop)
  fi
  bash "$script" "${flags[@]}" < /dev/null 2>&1 | ts_prefix > "$logs/install-$label.log" || rc=$?
  log_group "install.sh ($label) transcript" "$logs/install-$label.log"
  [ "$rc" -eq 0 ] || { fail "install.sh ($label) exited $rc; log at $logs/install-$label.log"; return "$rc"; }
}
