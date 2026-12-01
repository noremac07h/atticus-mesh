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

The map is one big canvas you can pan and zoom freely: a box per system, and
inside it every subject's tree in its own box, packed together so there are no
big gaps. Trees are fixed pictures: every concept is laid out fully open, text
has one size per generation, and zooming or panning never makes anything
appear, disappear or move. Long labels wrap to two lines; branches are packed
by their outlines (a busy one can drop a row to spread out under its
siblings); lines are smooth curves that never cross another branch. The −
button by a concept folds its branch. Zoomed out, each subject's name and
concept count sit big and readable over its box, like place names on a map,
and fade away once you're close enough to read the tree itself.

Clicking a subject's box opens that tree on its own; clicking a concept on the
big map opens its tree with that concept's notes. "All subjects" (or Esc) goes
back to the big map where you left it. Jumping to a concept from search or a
link opens its subject's tree.

Clicking a concept on a laptop opens its notes in the right-hand panel, frames
its branch with its sub-concepts readable, and slides the sidebar away. The
sidebar button by the title hides it any time (remembered as `mesh-side`); the
button top-left of the map brings it back. A highlighted concept in the notes opens
a second card in the lower half of the panel.

Appearance (Auto / Light / Dark) is the button by the title; the choice is
stored as `atticus-theme` in localStorage, shared with the other Atticus apps.

## Organizer

`organizer.js` holds the logic that turns a transcript into changes to the
web (the prompt, reading Claude's reply, the model). The page uses it, and
Atticus runs the same file (fetched from this site) to add teach-backs
automatically: only new cards, additions, connections and gaps; mistakes it
heard become open flags; reorganising is left for you. Each automatic add is
a session you can undo. `node tests/organizer-parity.mjs` checks the
organizer against the page as it was before the move.
