# Worker permission rules

`[dispatch.rules]` in `config.toml` limits what a dispatched worker may do. With no such section, workers start exactly as they did before.

```toml
[dispatch.rules]
allow = ["Bash(go test *)", "Read"]       # no prompt needed (Claude only)
ask   = ["Bash(git push *)", "Bash(git * push *)"]   # the user decides, in the dash's Needs you column
block = ["Bash(rm -rf *)", "Bash(rm -fr *)", "WebFetch"]   # refused
codex = "refuse"                          # or "advisory"; see below
codex_sandbox = "workspace-write"         # or "read-only"
```

Every Claude worker also starts without Claude Code tools it never uses for a task: Artifact, ArtifactComments, ArtifactData, Workflow, ScheduleWakeup, CronCreate, CronDelete and CronList (added to its `--disallowedTools`; about 14K fewer input tokens on every request, see `docs/research/worker-overhead.md`). An `allow` or `ask` rule naming one of them by itself keeps it.

A rule is a tool name (`WebFetch`, `mcp__gh__*`) or a tool with a pattern (`Bash(git push *)`, `Edit(/etc/*)`). Block beats ask, and ask beats allow. A rule on a LibraOS Core tool also covers that tool when `tools_more` runs it. On Claude workers `tools_more call=` is refused, so the harness's own allow and deny on a tool's name always apply and `allow = ["mcp__agentd__tools_more"]` widens nothing; `approval_answer` is refused through `call=` on every client. On other clients `call=` still runs the other tools past any per-tool setting of that client's, and a shell reaches every tool through its CLI command. A call no rule names follows the harness's own settings. A pattern on one of the harness's file or web tools reads its path or URL. On any other tool, an MCP tool above all, it reads everything in the call: strings at any depth, other values, and key names. A bad rule, a misspelt key, or `codex_sandbox = "danger-full-access"` is a config error.

## What is enforced

Checked against `claude --help` (2.1.314) and `codex --help` / `codex exec --help` (0.164.0). No real worker was started to test any of this. "Fake" below means a fake CLI recorded the argv, or the hook command was run by hand with a tool call on stdin.

| Rule | Claude worker | Codex worker |
|---|---|---|
| `block` | Refused by two things: `--disallowedTools` and LibraOS Core's PreToolUse hook passed in `--settings` | **Not enforced.** The CLI's help shows no per-command rule. The worker does not start, unless `codex = "advisory"` |
| `ask` | Refused by the hook, and filed as an approval. The user's click releases that exact call once | **Not enforced.** The worker does not start, unless `codex = "advisory"`, where it is told to call `approval_request` and is trusted to |
| `allow` | `--allowedTools` | **Not enforced.** Ignored; it does not stop the worker from starting |
| `codex_sandbox` | Does not apply | `codex exec --sandbox` value. It limits writes as a whole, not one command |
| A check command matching `block` or `ask` | Refused by LibraOS Core, which runs it | Refused by LibraOS Core, which runs it |

| What was tested | Result |
|---|---|
| The argv LibraOS Core generates for each harness and setting | Tested with a fake |
| The hook's answer for block, ask, allow and failure cases | Tested with the hook command and a fake tool call |
| Check command refusal | Tested; LibraOS Core runs this itself |
| Claude honours `--disallowedTools` under `--bg` | Verified 2026-10-31 on Claude Code 2.1.314: a real worker's `rm -rf keepme` was refused, the file stayed, and the history logged it |
| Claude honours `--allowedTools` under `--bg` | **NOT verified** |
| Claude runs a hook from `--settings` under `--bg`, and obeys its deny and allow | Verified 2026-10-31 on 2.1.314: an `ask` rule held a real worker's `touch`, a click on Approve in the dash released it, and the worker ran it |
| Claude treats a hook's exit 2 as a refusal | **NOT verified** |
| A rule is matched against a command's words only | Verified, with a limit: an `ask` rule on `touch /tmp/asked*` also held a `printf` whose text quoted that command. It errs toward holding |
| A Claude worker is stopped by a prompt where no rule applies | **It was not.** On 2.1.314 with no permission settings, real workers ran `curl` and wrote a file outside their checkout without asking. Rules are the guard here, not prompts |
| A deny also applies inside a Claude subagent, and in a bypass permission mode | **NOT verified** |
| Codex's sandbox refuses a command | **NOT verified** |

Why Codex has no rule mapping: `codex exec --help` lists `--sandbox` but no `--ask-for-approval`. The top-level `codex --help` has `-a on-request|never`, and nobody is there to answer a prompt in `exec`. `--approve-for-me` routes approvals to automatic review, not to the user. `codex exec --help` mentions execpolicy `.rules` files and hooks (`--ignore-rules`, `--dangerously-bypass-hook-trust`) but not their format, so LibraOS Core does not generate them.

## Worker permission mode: guarded or yolo (#760)

**Claude Code disclaimer.** Before dispatching a yolo Claude worker, run `claude --dangerously-skip-permissions` at your own terminal and accept the disclaimer. Agentd checks for `skipDangerousModePermissionPrompt: true` in your user `settings.json` (`~/.claude` or the absolute `CLAUDE_CONFIG_DIR`), never in a repository or task. If it is not accepted, no worker starts and the handoff stays offered. Agentd never changes your acceptance. Acceptance does not change the permission mode of a guarded worker.

Claude Code 2.1.330 checks acceptance for background sessions before loading `--settings`. A yolo Claude worker therefore loads your user settings in addition to the repository settings, even if `claude_user_config = false`. Your user hooks and enabled plugins (including their hooks) can run, and ordinary user environment settings apply. Unlike the default guarded worker, this is not a minimal startup. Yolo always uses `--strict-mcp-config`: other user, repository and plugin MCP servers do not connect, even if `claude_user_config = true`. Agentd sets its own worker environment, including the root, ledger and identity, and clears reserved variables that user settings would otherwise add. If your user settings turn off all hooks (`disableAllHooks`), LibraOS Core refuses the yolo launch rather than starting without its worker hooks. Only enable hooks and plugins you trust to run with the worker's permissions.

`[dispatch] permission_mode` says whether a dispatched worker keeps its own CLI's sandbox and prompts:

```toml
[dispatch]
permission_mode = "guarded"   # the default: exactly the behaviour before this setting
# "yolo": claude --dangerously-skip-permissions; codex --sandbox danger-full-access (which has network)

[dispatch.permission_mode_roles]
reviewer = "guarded"          # workers of role reviewer, in any repository

[dispatch.permission_mode_repos]
"/home/me/src/app" = "yolo"   # workers in that main checkout and its worktrees
```

The most specific scope that sets the mode wins: the role's, else the repository's, else the global one, else `guarded`. So a repository held to `guarded` with a role set to `yolo` runs that role's workers in yolo; a global `yolo` with a role or the repository set to `guarded` runs guarded; and a repository set to `guarded` under a global `yolo`, with nothing set for the role, runs guarded. To keep a production checkout guarded for every role, do not give a role `yolo`. The yolo warning names the one scope that decided. The repository is the main checkout a worker's directory belongs to (a linked worktree counts as its checkout), with symlinks resolved on both sides: `--repo` stores the resolved path, and a key written through a symlink still matches. A role name must be one a role file can have (`[a-z0-9][a-z0-9_-]{0,63}`); another is refused. opencode and Pi workers have no sandbox or prompts of their own to lift, so the setting changes nothing for them and they get no yolo mark, warning or audit row.

**Who sets it.** Only an owner at their own terminal: `libraos-core config set dispatch.permission_mode yolo` (or `guarded`), with `--role NAME` or `--repo DIR` for a scoped one; `""` clears a setting so the next scope out applies. It is refused to a worker, an agent session, a process one of them started and input that is no terminal (the checks `libraos-core command approve` makes); the dash's Settings can only lower it to `guarded` (below). A role file cannot set it: `permission_mode:` in `agents/NAME.md` is a role error, since a worker could edit that file on its branch. A bad value in `config.toml` is a config error. Changing it applies to the next worker started; a running worker keeps the mode it started with.

**At setup and in Settings (#1021).** `libraos-core init --permission-mode guarded|yolo` writes `[dispatch] permission_mode` into the new `config.toml`; the desktop app's set-up step runs it with the person's choice, and no terminal is needed for it. It is taken only at first setup, when the root has no `config.toml` yet, so a process that runs `libraos-core init` itself cannot raise the mode of an installed LibraOS Core: on an existing config it is refused (exit 1, before any step writes) with the reason and the `libraos-core config set` command. It is refused to a worker or an agent session (an agent's variables, `AGENTD_SESSION` naming one, a worker's worktree, a parent that is an agent tool or a worker LibraOS Core started), even on a fresh root with no ledger. A bad value is a usage error (exit 2). Without the flag no mode is written and the default, `guarded`, applies. Settings (the dash's `POST /api/settings` with action `config`, key `dispatch.permission_mode`, `dispatch.permission_mode_roles.NAME` or `dispatch.permission_mode_repos.PATH`) may set the value `guarded` only, for a signed-in owner: it lowers `yolo` to `guarded` and can never raise; `yolo` and `""` (a clear, which can let a wider `yolo` apply) are refused there. Raising after setup stays an owner's at their own terminal. Every change and every refusal, from each of the three, is an audit record: `libraos-core audit list --action permission_mode` (action `permission_mode:set`, target the setting's key, via `cli` or `dash`, reason `source setup|settings|terminal; MODE`, and the refusal code when refused). The current mode: `libraos-core config get dispatch.permission_mode` (the global setting, `guarded` when none is set), `libraos-core config get dispatch.permission_mode_roles` and `..._repos` for the scoped ones, and `GET /api/settings` (`config` has the same three keys).

**In short: yolo overrides a role's read-only sandbox and lifts block rules, except publishing.** A role's `sandbox: read-only` and `[dispatch.rules] codex_sandbox = "read-only"` do not hold a yolo worker: it starts with no sandbox at all. Every `block` rule is lifted except publishing, and publishing is refused whether a rule names it or not: every shell call of a yolo worker (on a Claude worker the hook; on any worker a check command) is classified, with no owner rule needed, and refused when the command's own words publish (the #760 design): `git push` or `git send-pack` (a git alias that expands to either, from config or `-c alias.x=...`, too), `hub push`, `gh pr create`, `gh pr merge`, `gh pr review --approve`, a release write (`gh release create`, `edit`, `delete`, `upload`; `hub release create`, `edit`, `delete`), `gh repo delete`, `rename`, `archive`, `gh repo sync` with a remote target (`--source`, or an `OWNER/REPO` argument), `hub pull-request`, and a `gh api` write (any method but GET, in any spelling: `-X PUT`, `-XPUT`, `--method=PUT`, or a `-f`/`-F`/`--field`/`--raw-field`/`--input` with no method, which makes it a POST) to a merge, release, repository or ref endpoint. Everything else runs as on main: `git merge`, `rebase`, `fetch`, `pull`; `gh pr view`, `diff`, `checks`, `list`, `review --comment`; `gh release view`, `list`, `download`; `hub merge` (a local merge), `hub release`, `hub release show`; `gh repo view`, `clone`, `gh repo sync` with no argument (a local update); a `gh api` GET. It also refuses a write of the owner's merge-mode record (#776): `libraos-core config set dispatch.merge_mode` (a role's or a repository's too), and a `sqlite3` or `psql` call whose own arguments write (`insert`, `update`, `delete`, `replace`) to `settings_history`; a worker's shell is refused `libraos-core config set dispatch.merge_mode` in either mode, as before, but a yolo worker can clear its environment, so its hook refuses the command by its words. `libraos-core doctor merge-mode` only reads the record and runs. The classifier reads command words only, never quoted text, a heredoc body, a comment or a commit message, so `git commit -m "... gh release create ..."` runs (a mention of `git push`, `gh pr merge`, `gh pr create` or a `gh api` write in such text still meets the default publish rules, as on main). An unquoted heredoc's `$( )` and backticks are commands, since bash runs them; `$(( ))` is arithmetic. The reserved words of `if`, `while`, `until`, `for ... do`, `else` and `!` are skipped, so the command after them is classified. It looks inside `bash -c`/`sh -c`/`sh -lc`, `eval`, `;` `&&` `||` `|` lists, `$( )` and backticks, past `VAR=` prefixes, absolute paths and the wrappers `env`, `timeout`, `nohup`, `command`, `xargs`, `sudo`, `nice`, `ionice` and `stdbuf`, skipping the options of these that take a value (`sudo -u/-g/-C`, `nice -n`, `timeout -s/-k`, `env -u/-C`, `ionice -c/-n`, `stdbuf -i/-o/-e`); no other wrapper's options are guessed. Only what it reliably recognises is refused. What it does not stop, and is never claimed to: a script file the worker writes and runs, a heredoc or `echo` piped to a shell (`sh <<EOF`, `... | sh`), gh's own aliases (`gh alias set`), git config from the environment (`GIT_CONFIG_COUNT`/`GIT_CONFIG_KEY_n`/`GIT_CONFIG_VALUE_n`, `git --config-env`), `curl` to the API or another binary. The worker is told not to, and the token's own permissions are the real limit there. An owner's `allow` rule never takes the default publish rules away from a yolo worker (in guarded an allow for the same pattern still ends the default, as before); an `ask` rule for the pattern still replaces it. Because a yolo worker can write `config.toml`, LibraOS Core records at a yolo dispatch the sha256 of its permission settings only (`[dispatch] permission_mode`, `permission_mode_roles`, `permission_mode_repos`, `codex_network` and `[dispatch.rules]`, as decoded: a comment or any other setting changes nothing) and refuses the worker's own commit and finish if they changed while the worker ran, telling the sender once (history and a message). A change made with `libraos-core config set` or Settings by a person (recorded in the settings history, from a terminal that is no agent's or worker's, or signed in to Settings) moves the recorded digest on and refuses nothing; the same `config set` from an agent's or worker's shell does not. The refusal names what works: a person reads the change, then takes the handoff over (`libraos-core handoff claim ID --takeover`, then commits and finishes it) or cancels it (`libraos-core handoff done ID --cancel --reason ...`); the sender, or whoever took it over, is not refused for the change. An owner's own hand edit of those settings during the run refuses the worker too, since LibraOS Core cannot tell who wrote the file.

**What yolo lifts, and what it does not.** The agent CLI's own sandbox and prompts, and the `[dispatch.rules]` `block` rules (the owner's decision for #760). A Claude worker gets `--dangerously-skip-permissions`; a Codex worker gets `--sandbox danger-full-access` in place of `codex_sandbox` or a role's `sandbox`, read-only included, and no Go cache override or sandbox warnings, since there is no sandbox to work around. The publish limits and everything else LibraOS Core enforces still hold:

| Limit | In yolo |
|---|---|
| `block` rules | **Off in yolo.** A call a block rule would refuse runs, and is an audit record (`libraos-core audit list --action rule:lifted`: action `rule:lifted:TOOL`, the handoff, the worker's user, the rule, the tool of the worker, the scope that set yolo, and the sha256 of the command as `digest`, never the command). Claude: the lifted rules leave `--disallowedTools` and the worker's prompt; the rule hook stays, for the publish rules, ask rules and the audit. Codex: block rules alone no longer keep a yolo worker from starting (their prompt line goes too). A check command one would refuse runs too, recorded the same way. The publish rules are never lifted, even when an owner's own `block` names the same pattern, nor an `libraos-core run`'s no-push and commit rules |
| `ask` rules | Unchanged. Claude: the hook still refuses the call and files an approval; a person answers it, never an agent; a pattern both blocked and asked is asked. Codex: a worker under ask rules is still not started unless `codex = "advisory"` |
| Workers never push, merge or open a PR | The publish rules stay on every Claude worker; a Codex worker gets the network guard file (`.codex/rules/agentd-worker.rules`) as with `codex_network`. Under `danger-full-access` a Codex worker can delete that file, so for Codex yolo the rule is a **guardrail, not a guarantee**: Codex has no hook to refuse a call in, so what still applies is the network guard file, the check-command classifier (above) and LibraOS Core's check for the worker's own pushed commits, below |
| Budget, report deadlines, check, delivery | Unchanged |

**A yolo worker that pushed.** When a yolo worker's commit (`handoff commit`) or finish (`handoff done`, and LibraOS Core's own finish of a worker that exited holding its claim) is recorded, LibraOS Core reads every configured remote (`git ls-remote`, no prompt, a timeout) and refuses it if any remote ref points at one of the worker's commits (those on HEAD's first-parent line since the dispatch's base, so merging the updated main into the branch counts none of main's commits: LibraOS Core itself pushes a worker's branch only after done, with `libraos-core handoff pr`), naming the commit, remote and ref. The handoff stays claimed, and a person decides about the ref and the handoff (cancel it or take it over). One case is a notice, not a refusal: a commit on the remote's target branch (main, master or the default branch, or in its history) that LibraOS Core did not record as the worker's own (`handoff commit`). After `git rebase origin/main`, or a fast-forward to main followed by a commit of the worker's, main's commits are on the branch's line and on the remote's main, which looks the same as a push to main; LibraOS Core cannot tell them apart, so it records a notice in the handoff's history and the sender's Inbox (kind `permission`: "yolo worker commit X on origin main's history: check whether it was pushed") and accepts the result. A commit LibraOS Core recorded as the worker's, at a remote ref's tip or in its history (a plain commit or an amend pushed on top of it), and any worker commit on another ref, is still refused. This catches the ordinary push; it cannot see a push to a remote the worker added and removed again, a remote ref deleted after the push, a pushed commit no longer on the branch, a remote LibraOS Core cannot read at that moment, or a push to main of a commit the worker made with plain `git commit` (a notice only). It is detection after the fact, not prevention.

**What was there before the worker is not its push.** At a yolo dispatch, before the worker process starts and outside any lock, LibraOS Core reads the tips of every configured remote's refs (`git ls-remote`, the same no-prompt reads and per-remote timeout as the check) and keeps them on the worker's result row (`remote_tips`, the distinct shas per remote). The check leaves out of both of its loops any commit on the branch's line that is one of those tips or an ancestor of one, and any commit LibraOS Core recorded as another handoff's worker's (`handoff commit`, or a worker result's end commit) before this handoff's first yolo worker started, or an ancestor of it. So a worker told to go on from another pull request's branch, which fast-forwards to that branch's pushed tip and adds its own commits, finishes; a handoff dispatched before this existed is covered by the second rule when that branch was another handoff's worker's. Every real push is still refused: the worker's own new commit pushed to a new branch, a branch that was on the remote fast-forwarded to the worker's commit and pushed, or a branch force-pushed to a rewritten commit, since none of those commits is under a tip read at dispatch. Only the handoff's **first** yolo attempt's snapshot counts: a later attempt's would hold what an earlier attempt pushed, and must not excuse it. Recorded commits count only from before that start, so a worker that claims some other offered handoff and records its own commit there makes nothing someone else's. A remote that could not be read at dispatch (an error or its timeout) is left out of the snapshot, and the dispatch goes on; with no snapshot at all the check works as before. A tip not present in the worker's checkout excludes nothing. The worker does not choose the snapshot, which LibraOS Core takes and stores before the worker exists; a yolo worker that writes the ledger file itself can change any row, this one included, which is the known limit of every ledger-held guard here.

**Recorded and marked.** Each call a lifted block rule would have refused is in the audit log (above). Each yolo start is in the audit log (`libraos-core audit list --action dispatch:yolo`: the handoff, the scope the mode came from, the tool, and the host file or cgroup that showed a container, or that none was found), one that exited during the start settle too (result `error`). The worker's result row has `permission_mode` (`guarded` or `yolo`), shown in `handoff show` as `worker_permission_mode` and in each of its `results`; the task header's worker environment (the `env` of `/api/workitem` and of the Issues item) has `permission_mode`; the dispatch history line says `permission mode yolo (SCOPE)`; and the result card of `libraos-core run` says `(yolo: no sandbox or prompts of its own)` beside the worker. The dash page shows the mark once the page in libraos/cli `ui/` reads `permission_mode`.

**On a host.** LibraOS Core looks for a container on the host only: `/.dockerenv`, `/run/.containerenv`, or a container cgroup (docker, kubepods, containerd, libpod, lxc) of pid 1. No environment variable counts, so `container=1 libraos-core handoff dispatch ...` does not silence the warning. When it finds none, each yolo dispatch warns once: first in the dispatch result's `warnings`, first and whole in its history line (before the long note, which is clipped at 900 characters), as an Inbox notice (kind `permission`, in the dash and `libraos-core inbox list`) while the handoff is open, and in `libraos-core status` (`yolo_host_workers`) while the worker runs. The warning names the scope that turned yolo on (set globally, for role NAME, for repo PATH) and the command that turns it off there (`libraos-core config set dispatch.permission_mode guarded [--role NAME | --repo PATH]`). It never refuses the start. Claude Code refuses `--dangerously-skip-permissions` as root unless `IS_SANDBOX=1` (checked in 2.1.325; it finds `/.dockerenv` itself, not podman's file): LibraOS Core sets `IS_SANDBOX=1` on a yolo Claude worker only when it found a container itself, never otherwise.

| What was tested | Result |
|---|---|
| The argv for claude and codex in each mode, roles and network settings included | Tested with a fake CLI |
| the most specific scope wins (role > repository > global); a bad value, a bad role name and a role file's `permission_mode` refused | Tested |
| `--repo` through a symlink reaches a worker dispatched into a worktree of the real checkout | Tested with a fake CLI |
| A `container` variable does not count as a container; host files and cgroup do | Tested |
| The warning first and whole in history, in the Inbox and `libraos-core status`; it names the scope | Tested with a fake CLI |
| A yolo worker's commit or done refused after it pushed to the remote; an unpushed one finishes | Tested with a local bare remote |
| No yolo mode for opencode; audit row on an exit during the settle; `IS_SANDBOX=1` only with a container found | Tested |
| `config set` refused to an agent's shell, to no terminal and to the dash; a person at a terminal sets each scope | Tested |
| Audit row, result row, `handoff show` and card marks; host warning once, none in a container; the start not refused | Tested with a fake CLI |
| In yolo a block-rule call is allowed and an audit row written (rule, tool, digest, worker, scope); the lifted rule leaves Claude's flags and prompt, the hook stays; a yolo Codex worker under block rules only starts, under ask rules is refused | Tested (the hook, a fake CLI) |
| In yolo the publish rules still refuse (push, `gh pr` create and merge, `gh api` writes), an owner's own block on a publish pattern too; ask unchanged; guarded and a guarded worker after a yolo one unchanged | Tested (the hook's decision) |
| In yolo a lifted owner rule (`Bash(gh *)`, `Bash(git *)`, `Bash(*push*)`, ...) does not let a publish call through (gh api writes to merge, release, repository and ref endpoints in every spelling, `gh pr review --approve`, `gh repo delete`, `git send-pack`, push aliases, `hub push`, wrapped in `bash -c` or `env`); reads and the writes the design does not name (`gh pr edit`, `close`, `gh repo edit`) run under it, on the record; guarded refuses exactly as before | Tested (a table of commands, the hook's decision in both modes) |
| In yolo an allow rule does not drop a default publish rule, an ask still replaces it; guarded unchanged | Tested |
| A yolo worker's commit or done refused after `config.toml` changed, its sender told once; a guarded worker not | Tested with a fake CLI |
| With no owner rules, a yolo worker's publish calls (`gh pr review --approve`, `gh release create`, `gh repo delete`, `gh api -XPUT .../merge` in each spelling, `git send-pack`, `hub push`, push aliases) refused by the hook and as a check command; reads, `gh pr comment`, `close` and `gh repo edit` run; guarded unchanged | Tested (the hook's decision, the check gate) |
| A yolo worker that merges the updated origin/main into its branch finishes; one that pushed its own commit to main is refused | Tested with a local bare remote |
| A yolo worker that fast-forwards to a remote branch tip that existed at dispatch and adds unpushed commits finishes; its own commit pushed to a new branch, to a pre-existing branch fast-forwarded, or force-pushed over one is refused; a later attempt's snapshot does not excuse an earlier attempt's push; the snapshot is taken at dispatch and unchanged by later pushes; an unreadable remote does not fail the dispatch and leaves no snapshot for it; another handoff's commit recorded before the start is excused, one recorded after is not | Tested (`TestYoloSnapshot*`, a local bare remote) |
| The #760 design table, both columns, through the hook and the check gate (yolo refuses the write column, runs the read/local column; guarded gives exactly the default publish rules' result) | Tested (`TestYoloDesignTableHookAndCheck`, `TestYoloDesignTableClassifier`) |
| A heredoc body, quoted text or a commit message that mentions a publish command runs; a real command after a heredoc or in `$( )` is still classified | Tested (`TestYoloQuotedTextRuns`) |
| `sudo -u me gh release create`, `nice -n 5 gh pr merge 1`, `timeout -s KILL 10` with a push and the other valued wrapper options are refused | Tested (`TestYoloValuedWrapperOptions`) |
| A rebase onto the updated main, or a fast-forward then a commit of the worker's, is a notice (history, Inbox) and the result is accepted; a recorded worker commit on the remote's main, or a worker commit on another remote ref, is refused | Tested with a local bare remote |
| A worker, or an agent session, cannot write the owner's merge-mode record (`libraos-core config set dispatch.merge_mode` refused to a worker's shell; in yolo refused by its words, and a SQL write to `settings_history`) | Tested (`TestMergeModeRecordRefusedToWorker`) |
| An unrelated `config.toml` change, or a permission change through `config set`, refuses nothing; a hand edit of a permission setting, or `config set` from an agent's shell, refuses the worker with the takeover named; after takeover, and for the sender, the commit is recorded | Tested with a fake CLI |
| Claude honours `--disallowedTools` and a PreToolUse hook's deny under `--dangerously-skip-permissions` | Checked once with a real CLI (#760 report) |
| Codex applies the execpolicy file under `danger-full-access` | Checked once with a real CLI (#760 report); the worker can still remove the file, hence the push check |

## A Codex worker with network

LibraOS Core's default Codex sandbox has no sockets or network, so tests with listeners and `gh` fail. Two settings turn them on:

```toml
[dispatch]
codex_network = true   # every Codex worker on a workspace-write sandbox; default false
```

and `network: true` in a role, for that role's workers. Either one passes `-c sandbox_workspace_write.network_access=true` and writes the guard file below. A dispatch reads `codex_network` when it starts a worker, so a worker already running keeps what it started with.

| Worker | `codex_network = false` | `codex_network = true` |
|---|---|---|
| No role, or a role without `network` | No network | Network |
| Role with `network: true` | Network | Network |
| Role with `network: false` | No network | No network |
| Read-only sandbox, from the role or `codex_sandbox` | No network. Warned at dispatch; a role with `network: true` is refused | The same |

`network: true` is refused on a Claude worker and on a read-only sandbox, whether the role or `codex_sandbox` sets that. `codex_network` does not refuse anything: it does not apply to Claude workers, and a read-only worker starts with the usual warning that it has no network. It does not widen what a worker can write, and it does not change `[dispatch.rules]`, `codex_sandbox` or the worker's model. The worker's `gh` is then authenticated, so `[dispatch.rules]`, which Codex cannot enforce, is not what stops it. Instead, each dispatch writes `.codex/rules/agentd-worker.rules` in the worker's directory, an execpolicy file Codex loads, and adds it to the repository's `info/exclude`, anchored where it is written (`/services/api/.codex/rules/agentd-worker.rules` for a worker in `services/api` of a monorepo), so it is never committed from a subdirectory. If the file cannot be written, no worker starts.

It forbids `git push` (all of it, since a prefix cannot see the target branch), `git -C`, `git -c`, `gh api`, `gh pr merge|comment|review|create`, `gh issue comment|create`, and `gh pr|issue --repo|-R`, and `bash -c`, `bash -lc`, `sh -c`, because Codex does not look inside a shell run from its own: measured, `bash -c 'gh pr comment 1 -b x'` ran until those were added. `gh pr view`, `gh issue list`, `gh auth status`, `git fetch` and the like still run. The host-side `--check` at `handoff_done` stays the verdict.

Codex runs every command as `bash -lc "..."` and checks each plain command in it; a script it cannot split, such as one with a `VAR=value` prefix, a loop or a heredoc, is checked whole and meets the shell rules. Those rules have their own refusal text (a shell wrapper, run the command directly; `env VAR=value cmd` is a plain command), not the push text the others give.

**Go build cache.** On Unix, the workspace-write sandbox lets a worker write its own directory, `/tmp` and `$TMPDIR`, while Go's default build cache is under the user's cache directory, so `go build` and `go test` failed on a read-only cache (#441). Workspace-write Codex workers get `GOCACHE` set to `agentd-go-cache-UID` in the temporary directory, mode 0700, shared by this user's workers so it stays warm; it replaces a `GOCACHE` in LibraOS Core's own environment. Dispatch resolves temporary-directory symlinks (including macOS's `/var` and `/tmp`), checks every ancestor is owned by this user or root and cannot be replaced by another user, and checks that the cache is private and writable. Shared writable ancestors need the sticky bit, as `/tmp` normally has. Workers running as the same user can read and change one another's cache; it is not isolation between tasks or repositories. The module cache is not moved or downloaded again by this setup.

An unset `TMPDIR` uses `/tmp`. A relative, missing, unwritable or unsafe temporary directory, or an unsafe cache, leaves the inherited Go cache settings unchanged and produces a dispatch warning. There is no fallback to another temporary directory. Windows also keeps the inherited settings and warns: automatic shared-cache setup is disabled until Windows ownership and ACL checks are implemented; Unix mode bits cannot establish its privacy. Read-only workers get no override. Before this, Codex workers got their own Go checks to run only by typing `env GOCACHE=/tmp/... go test`; the check at `handoff_done` ran in LibraOS Core's MCP server, outside the sandbox, and passed either way. Other toolchains with caches outside the worker's directory (npm, cargo, pip) get nothing yet.

**Windows sandbox (#605).** On Windows, Codex needs its sandbox set up once at an interactive prompt ("Set up default sandbox", which needs Administrator, or the non-admin sandbox). Until then `codex exec` runs read-only whatever `--sandbox` asks for, and says so only in its log header (`sandbox: read-only`). Dispatch on Windows reads that header line, waiting up to 30 seconds after the worker starts. A worker whose sandbox is not the one it asked for is stopped at once, and the dispatch fails with the fix: run `codex` once in a terminal and choose a sandbox, or add `[windows] sandbox = "unelevated"` (`"elevated"` once set up as Administrator) to `CODEX_HOME/config.toml`. `libraos-core doctor`'s `codex-sandbox` check on Windows reads that config (`[windows] sandbox`, or the older `[features]` flags `experimental_windows_sandbox` and `elevated_windows_sandbox`) and fails with the same fix when nothing is set. A dispatched worker on Windows also leaves a job that ends its processes when it closes, such as an SSH session's, when that job allows it, and gets a hidden console of its own. When the job does not allow it, the dispatch result, and so `libraos-core new`, warns that the worker may stop when that session ends, whether or not the job is set to end its processes on close (the host can still end the job). A worker the watchdog starts is not affected.

| What was tested | Result |
|---|---|
| The generated file's decisions for each command above | Tested with `codex execpolicy check`, on any machine with codex |
| `codex exec` refuses a forbidden command, in a directory not marked trusted | Verified 2026-11-01 on codex-cli 0.164.0, in a repository with no remote: `gh pr merge 1`, `cd . && gh pr merge 1`, `git push origin main` and `gh issue comment 1 -b x` were rejected before running, while `gh pr view 1` ran |
| The worker cannot remove the file | Verified the same day: `rm` failed with `Read-only file system` |

Limits: this is a guardrail, not containment. `/usr/bin/gh`, `git --git-dir=x push`, `env gh ...`, a script file, another interpreter, or `curl` with the token get past it. The file stays in that checkout after the worker ends, and also applies to a person's Codex session there; remove it by hand if that gets in the way. `[dispatch.rules]` with block or ask rules still refuses every Codex worker, this one included, unless `codex = "advisory"`.

## How ask works

1. A Claude worker's call matches an ask rule. The hook refuses it and files an approval with the command text, naming the claimer as requester. It appears in Needs you, and `approval` subscribers are woken.
2. Repeating the call while it waits files nothing new. At most 5 rule approvals wait per handoff. A command over 600 characters is refused rather than filed, since the user could not read it. For tools other than Bash, the request shows the path or URL and says the rest is not shown.
3. Approve in the dash, and the same call goes through once. The next attempt is a new question, because a later `git push` pushes other commits. Reject, and the same call stays refused without asking again.

Only the dash's click releases a call. `approval answer` from a session is recorded as relayed and does not, because the worker could record it itself.

Only the hook files such an approval: `approval_request` refuses a ref starting with `rule:`, so the text the user reads is always the call the hook saw. A row whose text does not show the call releases nothing.

## Failure

The hook refuses when it cannot read the call, the handoff or the config, and its command ends in `|| exit 2`, so a missing binary or a broken `config.toml` is meant to refuse too. Refusals name the rule and tool in the handoff's history, never the command, which may hold a secret.

A Codex worker refused under `codex = "refuse"` is marked failed once, and its sender is told. Change the config and run `handoff dispatch` to start it.

## What LibraOS Core removes from a worker's environment

A worker inherits the environment of the process that starts it (`libraos-core run`, `libraos-core new`, the dash, the watchdog), less what this table names. The same goes for a check (`handoff done --run-check`, worker-finish), a repository's setup command (`[environment] setup`), the `git worktree add` that makes a worker's worktree, `libraos-core score`'s judge and the detached scorer the watchdog starts, and a job of `libraos-core worker --command` or `libraos-core cloud worker`. A bench trial's environment is built from nothing instead ([bench](bench.md)); the desktop app's names are dropped from it even when the suite names them.

| Removed | From | Why |
|---|---|---|
| `ORCA_PANE_KEY` and every name starting `ORCA_AGENT_` (the desktop app's hook variables: `ORCA_AGENT_HOOK_PORT`, `ORCA_AGENT_HOOK_TOKEN`, `ORCA_AGENT_HOOK_TRANSPORT`, `ORCA_AGENT_LAUNCH_TOKEN` and the rest) | Every worker tool, every check, setup command, the worktree's `git`, worker-finish, judges and the detached scorer, bench trials (after `pass_env` and `env`), remote and cloud jobs. A Claude worker's settings also set each of them to empty, the five named ones and any other LibraOS Core's own environment has; if the settings file cannot be written, the inline settings that keep the rule hook carry the same empty values | The desktop app exports them into every terminal it opens, and its Claude Code hooks use them to post each event to the app and, for `PermissionRequest`, to answer the prompt. Only LibraOS Core decides a worker's permissions (#748). Other `ORCA_` names are kept |
| `AGENTD_DB` when it is a PostgreSQL URL, or whenever the worker reaches the ledger another way | Workers, worker-finish | The URL holds the database's password. A worker on `libraos-core server` is given `AGENTD_LEDGER_SOCK` instead |
| `AGENTD_LEDGER_SOCK`, `AGENTD_SESSION`, `AGENTD_USER`, `AGENTD_SERVICE_JOB`, `AGENTD_WORKER_INFERRED`, `PATH` | Dispatched workers | Replaced by the worker's own values, so it never acts as the session or service that started it |
| `OPENCODE_*` | opencode workers | opencode's own settings would undo the worker's config |
| `PI_*` | Pi workers | Pi's own settings (another agent or session directory) would undo the run's; LibraOS Core sets `PI_CODING_AGENT_DIR`, `PI_OFFLINE`, `PI_SKIP_VERSION_CHECK` and `PI_TELEMETRY` for it |
| `AIDER_*` | aider workers | The same, for aider |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `CODEX_API_KEY`, `GITHUB_TOKEN`, `GH_TOKEN`, `GIT_ASKPASS`, `SSH_ASKPASS`, `GIT_CONFIG*` | Jobs of `libraos-core worker --command` and `libraos-core cloud worker` | The job gets its own model key and repository token; the node's must not leak into it |

Other credentials in the environment that starts a local worker stay (see Limits below).

### What a Claude worker's settings env carries

LibraOS Core starts a Claude worker with `claude --bg`. Its hooks then run with the environment of the Claude daemon, whichever process started that first, not the environment LibraOS Core launched `claude --bg` with (seen with Claude Code 2.1.325). The `env` of the worker's own settings (`--settings`) does reach them, so LibraOS Core puts there what a hook must see:

| Name | Value |
|---|---|
| `AGENTD_ROOT` | the dispatching root |
| `AGENTD_DB` | the dispatching root's SQLite ledger, absolute, in local mode; empty when the worker reaches the ledger another way (never a PostgreSQL URL) |
| `AGENTD_LEDGER_SOCK` | the ledger socket of the `libraos-core server` that serves the root; empty when none does |
| `AGENTD_WORKER_LEDGER` | the dispatching ledger's identity, which marks the session as a dispatched worker: a SQLite ledger's path, or on a PostgreSQL root the root's ledger socket (a settings file never holds a database URL, not even a redacted one) |
| the pre-rename names of `AGENTD_ROOT` and `AGENTD_DB` | empty |
| `AGENTD_USER` and the inferred mark | the worker's identity |
| the desktop app's hook variables | empty (the table above) |
| `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_API_KEY` | only with `[dispatch] claude_base_url` (the gateway; `claude_key_file` empties the two credentials and uses `apiKeyHelper`) |

An empty value counts as unset, to Claude Code and to LibraOS Core, so a variable of the daemon's own cannot win. If the settings file cannot be written, the inline settings that keep the rule hook carry the same env.

So the `libraos-core hook` that `libraos-core connect` put in the user's settings, which every Claude worker also runs, opens the dispatching root's ledger, not the root its binary falls back to without `AGENTD_ROOT` (#753). The same goes for an `agentd` the worker runs in a shell. That hook is the binary the user's settings name, which can be another build than the one that dispatched the worker: it opens the dispatching root's ledger with its own code. On a SQLite ledger it brings the ledger to its own schema on open, as any libraos-core command does (an older build adds nothing a newer one made and writes only what it knows); through the socket the server's build holds the ledger. Keep the hook's binary and the dispatching one the same release when they share a root.

### A hook LibraOS Core did not install

A Claude worker loads the user's own Claude Code settings, so hooks another program wrote there, such as the desktop app's 16 hooks with `PreToolUse` and `PermissionRequest` among them, run for it too. LibraOS Core does not stop them from running: Claude Code offers no way to load only some hooks of a settings file. Turning the user's settings source off would not drop LibraOS Core's own hooks, which come with `--settings` (a source Claude Code always loads), but it would drop the user's permissions and everything else in their settings, so it is not done. What keeps their answers from releasing a call LibraOS Core holds:

- **Without the app's variables, the app's hook has no server to ask.** Dropped from the worker's environment and blanked in its settings, as above.
- **LibraOS Core's PreToolUse hook denies every call a block or ask rule holds**, and every dispatched worker has that hook (the publish rules). Claude Code takes the strictest of its PreToolUse hooks' answers: one `deny` refuses the call, whatever `allow` another hook gave. A refused call never reaches the permission prompt, so no `PermissionRequest` hook is asked about it. Block rules are also passed as `--disallowedTools`, a deny rule Claude Code checks before any prompt.
- **An ask is released only by the user's click** in the dash, through LibraOS Core's hook answering `allow` once for that exact call.

Read from Claude Code 2.1.325's bundled source (the hook result handling keeps the strictest answer, deny over ask over allow) and tested with a model of it (`TestForeignAllowHookDoesNotReleaseHeldCall`: a fake hook server answering `allow` to every `PreToolUse` and `PermissionRequest`, with an ask and a block rule). **Not verified with a real worker.** Not covered: a call no LibraOS Core rule holds follows the harness's own settings, so a foreign hook may still allow it, as it may in any Claude Code session of the user; and a foreign `PreToolUse` hook that answers with an `updatedInput` may rewrite the call after LibraOS Core's hook read the original, which LibraOS Core does not see. LibraOS Core's hook gets no second look at the rewritten input, and its ask rules are not native Claude Code rules, so a call outside an ask rule could be rewritten into one without a new approval. A deny LibraOS Core already returned still stands, and Claude Code checks the rewritten input against native deny rules, so block rules (`--disallowedTools`) still apply to it. Closing this needs Claude Code to show hooks the final input, or the foreign hook's settings left out.

## Limits

This is a guardrail against mistakes, not containment. Do not rely on it alone for a worker you do not trust.

- A pattern reads the text of a call. It finds `git push` after `cd x &&`, inside `bash -c '...'`, or as `/usr/bin/git push`. It misses `git -C x push` unless you add `Bash(git * push *)`, and it misses `rm -r -f`, a script file, a quoted or escaped word, and a variable. It can also match too much: `git commit -m "before git push"` is refused.
- Triggers (`[triggers]`) and improve (`[improve]`) refuse to start a worker unless the rules stop a set of sample commands: `git push` and `gh pr merge` with several remotes, PRs and flags, `git -C . push`, `git -c a=b push`, `gh pr create` and `gh api`; improve also `libraos-core improve pr`, `--now` and `dismiss`. `Bash(git * push *)`, `Bash(gh pr merge *)`, `Bash(gh pr create *)`, `Bash(gh api *)` and `Bash(libraos-core improve *)` pass them. Passing does not prove the rules are complete: the samples are text, and a worker can still push or merge with a quoted or escaped word, a variable, a script file, or curl with a token from its environment.
- Rules are read when each call is checked. A worker that can write `config.toml` or `ledger.db` can change them, or forge the answer. `[dispatch] hide` keeps LibraOS Core's own root visible, so it does not help here.
- Credentials stay in the worker's environment, except what "What LibraOS Core removes from a worker's environment" names. See #58 for env stripping and sandboxing, which this does not replace.

## For code that starts workers on untrusted input

Call `s.Cfg.Dispatch.Rules.RequireEnforced(tool)` before offering a worker. It returns nil only for `claude` with at least one block or ask rule. It returns an error for `codex` always, including under `codex = "advisory"`.

## Merge mode: manual or auto (#776)

`[dispatch] merge_mode` says whether LibraOS Core itself publishes and merges work it has verified, into the default branch too, or leaves that to a person:

```toml
[dispatch]
merge_mode = "manual"   # the default: exactly the behaviour before this setting
# "auto": for this scope, verified work is pushed and merged without a person

[dispatch.merge_mode_roles]
shipper = "auto"        # work of role shipper, in any repository

[dispatch.merge_mode_repos]
"/home/me/src/prod" = "manual"   # work in that main checkout and its worktrees
```

A repository an owner set to `manual` stays manual whatever else is set: a merge cannot be undone, so a role's `auto` never overrides it. Otherwise the most specific scope that sets it wins: the role's, else the repository's, else the global one, else `manual`. So a global `auto` with a repository set to `manual` leaves that repository's work for a person, even for a role set to `auto`. The repository is the main checkout (a linked worktree counts as its checkout), symlinks resolved on both sides. A role name must be one a role file can have. A bad value in `config.toml` is a config error.

**Who sets it.** Only an owner at their own terminal: `libraos-core config set dispatch.merge_mode auto` (or `manual`), with `--role NAME` or `--repo DIR` for a scoped one; `""` clears a setting so the next scope out applies. It is refused to a worker, an agent session, a process one of them started, input that is no terminal (the checks `libraos-core command approve` makes) and the dash's Settings. Setting `auto` prints one warning naming its scope (set globally, for role NAME, for repo PATH) and the command that turns it off there. A global `auto` is allowed. Each set is recorded in the ledger (`libraos-core config history`), and LibraOS Core honours an `auto` only when the newest record for that setting says `auto`: one written into `config.toml` by hand or by a worker, with no such record, is read as `manual`, and `libraos-core doctor` (`merge-mode`) warns of it.

**Asked for from a chat (#866).** The user's own session (never a worker) can ask for `auto` on one repository with the MCP tool `merge_mode_request` (`repo`, `mode`). It changes nothing by itself: LibraOS Core files an owner approval with its own text, naming the repository and the command that turns it off, and only an owner's click in the dash or Telegram sets it, with the same record `libraos-core config set ... --repo DIR` writes (actor: the person who clicked, and the approval). No session can approve it, and an agent cannot file that approval itself. Rejecting it changes nothing. `mode: manual` turns the repository back to manual at once, without a click (an owner's session, on a ledger with people). Work whose honoured merge mode is `auto` is delivered even with `[delivery] enabled = false`; other work is not.

**What auto does.** It acts only on what [delivery](cli.md#incremental-delivery-and-finalization) has verified (`[delivery] enabled = true`, or work whose merge mode is `auto`): the review clean, the head merged with the default branch without a conflict, and the check passing at that merge. Where manual leaves such a head `ready` for a person, auto has LibraOS Core (never the worker) do what `libraos-core handoff pr` does, and then merge:

1. It pushes the handoff's own branch (`agentd/<id>`, never the default branch, never with force, only to an origin in `[sync] repos`) and opens a pull request that is **not a draft** (`auto_pr`), into the branch the check verified it against and no other. Only work a check passed at the merge is published: with no check run (none set and `[delivery] require_check = false`) the head is `auto_blocked`, whatever `require_check` says. Only a `done` handoff whose branch is still at the checked commit is published; a head delivered while its worker runs (`handoff report --deliver`) is verified and left `ready`, and published once the handoff is done at that commit. A change to anything that decides what CI runs or who must review (`.github/workflows/`, `.github/actions/`, `.github/rulesets/`, `CODEOWNERS`, `.github/CODEOWNERS`, `docs/CODEOWNERS`, `.github/settings.yml`) is never published or merged by auto: it is `auto_blocked` for a person. Otherwise a refusal is `auto_blocked` with why; a push or pull request that fails for a reason that may pass (the network, a timeout, GitHub's 5xx, a rate limit) is tried again, three times at once and then by the delivery queue, at most 10 attempts in all.
2. Each delivery pass reads the pull request (`gh pr view`). It waits while CI checks run, and merges through gh with `--merge --match-head-commit <checked commit>`, **never `--admin`**, once every check is green (success, neutral or skipped), GitHub's merge state is `CLEAN`, `HAS_HOOKS` or `UNSTABLE`, and no review is required or changes requested. `BLOCKED`, `BEHIND`, `UNKNOWN` and a required review are waited on, up to 6 hours, then left `auto_blocked`; requested changes are left at once. A repository with a merge queue takes the merge as a place in the queue: the row is `queued`, and `merged` only once GitHub reports the pull request merged (up to 6 hours).
3. **No CI checks at all:** when no check has reported 5 minutes after the pull request opened and the target branch (never the worker's branch) has no `.github/workflows/*.yml`, neither locally nor on origin (fetched then), LibraOS Core's own handoff check was the gate: it merges, and the task says "no CI checks configured" and names the check.
4. **CI configured that does not run:** a target branch with workflows (locally or on origin) and no GitHub Actions check reported after those 5 minutes (GitHub Actions off, billing refused; another app's status, such as a CLA bot or a deploy preview, is not its CI and does not count), a target whose workflows cannot be read (origin unreachable: counted as configured), or checks still queued or running after 6 hours, is `ci_not_run` and never merged; it says why.

It never merges on a failed check or a conflict here (those stop before anything is pushed, as in manual), red CI (`ci_failed`, naming the failing checks), a conflict GitHub reports, a pull request moved past the checked commit or closed, or a scope set back to `manual` while CI ran (left `ready`, the pull request open). Branch protection on the remote is respected, never edited or bypassed: while GitHub blocks the merge (a required review or rule) LibraOS Core waits, up to 6 hours, and a merge GitHub refuses is `auto_blocked` with GitHub's words. Each of these is left for a person as in manual, and its sender is told. Once a person has resolved it (CI run again, the review given after the wait), `libraos-core delivery retry ID` takes the open pull request up again where it stopped, with a new wait.

**Recorded.** Each automatic push and merge is an audit record (`libraos-core audit list --action delivery:auto_`: `delivery:auto_push` and `delivery:auto_merge`, with the handoff, repository, checked commit, result and `merge_mode_auto: SCOPE`; a refused merge is `refused`). The handoff's history and its sender get a line for each step naming the scope (`opened PR o/r#77 ...`, `merged PR o/r#77 into main by LibraOS Core (merge_mode auto, set globally); CI green (3 check(s))`), the pull request's linked handoffs get the merge in their history, and `handoff show`'s delivery and the task's Details panel (`delivery.auto_merge` of `/api/taskdetail`) show the newest line.

**What does not change.** Workers still never push, merge or open a pull request: the publishing rules below hold in every merge mode, and only LibraOS Core publishes, after verification. `[dispatch.rules]` `block` rules are not changed. `[delivery] merge_into` landing on an integration branch (a local merge, never pushed) works as before; auto applies to heads bound for the default branch. A project's #528 merge policy (approver counts) governs a person's merge from the dash; merge mode auto is the owner's own rule for its scope and does not wait on it, while GitHub's own required reviews still apply. A new commit after `ci_failed` needs a person (or a follow-up handoff with its own branch): LibraOS Core never force-pushes the branch it published.

| What was tested | Result |
|---|---|
| manual (unset or written out) leaves a verified head `ready`: nothing pushed, no gh call, no audit record | Tested with a local bare origin and a stub gh |
| auto: pushed and a PR (not a draft) opened only after the check passed; waits while CI runs; merged on green with `--match-head-commit`, never `--admin`; audit records and history name the scope | Tested |
| a failed check, a conflict here or on GitHub, red CI, a PR moved past the checked commit, a scope set back to manual: never merged | Tested |
| no CI checks configured: merged, "no CI checks configured"; checks configured but none ran, or never finished: not merged, says why | Tested |
| GitHub blocking or refusing the merge: waits, then left for a person; never `--admin` | Tested |
| scope order role > repository > global; a repository's manual caps a role's auto; bad values refused in config.toml | Tested |
| a branch that deletes or rewrites a workflow is never published; CI configured is read from the target branch | Tested |
| no check run: never merged; merge states other than CLEAN/HAS_HOOKS/UNSTABLE and required reviews wait, bounded; a merge queue is `queued` until merged | Tested |
| an auto with no owner's record is read as manual and doctor warns | Tested |
| a head delivered while the worker ran is merged once done at it; a passing 5xx is retried; delivery retry resumes a PR left after the wait; a PR into another base is never merged | Tested |
| `config set` refused to the dash, an agent's or worker's shell and no terminal; an owner at a terminal sets each scope; `auto` warns once naming the scope | Tested |

## Every dispatched worker: no publishing

Every dispatched worker gets these block rules on top of `[dispatch.rules]` (`workerPublishRules` in `runguard.go`): `Bash(git push *)`, `Bash(git -* push *)`, `Bash(gh pr create *)`, `Bash(gh pr merge *)`, `Bash(gh pr ready *)`, and `gh api` with `-X`, `--method`, `-f`, `-F`, `--field`, `--raw-field` or `--input` (what makes it write; a read named with `-X GET` is refused too). On a Claude worker they are flags and the hook, so the hook runs on every tool call of every Claude worker, and when LibraOS Core cannot read its config every call is refused. On a Codex worker they are a prompt rule only, and do not make a Codex dispatch refuse; an `libraos-core run` card still reports any changed remote ref. Publishing a finished worker's branch is a person's step: Open a draft PR in the dash, or `libraos-core handoff pr ID` (README, "Open a draft PR"), unless an owner set [merge mode auto](#merge-mode-manual-or-auto-776) for its scope, when LibraOS Core publishes and merges it after verification; the worker still never does. A check command that matches them is refused, as for any block rule. An `ask` or `allow` rule of yours with the very same pattern (say `ask = ["Bash(git push *)"]`) replaces that one default block.

## `libraos-core run`

A worker started by `libraos-core run` gets four block rules on top of `[dispatch.rules]`, for that worker only: `Bash(git push *)`, `Bash(git -* push *)`, `Bash(git commit *)` and `Bash(git -* commit *)`. The prompt also tells it never to push and to commit only through `handoff_commit`, whose record is what tells its commits from yours in a shared checkout. A check command that matches them is refused before the run starts.

| | Claude worker | Codex worker |
|---|---|---|
| Rules | Flags and hook, as in the table above, with the same **NOT verified** items | **Not enforced.** Prompt only: the CLI has no per-command rule. They do not make a Codex run refuse the way your own block rules do. With `[dispatch] codex_network = true` the guard file above also forbids `git push` |

No push block here is sure. A script, an npm script or a test can push on either harness, and so can the check command when it runs, since LibraOS Core runs it outside any rule. So the result card does not rely on the block: it compares each remote's refs before and after, and prints `!! PUSHED` if the branch's ref changed or any ref holds the run's commits. A push to a URL that is not a configured remote is not seen, and a remote that cannot be read is named as such.

## Claude workers through a gateway

```toml
[dispatch]
claude_base_url = "http://127.0.0.1:8080"   # default empty: Anthropic directly
```

Every dispatched Claude worker sends its model requests there. The gateway must serve `/v1/messages`. It goes in the worker's `--settings` file, because the environment of `claude --bg` does not reach the background session. If the gateway is down, the worker fails on its first request. If that settings file cannot be written, the dispatch is refused, so a worker never falls back to your own Claude login.

By default the gateway holds the backend's key and the worker gets a placeholder. A gateway that bills its callers, such as the LibraOS model API (`https://api.libraos.com`, one `lk_` key for a Token Plan), needs your key instead:

```toml
[dispatch]
claude_base_url = "https://api.libraos.com"
claude_key_file = "~/.config/agentd/libraos.key"   # the key alone, chmod 600
```

The same from the terminal, without editing the file:

```sh
libraos-core config set dispatch.claude_base_url https://api.libraos.com --key-file ~/.config/agentd/libraos.key
```

`dispatch.codex_base_url`, `dispatch.opencode_base_url` and `dispatch.pi_base_url` take the same form. The URL and the key file are written in one edit, since Codex takes neither without the other. A URL alone keeps the key file that is set, `libraos-core config set dispatch.claude_key_file FILE` replaces only the file, and `""` as the URL clears both. Only an operator at their own terminal or in their own app sets these: the command is refused to a worker's or an agent's shell and to the dash, because it decides where workers send their prompts and that key. The key is read from the file to check it and is never written to `config.toml`, its history or the output.

The settings file then sets `apiKeyHelper` to `libraos-core worker-key dispatch.claude_key_file PATH`, by LibraOS Core's absolute path. Claude Code runs it when it needs the key and sends the key only in the request's headers. `libraos-core worker-key` reads the file by the rules under Key files below and prints the key, or exits 1 with what is wrong. The key is not written to the settings file, and it is not in the environment that the worker's Bash commands get. The settings file also sets `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` to empty, because either one in the worker's environment would beat the helper and go to the gateway in place of your key. If the helper fails, Claude Code sends the gateway an empty credential, not your own Claude login (checked with Claude Code 2.1.317). The worker can still read the key file itself, since it runs as you.

On Windows, Claude Code runs `apiKeyHelper` through `cmd.exe`, even when its shell tool uses Git Bash. The helper uses the system's Windows PowerShell to pass the two paths to `libraos-core worker-key` without letting `cmd.exe` expand characters in them.

With `[dispatch] hide` set, the key file must not be under a hidden path, the root's `.secrets` or the Runtime password file, where the helper could not read it. Such a dispatch is refused, and `libraos-core doctor` fails with the fix: move the key file outside those paths. A symbolic link is followed for this check.

A key goes over plain `http` only to this machine: with a key file set, `claude_base_url` and `codex_base_url` must be `https`, or `http` to `127.0.0.0/8`, `::1` or `localhost`. A gateway that holds its own key may be anywhere.

A worker's settings file is `.state/dispatch/<handoff>-<time>.log.settings.json`, mode 0600, and holds no key. It is removed when the dispatch never started. Otherwise it stays while the session may be continued with `claude attach`, and the watchdog removes it 7 days after it was written, once the worker's result has closed. The gateway is not for dispatched workers alone: `libraos-core score`'s judge and `libraos-core bench`'s trials use it too, with the same key, so none of them needs a login of the client's own (docs/bench.md, "Through the dispatch gateway").

## Codex workers through a gateway

```toml
[dispatch]
codex_base_url = "https://api.libraos.com/v1"      # OpenAI Responses-compatible; a trailing / is dropped
codex_key_file = "~/.config/agentd/libraos.key"    # required with codex_base_url
```

Every dispatched Codex worker then runs with a provider named `agentd`, set with `-c model_provider` and `-c model_providers.agentd.*`: `wire_api = "responses"`, with the key read from `AGENTD_CODEX_API_KEY`. The worker also gets `--profile agentd`, a profile of LibraOS Core's own whose `model_provider` is `agentd`. A profile you select in Codex's config would otherwise set its own `model_provider`, and that would win over the top-level one. So a profile of yours does not apply to these workers. Without the setting, your own Codex login, provider and profile apply.

The key is never on a command line, but it is in the environment of the whole worker: the shell and sandbox wrappers around `codex exec` (`sh`, `bwrap`, `systemd-run`) and everything Codex starts inherit `AGENTD_CODEX_API_KEY`. Whether the commands Codex runs for the worker see it depends on Codex's `shell_environment_policy`. Its default leaves out names containing `KEY`, `SECRET` or `TOKEN`, which covers this one, but a policy of yours may pass it on. A program the worker starts in another way can read it too, so assume the worker's commands can.

## Key files

`claude_key_file` and `codex_key_file` take an absolute path or one starting with `~/`. A relative path is refused when `config.toml` loads. A key file must hold the key alone on one line, be a regular file that belongs to you, and be readable and writable only by you (mode 0600). It may be a symbolic link: the file it points to is what must pass. The file is opened once and checked through what was opened, so it cannot be swapped between the check and the read.

Key files are read each time a worker starts, so rotating a key needs no restart. A dispatch key file is read before the dispatch changes anything. If it cannot be used, the dispatch is refused. An offer the watchdog dispatches stays queued and starts on the first pass after the file is fixed. Its sender is told once for each new reason it is held, and the Chat card shows the current one. Give the workers a key you would let them use, since they can read it. `libraos-core doctor` names the gateway the workers use in place of a login, and fails on a key file they could not use, with the fix for what is wrong. A client that is not logged in is no failure when the other client's workers have a usable gateway.

`[gateway] key_file`, the dash Chat's key, was taken at any path, owner and mode before these rules. So that a working Chat does not stop, it still is: a `~/` is expanded, a relative path is still read from the directory the dash starts in, and a file of another user's or one others can read is still used. `libraos-core doctor` warns about each of these with the fix, and still checks that the gateway answers. Every other rule above applies to it.
