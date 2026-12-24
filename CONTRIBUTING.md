# Contributing

This is the live standings page for MergeFest.
Everyone taking part will check it, most of them on a phone, so keep it fast and easy to read.
It is part of MergeFest 2026 by IMG, IIT Roorkee.

## Setup

You need Node.js 22 or newer and Git.

1. Fork the repository, then clone your fork and add the original as `upstream`:

   ```sh
   git clone https://github.com/<your-username>/mergefest-leaderboard.git
   cd mergefest-leaderboard
   git remote add upstream https://github.com/IMGIITRoorkee/mergefest-leaderboard.git
   ```

2. Install and run it:

   ```sh
   npm install
   npm start
   ```

3. Open http://localhost:8080.
   If you see the leaderboard with made-up data, it works.

A few URL options help you check other states:

- `?phase=before` shows the countdown from before the sprint starts
- `?phase=over` shows the page after the sprint ends
- `?mock=empty` shows everyone registered but nobody with points yet

## Checks

Before pushing, run:

```sh
npm run format
npm run check
npm run test:e2e
```

`npm run test:e2e` opens the page in Chromium, at desktop and phone width, and checks its main states and their accessibility.
Run `npx playwright install chromium` once before the first time.

CI runs the same ones on your pull request.

## Picking an issue

Issues are labelled [`easy`](https://github.com/IMGIITRoorkee/mergefest-leaderboard/labels/easy) (1st years only, 15 points), [`medium`](https://github.com/IMGIITRoorkee/mergefest-leaderboard/labels/medium) (30) or [`hard`](https://github.com/IMGIITRoorkee/mergefest-leaderboard/labels/hard) (60).
Follow the MergeFest rules at [mergefest.channeli.in](https://mergefest.channeli.in).

Comment `/claim` on an open issue to take it.
The MergeFest bot assigns it to you, or tells you why it can't.
Wait to be assigned before you start.
If the issue asks for a proposal, post your plan as a comment first and wait for a maintainer to agree.

Branch from an up-to-date `main`.

## Pull requests

- Open it against `main`, never `production`. Maintainers move `production`, which is what the live site serves, after checking `main`.
- One issue per pull request, from a branch in your fork.
- The pull request must close that issue (`Closes #12`), and you must be assigned to it. CI fails without it.
- The title says what the pull request does, e.g. "Add a podium for the top three".
  It becomes the commit message when merged, so leave out issue numbers and prefixes like `feat:`.
- If it isn't finished yet, open it as a draft.
- Add or update tests in `test/` if you change how anything is ranked or computed.
- Add screenshots at desktop and phone width (before and after, if you changed something that was already there).
- Fill in every section of the pull request template: a **Summary** that shows the change as a diff, tree or diagram, **Evidence** as a before and after, and the **Merge Danger** (can a revert undo it, and what could break).

## Review

Every pull request needs two things before it can be merged:

- **CI passes.** The `CI passed` and `Linked issue` checks must be green.
- **A maintainer approves it.** Maintainers are listed in [`.github/CODEOWNERS`](.github/CODEOWNERS) and are asked to review automatically, along with this repo's reviewers, when you open the pull request or mark it ready.

Reviewers may ask for changes. Push new commits to the same branch instead of opening a new pull request, reply to every comment, and resolve a conversation only once you've dealt with it. A new push dismisses earlier approvals, so ask for a re-review when you're done. Maintainers squash-merge, so your pull request title becomes the commit message.

## Ground rules

### Where the data comes from

The page reads one JSON file that the MergeFest bot publishes.
Locally it reads `mock/snapshot.json` instead, which is made up.
[docs/data.md](docs/data.md) lists every field.

Treat all text from the data as untrusted: put it through `escape()` before it goes into HTML.

Work only from those fields.
Don't add other data sources, a backend, logins or trackers, and don't calculate points in the page.
If a feature needs data the bot doesn't publish, say so on the issue and a maintainer will decide.

## Reporting bugs and security issues

Open an issue using the bug report template, with what you expected, what happened, and the URL options you used.

Don't open a public issue for a security problem, such as a way to leak data or run code you shouldn't. Message a maintainer from [`.github/CODEOWNERS`](.github/CODEOWNERS) privately instead.

## AI tools

You can use AI tools, but say which ones in the pull request, and be ready to explain every line of your code.
