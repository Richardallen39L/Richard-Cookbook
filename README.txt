Richard Cookbook 5.0.0  (shell and UI kit)

What this is
  Recipe Book 4.0.0 with the new Office-style menu bar (File, Edit, View, Make, Tools, Settings, Help),
  a dark blue theme, a global text-size setting (default Large) and a new app identity.
  Functions are unchanged. The Cheese tab arrives in 5.2.0.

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
