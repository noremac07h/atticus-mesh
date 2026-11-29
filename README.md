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

The map is a top-down family tree per subject, in a box per system. Text has
one fixed size per generation, and the trees unfold with the zoom: the levels
you can read are labels, and everything deeper shows as dots (same size, real
branch shape) so you can see where the detail is. Every subject's first level
shows once readable; deeper levels open only in the branch under the pointer
(zooming into Globulins opens Plasma, not Lymphocytes), and zooming out folds
it back. The boxes and each tree's place in them are sized for the tree fully
open, so they never move; the branch being opened holds still and only its
neighbours slide aside. Long labels
wrap to two lines; branches are packed by their outlines, and a busy one can
drop a row to spread out under its siblings. Lines are smooth curves kept
inside space the layout reserves, so they never cross another branch.

Clicking a subject's title locks onto that tree: it's framed and the other
trees fade. Zooming in until one tree fills most of the screen does the same;
zooming back out (or Esc, or Fit all) lets go. A second click on the title
opens its notes.

Clicking a concept on a laptop opens its notes in the right-hand panel, frames
its branch with its sub-concepts readable, and slides the sidebar away. The
sidebar button by the title hides it any time (remembered as `mesh-side`); the
button top-left of the map brings it back. A highlighted concept in the notes opens
a second card in the lower half of the panel.

Appearance (Auto / Light / Dark) is the button by the title; the choice is
stored as `atticus-theme` in localStorage, shared with the other Atticus apps.
