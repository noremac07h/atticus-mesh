# Study Mesh

Study Mesh and its Memory Palace, hosted on GitHub Pages. It was a claude.ai
artifact; `index.html` is that page with only small changes, and `shim.js`
provides the claude.ai runtime calls it used (`window.claude.use`: db, user,
sample, downloads, assets) on top of the private Supabase store shared with
the Habit Tracker, Cookbook and Atticus, behind the same login.

- Notes: docs `mesh/concepts|links|flags|sessions|views/<id>`
- Memory Palace: docs `palace/palaces|scenes|topics|maps|settings/<id>`
- Photos: docs `mesh/photos/<id>` (a data URL each)
- Claude (organising transcripts, quizzes, study views, scenes): requests go
  to `meshai/<id>` and Atticus answers them on the Mac with the Claude Pro
  plan. Without Atticus running, those features say so; notes still work.

Nothing in the notes is treated as an instruction.

The map is one fixed picture that zooming only magnifies: a top-down family
tree per subject, in a box per system. Every label, dot, line, corner and
title has a single size on the map and never resizes itself. Each generation's
text is a step smaller than the one above. Long labels wrap to two lines (a
bracket starts the second). Branches are packed by their outlines, and a
sub-concept with a lot under it drops its row a step lower to spread out
underneath its siblings when that makes the tree narrower. Lines run down,
across and down, like a family tree, one even grey path per concept, and
nothing (label or line) is ever drawn across another line. Every concept has
the same plain label; its subject's colour is only the small dot. A generation
too small to read shows as dots in the same places, and turns into text all at
once as you zoom in. Heading tags ("Processes", "Ulcers by etiology") keep
their place at every zoom; the concepts under them match their cousins' size.

Clicking a concept on a laptop opens its notes in the right-hand panel, frames
its branch with its sub-concepts readable, and slides the sidebar away. The
sidebar button by the title hides it any time (remembered as `mesh-side`); the
button top-left of the map brings it back. A highlighted concept in the notes opens
a second card in the lower half of the panel.

Appearance (Auto / Light / Dark) is the button by the title; the choice is
stored as `atticus-theme` in localStorage, shared with the other Atticus apps.
