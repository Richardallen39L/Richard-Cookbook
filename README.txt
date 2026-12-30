Richard Cookbook 5.20.2  (shell and UI kit)

What this is
  Recipe Book 4.0.0 with the new Office-style menu bar (File, Edit, View, Make, Tools, Settings, Help),
  a dark blue theme, a global text-size setting (default Large) and a new app identity.
  Functions are unchanged.
  5.20.2: Dry-fermented sausages (salami, saucisson) have their own salt range, 3 to 3.6% of meat + fat including the cure, set in
  Settings > Salt & Fat. Recipes in a fermented category or with a starter culture use it automatically (no recipe is changed);
  pick another Salt rule in Edit to override. Makes of these recipes have a Fermentation log: temperature, humidity and pH,
  degree-hours above 15.6 C, and a pass only if pH 5.3 or below was recorded in time (under 665 degree-hours below 33 C).
  5.20.1: Filter drop-downs (Origin and the rest) stay scrolled where they were when you tick a box, instead of jumping to the top.
  5.20.0: Printing and Save as PDF give a clean page: the scaled recipe only, black on white, with no menus, buttons or recipe list.
  5.19.8: Print > Save as PDF: the file is named after the recipe, cheese or note (the page title now follows what is open).
  5.19.7: Search: one click opens a result (leaving the Words box no longer redraws the results under the click).
  5.19.6: Make: click "0. Mise en place" to tick every ingredient at once (unticking it asks first, then unticks them all).
  5.19.5: Make: no separate Step 0 card above the ingredients; "0. Mise en place" is the first line of the method and ticks
          itself (with the time) once every ingredient is ticked, and unticks if one is unticked.
  5.19.4: method list reads "0. Mise en place." instead of "0. Step 0: Mise en place." (display only, so every recipe is fixed).
  5.19.3: ingredient ▲ ▼ arrows: after each click the list scrolls so the moved line's arrow is back under the pointer or finger,
          so clicking the same spot 6 times moves the line 6 places (at the very top or bottom of the list it may drift a row).
          Quick repeat taps on the tablet no longer zoom.
  5.19.2: a recipe used as an ingredient can be given in g as well as batches (choose g in the unit box): the grams are divided by
          the batch weight (its ingredients in g, kg, ml, l added up), so 10 g of a 255 g Assaisonnement is 0.039 batch everywhere.
  5.19.1: floating 💾 Save at the bottom right while editing (recipes, cheese, notes) whenever the Save buttons are scrolled
          out of sight; it clicks the editor's own Save (js/floatsave.js).
  5.19.0: Library: Book with index pages (cover plus index/contents pages of one book, for private or unpublished books: you pick
          the cover, no web search if ticked, recipes and chapters read from the pages, Good for drafted from the index, page photos
          not kept); Add index pages on any book (merged, optional redraft of the note); Index card with filter and Remove index;
          the library filter searches indexes; Where do I look? matches index entries on the device and shows "In its index: ... p. N".
  5.18.0: Bulk import (js/bulk.js; Tools > Bulk import, or from the import card). Drop many files or a folder; each is read as a
          single import would be (device, plus the AI cross-check if chosen; files with several recipes split). Every recipe is
          compared with the library, the Trash and the rest of the batch (name and ingredient likeness, and the source file name):
          New / Possible duplicate / Already there / Curing agent (opened one by one) / Needs a look / Could not read. Tick and
          Import, or Open... into the usual editor and back. Readings are kept on the device (IndexedDB), so dropping the same files
          again resumes without reading or paying twice. Lines the readings disagree on are saved with the AI mark for checking.
  5.17.3: icon C (open book, gold star, red ribbon).
  5.17.2: clicking a recipe used as an ingredient opens it scaled to the batches shown, with Back to the parent; new icon.
  5.17.1: Serves box in Make this recipe (type the people, every amount scales); Use as the recipe also updates Serves
          in the Dinner party card and any "Serves N" in the notes.
  5.17.0: recipes as ingredients (js/subrec.js): in the editor, Add a recipe as an ingredient (in batches, scaling with the
  dish, or Follow servings). The recipe page links to it and shows its ingredients on ▸; salt and fat checks, the shopping
  list and the cooking plan (as its own task) include it. A recipe cannot include itself.
  5.16.0: shopping list and post-dinner review on each dinner party (js/shop.js): ingredients scaled and combined by section,
  what each is for and when to buy it, store-cupboard items to check, tick-off, print, and ✦ Where to buy the uncommon items
  (from your shops in Settings > Kitchen). After the dinner: how it went, each dish, what to change, leftovers; can update
  the recipes (a dated note, total time, servings).
  5.15.4: a recipe with unchecked AI data shows a yellow bar listing what (with Accept all) and a ✦ in the list on the left.
  5.15.3: AI fill-in failures: clickable in the end box, and listed under More > AI fill-in failed until a later run works.
  5.15.2: tidy-up: Tools has one ✦ Fill in missing AI data for all recipes (party data, Making ahead fields, origin and
  main ingredient, each ticked); the two separate tools, Bring in Cheese Book data and the old Smart import settings code
  are gone.
  5.15.1: the main-ingredient groups are editable in Settings > Organisation (add, rename, describe for the AI, delete).
  5.15.0: layout: tabs (short names) in the toolbar row beside New, and icon buttons for Search, Undo and Redo; the tabs fold
  into one drop-down when there is no room. The filter drop-downs run across the row below (the Find box only on Library,
  Parties and Notes). Category is now My groups; More has Dishes only. Origin in the editor: an alphabetical list that
  narrows as you type. A recipe's Favourite / Edit / Delete buttons stay on the right.
  5.14.0: Making ahead fields in a recipe's Dinner party data (can be stopped after, hold, finish: oven/hob/grill/combi,
  °C, minutes) replace the free planning note; the cooking plan books the oven or hob for finishing dishes made ahead.
  Tools > Dinner-party data for all recipes can add these fields to recipes that already have party data.
  5.13.0: filter bar on the recipe tabs (js/filters.js): Course, Origin, Main ingredient, Category, More, Sort drop-downs,
  chips for the filters in force, Clear filters, and All tabs. New recipe fields Origin (a country) and Main ingredient
  (one group); Tools > Fill in the filters for all recipes has the AI fill in what is missing (marked). Cheese left out.
  5.12.1: ✦ (AI) shown yellow and ★ (favourites) red everywhere on screen (js/stars.js); every AI action carries ✦.
  5.12.0: Undo and Redo buttons (js/undo.js) beside Search, also Ctrl+Z / Ctrl+Y outside text boxes: they step back and
  forward through saved changes (recipes, notes, cheese, makes, dinner parties, settings), up to 50 steps this session.
  Not the Library or Google Calendar. They wait while an editor has unsaved changes.
  5.11.1: every recipe page shows the Dinner party card, with Fill in with the AI when there is no data yet.
  5.11.0: the cooking plan (js/plan.js) on each dinner party: make-ahead lists for the days before, and a timed plan for the
  day worked backwards from the serving times, against one cook, your oven (plus the combi) and hob; stops, table setting,
  clearing down and plate warming included. Print it, or send it to the Dinner parties Google Calendar (sending again
  replaces the earlier events). Filters: Party data missing / Party data not checked.
  5.10.0: the Dinner Parties tab (js/parties.js): events with date, people, service style and courses (country, service),
  recipes scaled to the table, dishes still to find with the book to look in, AI ideas per course, wine styles and
  non-alcoholic pairings per course, guests, and checks (plating rule, oven temperatures, hob). Kept in Drive: parties/.
  5.9.0: dinner-party data on recipes (js/dinner.js): courses, serves, hands-on and total time, oven and hob use, equipment,
  how far ahead and how long it keeps, last-minute work, hot/cold, plated or platter, pots and dishes. The AI fills it in (in
  the editor, or Tools > Dinner-party data for all recipes) and marks it until you tick I have checked this. Settings > Kitchen
  holds your ovens, hob, fridge, pots and crockery. Also: Accept all AI amounts in the editor (the note records it), and the
  move arrows keep the focus so you just click again (the Up/Down bar is gone).
  5.8.2: Make this recipe can scale by any ingredient with an amount, including counted ones (4 duck legs, 6 eggs).
  5.8.1: the unit list always offers g, kg, ml, l, tsp, tbsp, cup, oz and lb, whatever is in Settings.
  5.8.0: AI fill-in (js/aifill.js). The editor shows a Gaps line (missing amounts, method, category; for cheese, step times
  and maturing stages) with an AI fill in button; after an AI import you are asked. Everything filled in is marked with a yellow
  star until you change it or click it. Filter: "AI not yet checked". Curing agents: only Cure #1, Cure #2 and saltpetre, on the
  Sausage & bacon tab, once the recipe's Cure method is set; limits Cure #1+#2 2.5 g/kg meat mixed in, 5 g/kg meat dry rub,
  15 g/kg water brine; saltpetre 0.18 g/kg (0.3 g/kg meat dry rub). Over a limit: not used, line flagged. No corn or glucose syrup.
  5.7.1: files holding several recipes: the AI lists them, you tick the ones to import, and each opens as its own draft
  ("Recipe 2 of 5"), cross-checked against its own part of the file; the Book carries over to the next. Word tables are
  read a row per line. Without the AI, a warning when a file looks like more than one recipe.
  5.7.0: AI reading with a cross-check (js/airead.js). With an API key, imports on every tab (Cheese included) are read by the
  AI (photos and scanned pages directly) and by this device; lines where the two disagree, or that only the AI found, are
  flagged with both readings. Cheese imports get the written times, temperatures, pH and maturing stages. Reading only:
  the AI copies what is written and fills nothing in. Settings > AI and Library turns it on or off for this device.
  5.6.0: Book and Page on every recipe (cheese included), picked from your Library; the recipe shows "From: title, p. 12"
  and the book's record lists its recipes. Drag and drop (or choose a file, photo or pasted text) on a new cheese and on a note:
  a cheese file becomes a draft with times, temperatures and pH picked out of the steps; a note links a copy of the file,
  and can copy its text in.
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
