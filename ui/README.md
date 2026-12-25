# LibraOS Engine dash

The LibraOS Engine dashboard front end: `dash.html`, one HTML document with no build step
and no dependencies. The one third-party file is the terminal widget, xterm.js 6.0.0
(MIT), vendored unmodified in `vendor/` (`xterm.js`, `xterm.css`) and served by the
binary at `/vendor/` only while `[dash] terminal` is on; its licence is in the
repository's THIRD_PARTY_NOTICES. Nothing is loaded from a CDN. The LibraOS Engine binary embeds a pinned copy of this directory
and serves it on the dash port; every number on the page comes from the binary's
`/api` routes, so the page does nothing on its own.

## Changing it

Edit `dash.html`, then run the page tests:

```sh
npm install        # jsdom only
npm test
```

Every time the page shows goes through one formatter (`region:time`: `fmtTime`, `timeEl`,
`utcTitle`): the viewer's own zone, a short zone label where a time stands alone, and the UTC
value only in the tooltip. Every day or week request carries the viewer's zone (`withTz`), and a
figure names the zone the server answered with (`answerZone`, UTC from a server that sends none).
`testdata/dash_timezone.cjs` checks this under `TZ=Asia/Shanghai` and `TZ=America/New_York`.

The product's name and the CLI program's name each come from one constant at the top of
the page script (`region:brand`: `PRODUCT`, `CLI`); every page text and shown command is built
from them, so renaming either is a one-line change. `testdata/dash_brand.cjs` checks this.

In the personal app a terminal command is not the main text (`region:cli-same`): it sits behind
a "Same in a terminal" disclosure (`cliSame`) or a copy icon whose tooltip names it (`cliCopy`,
`cliAt`). Settings > Terminal commands shows them inline again, kept per viewer in this
browser's localStorage. The same holds for onboarding, the Getting started list, the trigger
sheets, the empty task lists, the watchdog notice and `/panel`'s notes.
`testdata/dash_appcli.cjs` and `testdata/dash_appcli_places.cjs` check this.

The personal app's Settings (`region:app-settings`) shows Agents on this computer with the
server's Settings > Agents table: the same renderer (`settingsAgentsTable`) and the same reads
(`GET /api/settings`, then `?agents=1` for an owner). The app's server does not take the
connect action, so Preview there shows the two `connect` commands to run in a terminal. Settings
also has About (version, who is signed in, documentation), Sign out (`POST /api/logout`) and
feedback. Feedback is a copy of the `feedback` command with your words quoted, because the app
has no feedback route. `testdata/dash_appsettings.cjs` checks this.

Settings > Agents has Worker providers (libraos/engine#172, region:providers), an owner's: each worker tool's
binding as the server reports it (`provider_status`: endpoint, key file path, whether its key can be used, pending
requests) under three choices. Always use this provider is Bind (`provider_bind` with `tool`, `url` and
`gateway_key` or `key_file`); Ask again if the endpoint changes lists each pending request, marked Approve again
when its endpoint differs from the one bound, with Approve (`provider_approve`, sending back the request as shown:
`id`, `tool`, `url`, `shown_key_file`) and Cancel (`provider_cancel` with `id`); Revoke access is `provider_revoke`
with `tool`. Endpoints show as origins. A pasted key is read from its password field only to send it, cleared after
every try and never rendered or stored; a key typed where a key file's path belongs is cleared and never sent. The
person who filed a request is not offered Approve. Anyone else, and the shared token, sees no control and the page
sends nothing. `testdata/dash_providers.cjs` checks this.

Settings > Workers, and the personal app's Settings, have SSH environments (region:sshenvs): a person's own hosts
(`GET /api/sshenvs`), with Add and Remove through `POST /api/action`. Adding is two steps. The form sends
`ssh_env_check`; the next sheet shows the host, the key type and the whole SHA256 fingerprint from that answer, and
only Trust and add sends `ssh_env_add`, with that fingerprint and that answer's token. Both are held in memory
for that one sheet and never stored. Going back to the form, or any refused add, needs a new check. A refusal shows the
server's message; Remove (`ssh_env_remove`) asks first. Add is there while the list is read and
when it could not be. `testdata/dash_sshenvs.cjs` checks this.

A task whose worker named work it did not do (`remaining`, region:remaining: `taskRemaining`, `awDelivery`)
keeps its check result, but its delivery reads Delivery incomplete with what remains, never Delivered, in the
result strip, Details and `/panel`; a foreman item ready for merge with work remaining reads Work remaining, not
Ready to merge. In Chat, a finished worker's card adds work remaining and its Result reads Delivery incomplete with
what remains as the next step, keeps the check and never says to review and merge (`chatRemaining`, `chatResultStatus`).
`testdata/dash_appresult.cjs`, `testdata/dash_foreman_inbox.cjs` and `testdata/dash_dom.cjs` check this.

A task runner task (libraos/engine#176, region:runner: `runnerSection`), run for an application that embeds
LibraOS Engine in a folder the engine made from its input folder, has no delivery. When `GET /api/taskdetail`
sends its attempt evidence as `runner` (`attempt`, `final_state`, `code`, `network`, `inputs` and `outputs` with
`path`, `sha256` and `size`), the task's Details shows a Task runner section in place of Delivery: the final
state from a fixed set (`RUNNER_STATES`; any other reads Other, none yet reads Running), the attempt, a refusal's
code, the network (Off or the allowlist), and each input and output file with its full sha256, all as text.
When `runner` also sends `model_hosts` (libraos/engine#182: the model host or hosts the task's box could reach, the
owner's `[runner.claude]` / `[runner.codex]` `base_url` host in place of the tool's provider hosts when one is set)
and `model_endpoint` (`owner` or `provider`), the section names them as Model host(s) and Model endpoint and notes
that only the model host(s) and the network allowlist were reachable. A server that sends no `model_hosts` gets no
such row or note; an endpoint outside the two is not shown. `testdata/dash_appworkspace.cjs` checks this.

Presence (libraos/core#1567, `presenceMark`, `hostMark`) is drawn only from the fields the server
sends: `presence`, `presence_label`, `online`, `last_seen`, `last_sync`, `presence_why` on each
device, node card, `/api/team` member and `mirror_hosts` entry (`device`, `mirrored`), and
`devices_online`/`devices_total` per member. A green dot reads online, amber online · not syncing,
grey offline · last seen … or never seen; the label is always written beside the dot, which is
hidden from screen readers, and the tooltip has the device, last seen and last sync through
`fmtTime`. It sits on Team > Nodes and devices (a person's group is an expand with their mark and
how many machines are online), Team > Users, every "on NODE" (Tasks, Agents, Home's Working group,
the task's page, Overview's Running table). A server that sends no presence shows no mark, and a
node it has no presence for is named without one. `testdata/dash_presence_dots.cjs` and
`testdata/dash_presence_hosts.cjs` check this.

`npm test` runs the tests side by side, each in its own process (`DASH_UI_JOBS` at once, default up to 8). Each test also runs alone, on `dash.html` beside `testdata/`: `node testdata/dash_home.cjs`.

`testdata/` holds the tests: `dash_ui`, `dash_openpr` and `dash_chat` read the
document, `dash_dom`, `dash_voice`, `dash_changes`, `dash_checks`, `dash_terminal` and the rest run it in jsdom on desktop and phone,
light and dark. A change to the page lands in a release when LibraOS Engine moves its pin
to the new commit.

## License

Elastic License 2.0, in [LICENSE](LICENSE). You may use and change this front end
inside your own organization. You may not redistribute it, offer it to others as a
managed service, or circumvent LibraOS Core activation. The LibraOS Core binaries themselves
are licensed under the End User Agreement in the repository root.
