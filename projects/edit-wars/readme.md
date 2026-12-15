# Edit Wars

Wikipedia articles where people keep undoing each other's edits, live. An edit war is 3 or more reverts on one article in the last hour, by at least 2 people.

Works with screen readers. New edit wars get announced as they start. You can turn that off, or pause the tables while you read.

## How it works

No server. The browser reads Wikipedia's [public edit feed](https://stream.wikimedia.org/) directly, keeps edits from the Wikipedia you pick, and skips bots and non-article pages.

An edit is a revert if:

- It puts the article back to the exact text it had before an earlier edit. The feed includes a hash of the text before and after every edit, so this works in any language.
- Or its summary starts with "Undid revision", "Reverted edits by", "rv", or similar.

The first load grabs the last 15 minutes of edits. That takes about 15 seconds and 50 MB. After that it uses about 55 KB a second.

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
