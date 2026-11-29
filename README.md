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

The map zooms like a map of nested places: each concept owns a circle and its
sub-concepts sit inside it, so zooming into a concept opens its branch up in
place (labels appear once there's room; smaller ones show as dots). Zooming in
glides the concept you're pointing at toward the middle of the screen.

Appearance (Auto / Light / Dark) is the button by the title; the choice is
stored as `atticus-theme` in localStorage, shared with the other Atticus apps.
