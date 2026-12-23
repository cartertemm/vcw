# Lost the Plot

A pass-the-phone story game, based on the old paper game Exquisite Corpse. Everyone adds a sentence, but you only see the one before yours. Nobody knows the whole story until the end.

## How to play

1. Pick Clean or NSFW and tap **Start**.
2. The first person gets the start of a sentence, such as "The wedding was fine until", and finishes it. Tap **Different prompt** to get another one.
3. Tap **Done** and pass the phone. The next person taps **Ready**, reads the last sentence, and adds their own.
4. When the group wants to wrap up, tap **Next one is the ending** before you pass the phone. The next person writes the ending, or taps **Keep going** if it's too soon.
5. Read the story, have the phone read it aloud, or copy it.

There are no rounds, and you don't need to enter names or the number of players.

If the page reloads in the middle of a story, the story is still there. It's saved in your browser and never sent anywhere.

## Prompts

The prompts are in `prompts/clean.js` and `prompts/nsfw.js`. An AI wrote all of them. You won't see a prompt twice until you've gone through the whole list.

## Run it locally

You need Node.js. There's nothing to install or build.

```
npm start
```

Then open `http://localhost:8126/`.

To run the tests:

```
npm test
```
