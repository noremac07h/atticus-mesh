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

The map is a set of top-down family trees, one per subject, inside a box per
system. Each concept owns a strip of its parent's width and every level is drawn
smaller than the one above, so siblings sit side by side and a branch stays
under its parent. Zoomed out, deep levels are dots; zooming into a concept gives
it room and its sub-concepts' labels appear. Box titles scale with their box.
Zooming in glides the branch you're pointing at toward the middle of the screen.

Text is one fixed size per generation; a generation turns from dots to labels
all at once, when every label in it fits without overlapping. Clicking a concept
on a laptop opens its notes in the right-hand panel, frames its branch on the
map (its sub-concepts readable), and slides the sidebar away (the menu button
top-left brings it back). A highlighted concept in the notes opens a second card
in the lower half of the panel.

Appearance (Auto / Light / Dark) is the button by the title; the choice is
stored as `atticus-theme` in localStorage, shared with the other Atticus apps.
