# Edit Wars

A live list of the Wikipedia articles people are fighting over right now. Every time someone reverts an edit (undoes another person's change), the page counts it. Articles with 3 or more reverts from 2 or more people in the last hour show up as edit wars.

The page works with screen readers. Results are in tables with headers, each section has a heading, and a live region announces new edit wars as they start. You can turn announcements off, or pause updates while you read.

## How it works

There is no server. Your browser connects straight to the public [Wikimedia event stream](https://stream.wikimedia.org/) and reads every edit made on every Wikimedia wiki. It keeps the ones from the Wikipedia you pick, leaves out bots and pages outside the main article space, and looks for reverts.

An edit counts as a revert when either of these is true:

- It puts the article back to the exact text it had before a recent edit. The stream gives a fingerprint (sha1 hash) of the text before and after each edit, so this check works in any language.
- Its summary starts with a common English revert phrase, such as "Undid revision", "Reverted edits by", or "rv".

On load, the page replays the last 15 minutes of edits, then keeps listening. This takes about 15 seconds and downloads about 50 MB. After that, the stream uses about 55 KB per second.

## Run it

Open `index.html` from any web server. For example:

```
python -m http.server
```

Then go to http://localhost:8000/.

## Tests

```
npm test
```
