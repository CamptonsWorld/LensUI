//! What the buttons that nearly every app has do, for an app that doesn't say so itself. By name, so
//! only names that mean the same everywhere are here.

/// The names, as `even` leaves them, and what it does.
const DOES: &[(&[&str], &str)] = &[
    (&["save"], "Keeps what you have changed."),
    (&["save as", "save a copy"], "Keeps it as a new file, with a name and a folder you choose."),
    (&["autosave"], "Keeps your changes by itself as you work."),
    (&["undo"], "Takes back the last thing you did."),
    (&["redo"], "Does again what you took back."),
    (&["cut"], "Takes away what you selected, so you can paste it somewhere else."),
    (&["copy"], "Copies what you selected, so you can paste it somewhere else."),
    (&["paste"], "Puts in what you last copied or cut."),
    (&["print"], "Puts it on paper, or in a PDF."),
    (&["find", "find on page"], "Looks for words in here."),
    (&["replace", "find and replace"], "Swaps a word for another one, once or everywhere."),
    (&["select all"], "Selects everything in here."),
    (&["share"], "Sends it to someone else, or gives you a link to it."),
    (&["export"], "Makes a copy of it in another kind of file."),
    (&["zoom in"], "Makes everything look bigger."),
    (&["zoom out"], "Makes everything look smaller."),
    (&["full screen", "fullscreen", "enter full screen"], "Fills the whole screen with it."),
    (&["settings", "preferences", "options"], "Where you change how the app works."),
    // How text looks.
    (&["bold"], "Makes the text you selected thicker."),
    (&["italic"], "Makes the text you selected lean over."),
    (&["underline"], "Puts a line under the text you selected."),
    (&["strikethrough"], "Puts a line through the text you selected."),
    (&["subscript"], "Makes the text you selected small and low, as in H2O."),
    (&["superscript"], "Makes the text you selected small and high, as in 10 squared."),
    (&["font", "font name"], "The kind of letters."),
    (&["font size"], "How large the letters are."),
    (&["font colour", "font color", "text colour", "text color"], "The colour of the letters."),
    (&["format painter"], "Copies how one piece of text looks onto another."),
    (&["bullets", "bulleted list", "bullet list"], "Starts a list with dots."),
    (&["numbering", "numbered list"], "Starts a list with numbers."),
    (&["clear all formatting", "clear formatting", "remove formatting"], "Makes the text you selected plain again."),
    (&["word wrap"], "Keeps long lines inside the window."),
    (&["wrap text"], "Shows long text in a cell on several lines."),
    // In documents.
    (&["page break"], "Starts a new page from here."),
    (&["header"], "Text at the top of every page."),
    (&["footer"], "Text at the foot of every page."),
    (&["footnote", "insert footnote"], "A note at the foot of the page."),
    (&["table of contents"], "A list of your headings and the pages they are on."),
    (&["track changes"], "Marks every change, so that someone can go through them one by one."),
    (&["text box"], "A box of text that you can put anywhere."),
    (&["margins"], "How much room there is around the text."),
    (&["orientation"], "Turns the paper upright or on its side."),
    (&["mail merge", "start mail merge"], "Makes one letter for each person on a list."),
    (&["crop"], "Cuts off the edges of a picture."),
    // In tables.
    (&["autosum", "sum"], "Adds up the numbers beside it."),
    (&["freeze panes"], "Keeps the first rows or columns in sight while you scroll."),
    (&["merge and center", "merge and centre"], "Makes one cell out of several."),
    (&["conditional formatting"], "Colours cells by what is in them."),
    (&["filter"], "Shows only what fits the choice you make."),
    (&["pivottable", "pivot table"], "Sums up a long table in a short one."),
    // In browsers.
    (&["back"], "Goes back to where you were."),
    (&["forward"], "Goes forward again, after you went back."),
    (&["refresh", "reload", "reload this page"], "Loads the page again."),
    (&["new tab"], "Opens an empty tab."),
    (&["bookmark this tab", "bookmark this page", "add this page to favourites", "add this page to favorites"], "Keeps this page, so that you find it again."),
    (&["bookmarks", "favourites", "favorites"], "The pages you kept."),
    (&["downloads"], "The files you downloaded."),
    (&["history"], "The pages you have been on."),
    (&["extensions"], "Small extras that add something to the browser."),
    (&["new incognito window", "new private window", "new inprivate window"], "Opens a window that forgets where you were once you close it."),
    (&["reader view", "reading mode", "enter immersive reader"], "Shows the words of a page without everything around them."),
    (&["read aloud"], "Reads it out to you."),
    (&["translate", "translate this page"], "Puts it in another language."),
    (&["cast"], "Shows it on a TV or another screen."),
    // In mail and chats.
    (&["send"], "Sends what you wrote. After that it is on its way."),
    (&["reply"], "Answers the person who wrote."),
    (&["reply all"], "Answers everyone who got it."),
    (&["archive"], "Puts it away without deleting it."),
    (&["snooze"], "Hides it for now, and brings it back later."),
    (&["attach", "attach file", "attach files"], "Adds a file to your message."),
    (&["emoji", "emojis", "insert emoji", "open emoji picker"], "Small pictures for your message, such as a smile."),
    (&["pin"], "Keeps it in its place at the top."),
    // Signs with no words on them.
    (&["more", "more options", "more actions", "see more", "menu", "main menu", "application menu", "open application menu", "navigation menu", "settings and more", "customize and control google chrome"], "Opens a menu with more to choose from."),
];

/// The buttons in the corner of a window.
const CAPTION: &[(&[&str], &str)] = &[
    (&["minimize", "minimise"], "Puts the window away for now. The app stays open."),
    (&["maximize", "maximise"], "Makes the window fill the screen."),
    (&["restore", "restore down"], "Makes the window smaller again."),
    (&["close"], "Closes the window."),
];

/// What a control of this name does, `even` as it is. `caption`: it is in the corner of its window.
pub(super) fn does(name: &str, caption: bool) -> Option<&'static str> {
    let find = |all: &'static [(&'static [&'static str], &'static str)]| all.iter().find(|(names, _)| names.contains(&name)).map(|(_, does)| *does);
    if caption { find(CAPTION) } else { find(DOES) }
}

#[cfg(test)]
pub(super) fn all() -> impl Iterator<Item = (&'static str, &'static str)> {
    DOES.iter().chain(CAPTION).flat_map(|(names, does)| names.iter().map(|n| (*n, *does)))
}
