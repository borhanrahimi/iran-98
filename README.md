# Shiraz 071

A small original Three.js walking demo inspired by Hafezieh. The layout is fictional. All shapes are generated in src/main.ts. No external art or API keys are needed.

## Run locally

Install Node.js 24 LTS with npm. Open the folder containing package.json in VS Code. Select Terminal > New Terminal and run these commands in order.

```sh
npm ci
npm run dev
```

Open the Local URL in the terminal on a computer with WebGL 2 enabled. Keep the terminal running. Press Ctrl+C to stop it. For later sessions just run npm run dev.

## Play

Hold W to approach the yellow marker. A and D move sideways and S steps back. Hold Shift to run. Press E near the guide to toggle Persian and English text. R resets the scene. The camera follows from a fixed angle and movement is limited to the central path.

## Your first change

Open src/main.ts and edit greeting and translation near the top. Save and return to the browser to test. Run npm run build to type-check and produce dist/.

## Suggested next milestone

Give the guide two selectable replies with distinct follow-up text. Keep voice playback and driving for later. Test leaving, returning and resetting during a conversation.
