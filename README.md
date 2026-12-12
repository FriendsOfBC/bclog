# BC Activity Logger

Run `npm run build` and install `out/bclog.user.js` in a userscript manager. In a room, use the 🪵 button in the bottom-left corner to open the log. Expand an entry to see the before and after item data.

To publish the userscript, set the repository's Pages source to **GitHub Actions** and manually run the **Deploy userscript to GitHub Pages** workflow. The script will be available as `bclog.user.js` under the deployed Pages URL.

The log covers item and clothing changes received or sent by this client while it is in the room, including changes to item properties. It cannot show changes that happened before joining or updates the client did not receive. Entries are kept in memory and cleared when leaving or joining a room; they do not persist across reloads.
