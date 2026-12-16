# Claude Code helper agents

Five subagents live in `.claude/agents/`. Claude Code picks them up automatically; you can also ask for one by
name, for example "use the evidence-collector agent to screenshot this change".

| Agent | Use it when |
| --- | --- |
| `3d-technical-artist` | Changing anything in the 3D view: part models, sizes, fit, fans, radiators, airflow, lighting, or frame rate. Keeps parts true to the maker's sizes and the preview smooth on phones. |
| `evidence-collector` | After a UI or 3D change, before opening a PR. Screenshots desktop, phone and dark mode, clicks through the change, checks price labels, and lists what was not tested. |
| `code-reviewer` | Reviewing a branch or PR diff. One prioritised review covering bugs, security, 3D fit, price labels, secrets and privacy. |
| `test-automation-engineer` | Adding or fixing tests, especially 3D overlap and fit tests and compat rules. Never weakens a test to get green. |
| `reality-checker` | Last check before calling something done. Cross-checks the PR's claims against the code, test runs and screenshots. Says "ready for review" at best; merging is always the user's call. |

A typical order for a 3D change: `3d-technical-artist` makes it, `test-automation-engineer` adds a test,
`evidence-collector` screenshots it, `code-reviewer` and `reality-checker` check it before the PR goes to the user.

## Source and licence

These agents are adapted (shortened and tailored to this project) from
[msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents) at commit `dca2ec4`:

- `3d-technical-artist` from `game-development/technical-artist.md`
- `evidence-collector` from `testing/testing-evidence-collector.md`
- `reality-checker` from `testing/testing-reality-checker.md`
- `code-reviewer` from `engineering/engineering-code-reviewer.md`
- `test-automation-engineer` from `testing/testing-test-automation-engineer.md`

The original licence:

```
MIT License

Copyright (c) 2025 AgentLand Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
