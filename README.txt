Richard Cookbook 5.5.0  (shell and UI kit)

What this is
  Recipe Book 4.0.0 with the new Office-style menu bar (File, Edit, View, Make, Tools, Settings, Help),
  a dark blue theme, a global text-size setting (default Large) and a new app identity.
  Functions are unchanged.
  5.5.0: Where do I look? (Library tab, or Tools > Where do I look…): type a dish, ingredient, course or theme and the AI ranks
  your books from their records: specialist/regional first, general next, encyclopaedic fallbacks last. No web search, so
  each question costs a fraction of a penny. Without a key (or offline) it falls back to a keyword match and says so.
  5.4.0: the Library tab (js/library.js): your cookbook library with cover thumbnails, search, edit, and Add books by photo
  (the AI reads each cover, you confirm each one; duplicate photos and duplicate books are rejected).
  Files are in Drive under Recipe Book Data / library (books.json, seen.json, cover-*.txt). They are not part of the normal sync.
  Settings > AI and Library holds the API key (kept on this device only) and a Test button.
  Library > Import library file brings in the file made on the laptop with rc_library_add.py --export.
  5.3.0: cheese recipes are ordinary records in the shared recipe list (so Search and backups include them); hover tips on buttons.
  5.2.0: the Cheese tab is part of the app (js/cheese.js): one Google sign-in, one Drive folder tree, one sync.
  Cheese data lives in Recipe Book Data/cheese, cheesenotes and cheesemakes (plus cheese-run.json).
  Settings > Bring in Cheese Book data copies your existing Cheese Book folder in. Nothing there is changed.
  Cheese calendar events are yellow, sausage curing events are pink.

Files
  index.html, config.js, manifest.json, sw.js, icon-*.png  - the app
  js/*.js                                                    - the code, split by area (loaded in order)

Deploying
  1. Create a new GitHub repository (for example richard-cookbook) and upload all of these files, keeping the js folder.
  2. Turn on GitHub Pages for it. The address is on your existing github.io site, which is already allowed by the Google sign-in.
  3. Open it, sign in with Google once.

Notes
  - It reads and writes the same Drive folder as Recipe Book 4.0.0 ("Recipe Book Data"). During the trial, edit in one app at a time.
  - Browser storage keys are renamed (rc...), so this app keeps its own saved copy and sign-in, separate from Recipe Book.
  - The icon is still the Recipe Book one.
