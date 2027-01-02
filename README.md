# FoE Solver, the Chrome extension

[Русский](README.ru.md)

Shows the plan of the next harvest of your quantum settlement in Forge of Empires right over the game, and a forecast of your points at the season's end. Both are worked out by [foesolver.com](https://foesolver.com) from your own city.

- A plan step by step: what to collect, build, move and sell, with a picture of the city after each step.
- The window keeps up with you: finished steps are ticked off.
- When a construction has to finish first, the window shows until when to wait and can remind you with a notification.
- The settlement of each world has its own plan, forecast and reminder.

The extension only reads. It does nothing in the game and sends nothing to its server: every action is yours.

## Installation

You need Chrome 116 or later on a computer.

1. Install the extension [from the Chrome Web Store](https://chromewebstore.google.com/detail/foe-solver/aoohehenikhhdfhbmgmabkalpkmidpdp).
2. Click the extension's icon and choose "Agree and connect". You need a free account on foesolver.com.
3. Reload the game's page, enter the quantum settlement and press Alt+K.

### Without the store

1. From the [latest release](../../releases/latest) download `foe-solver-v….zip` and unpack it. Put the `foe-solver` folder where it will stay: Chrome runs the extension right from it.
2. Open `chrome://extensions` and turn on "Developer mode" at the top right.
3. Press "Load unpacked" and choose the `foe-solver` folder.
4. Connect it as in steps 2 and 3 above.

**Updating.** An extension installed this way does not update itself. Download the new release, replace what is in the folder, press the reload button on the extension's card in `chrome://extensions` and reload the game's page.

**Moving to the store's version.** Remove this one, install the store's and connect it. Your city and strategies are kept on the site and stay; reminders have to be set again.

## What data it needs

On the game's page the extension reads your quantum settlement and sends it to foesolver.com only. Your main city, other players, your name in the game, your password and cookies are never sent. What exactly is sent is decided in [`extension/filter.js`](extension/filter.js); in words: [foesolver.com/privacy](https://foesolver.com/privacy).

## Building from the sources

You need Node.js 22 or later on macOS or Linux, and `zip`.

```sh
npm ci
npm run build
```

The extension is then in `target/extension`.

This is all of the extension's code. The code of the site and of the plan's calculation is not published.

## Questions and bugs

Write to [Issues](../../issues) or to foesolver@gmail.com. Issues are public: do not put your login or password there.

## License

[GPL-3.0](LICENSE). You may use, change and share the code; changed versions are shared under the same license, with their sources. The license gives no rights to the name "FoE Solver" and the icon: name your version differently.

The pictures of the game (`server/web/pictures`, `extension/pictures`) belong to InnoGames GmbH and are not covered by this license.

Inside: [Fluent](https://github.com/projectfluent/fluent.js) (Apache-2.0), the fonts Golos Text and Unbounded (OFL 1.1).

FoE Solver is made by players and is not affiliated with InnoGames, the publisher of Forge of Empires.
