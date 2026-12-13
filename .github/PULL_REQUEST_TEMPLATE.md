<!-- Title: say what this PR does, e.g. "Add a podium for the top three". It becomes the commit message, so leave out issue numbers and prefixes like "feat:". -->

Closes #

## Summary

<!-- Show the change, don't only describe it. Pick the smallest view that makes it clear:
     - a diff of a file tree, call tree or component tree, with + and - lines
     - pseudocode for new logic
     - a Mermaid diagram for data flow
     Here that could be a diff of the page structure in `index.html` or of `js/data.js`.
     Then a line or two on how you did it, why this way, and anything you tried that didn't work. -->

## Evidence

<!-- Proof that it works, as a before and after. Screenshots at desktop and phone width, with a before and after if you changed existing UI. An interaction or animation: a screen recording too. -->

- **Before:**
  **After:**

Tested on:

- Browser and OS:
- Phone or phone-width emulation:
- Node version:

## Merge Danger

**Door:** <!-- "two-way" if reverting the PR undoes it cleanly. "one-way" if it's hard to undo, e.g. it changes how the live data is read, so the live page breaks until it's fixed. -->

**Blast Radius:** <!-- One or two words for what could break if this is wrong, e.g. "none", "phone layout", "live standings". -->

## Checklist

- [ ] This PR closes exactly one issue, and I'm assigned to it
- [ ] `npm run check` passes locally
- [ ] Added or updated tests if behaviour changed
- [ ] I've read [CONTRIBUTING.md](https://github.com/IMGIITRoorkee/mergefest-leaderboard/blob/main/CONTRIBUTING.md) and filled in every section above
- [ ] Checked it with `?phase=before` and `?mock=empty` too, if my change shows up there
- [ ] Checked it at phone width

## AI tools used

<!-- Which tools, and for what. "None" is fine. -->
