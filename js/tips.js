'use strict';
/* ====================== hover tips for buttons, menu items and warnings ====================== */
(function () {
  const BY_ID = {
    'b-new': 'Create a new recipe on this tab', 'b-search': 'Search every tab and the notes', 'b-nav': 'Show or hide the recipe list', 'nav-back': 'Go back to the previous recipe', 'nav-fwd': 'Go forward again',
    'a-edit': 'Edit this recipe', 'a-dup': 'Make a copy of this recipe that you can change', 'a-fav': 'Mark or unmark this recipe as a favourite', 'a-hist': 'See earlier saved versions and bring one back',
    'a-print': 'Print this recipe', 'a-del': 'Move this recipe to the Trash (it can be brought back)', 'mk-start2': 'Start a make of this recipe: scale it, weigh each sausage and log turns',
    'mk-cancel2': 'Stop the make in progress without saving it', 'mk-past': 'Record a make you did earlier', 'sum-more': 'Show or hide the detail behind weight, salt and fat',
    'b-quit': 'Save everything and close Richard Cookbook', 'b-salt': 'Check the salt % of every recipe against its target', 'b-fat': 'See the fat % of every recipe', 'b-ranges': 'The target salt ranges for sausages',
    'b-refs': 'Your reference tables', 'b-settings': 'All settings in one place', 'mi-new': 'Create a new recipe on this tab', 'mi-search': 'Search every tab and the notes', 'mi-list': 'Show or hide the recipe list',
    'mi-back': 'Go back to the previous recipe', 'mi-fwd': 'Go forward again', 'mi-import': 'Bring recipes in from a file, a photo or pasted text', 'mi-cheese-import': 'Copy recipes, notes and makes from the old Cheese Book folder in Drive (nothing there is changed)',
    'mi-about': 'Version and where the app came from', 'cb-legacy': 'Copy your recipes, notes and makes from the old Cheese Book folder (nothing there is changed)', 'cb-si': 'Sign in to Google so your cheese recipes can load'
  };
  const BY_LV = { go: 'Start a live make now: timers, readings and alarms', live: 'Go back to the live make', plan: 'Show the plan instead of the live make', logs: 'Notes and results from earlier makes of this cheese',
    cal: 'Add the ageing dates to your Google Calendar', calrm: 'Take this make\u2019s ageing dates out of Google Calendar', rep: 'Download a printable report of this make', dat: 'Download the raw data of this make',
    del: 'Delete this saved make, its report and its calendar dates', done: 'Tick this step off and move to the next', ext: 'Give this step five more minutes', pause: 'Pause the clocks', resume: 'Carry on after a pause', undo: 'Un-tick the last step', cancel: 'Stop this make without saving it', save: 'Save this make and its notes' };
  const BY_TEXT = [
    [/^Start make now/i, 'Start a live make now: timers, readings and alarms'], [/^Edit recipe/i, 'Edit this recipe'], [/^Duplicate/i, 'Make a copy of this recipe that you can change'], [/^Delete this make/i, 'Delete this saved make, its report and its calendar dates'], [/^Print chart/i, 'Print the timeline chart'],
    [/^Print checksheet/i, 'Print a sheet to tick off while you make it'], [/^Check logs/i, 'Notes and results from earlier makes'], [/^Save$/i, 'Save your changes'], [/^Cancel$/i, 'Leave without saving'],
    [/^Done$/i, 'Tick this step off and move to the next'], [/^\+ ?Add ingredient/i, 'Add a row to the ingredient list'], [/^\+ ?Add step|^\+ ?Step below/i, 'Add a step'], [/^\+ ?Stage/i, 'Add a maturing stage'],
    [/^Details/i, 'Show or hide the detail behind weight, salt and fat'], [/^Reset$/i, 'Back to the recipe\u2019s own amounts'], [/^Use as the recipe/i, 'Make these scaled amounts the saved recipe'], [/^Past make/i, 'Record a make you did earlier'],
    [/^Start (a )?make$/i, 'Start a make of this recipe: scale it, weigh each sausage and log turns'], [/^½×/, 'Halve every amount'], [/^2×/, 'Double every amount'], [/^3×/, 'Treble every amount'], [/^Set salt to/i, 'Change the salt in this make to the target figure'], [/^Attach file/i, 'Attach the original file of this recipe so you can open it later'], [/^Favourite/i, 'Mark or unmark this recipe as a favourite'], [/^Delete tab/i, 'Remove this tab; its recipes move to the tab you choose'],
    [/^Add tab/i, 'Add a new tab'], [/^Fix all/i, 'Adjust the recipes\u2019 salt to bring them into range (you confirm first)'], [/^Fix$/i, 'Adjust this recipe\u2019s salt to bring it into range'],
    [/^Salt report/i, 'Check the salt % of every recipe against its target'], [/^Fat report/i, 'See the fat % of every recipe'], [/^Import recipes/i, 'Bring recipes in from a file, a photo or pasted text'],
    [/^Conversions/i, 'How volumes and counts turn into grams'], [/^Unrecognised ingredients/i, 'Ingredients the app has no salt or fat figures for yet'], [/^Quit/i, 'Save everything and close Richard Cookbook']
  ];
  const warnTip = el => String(el.textContent || '').replace(/\s+/g, ' ').trim();
  const MENU = { file: 'New recipe, search and quit', edit: 'Change, copy or delete the open recipe', view: 'The recipe list, back and forward, text size', make: 'Start or finish a make of the open recipe', tools: 'Import, reports and conversions', settings: 'Tabs, targets, flags and Drive', help: 'About this app' };
  function tip(el) {
    if (el.getAttribute('title')) return;
    let t = BY_ID[el.id];
    if (!t && el.classList.contains('mbtn') && el.parentElement) t = MENU[el.parentElement.dataset.menu];
    if (!t && el.dataset && el.dataset.lv) t = BY_LV[el.dataset.lv];
    if (!t) { const x = String(el.textContent || '').replace(/^[^A-Za-z+]+/, '').trim(); const m = BY_TEXT.find(p => p[0].test(x)); if (m) t = m[1]; }
    if (t) el.setAttribute('title', t);
  }
  let timer = 0;
  function pass() {
    timer = 0;
    document.querySelectorAll('button, label.btn').forEach(tip);
    document.querySelectorAll('.sigwarn').forEach(el => { const w = warnTip(el); if (w && el.title !== w) el.title = w; });
  }
  const again = () => { if (!timer) timer = setTimeout(pass, 150); };
  new MutationObserver(again).observe(document.body, { childList: true, subtree: true });
  pass();
})();
