# ChessIos

ChessIos is an offline chess trainer for iPhone and iPad. Play Stockfish at a difficulty you choose, review what happened, and practice the positions where you made mistakes.

[Download an iOS build](https://github.com/Tenslaster/ChessIos/actions/workflows/chess-ios.yml) · [Report a bug](https://github.com/Tenslaster/ChessIos/issues/new)

## Play, review, practice

| In the app | What you can do |
| --- | --- |
| **Play** | Choose White, Black, or a random side. Set a custom AI difficulty from 400 to 3000 Elo or pick a preset. Choose an opening and play untimed, with a clock preset, or with your own minutes and increment. Set legal-move dots, hints, and untimed takebacks separately. Resume an unfinished game when you reopen the app. |
| **Game review** | See your precision percentage and which moves were strongest or cost you the most. Step through your game with the black-and-white evaluation bar, then replay your move or Stockfish’s alternative. Review automatically begins when you finish a game, and you can pause and continue it. |
| **Practice** | Retry positions from your own games, starting with the largest mistakes. Ask for a hint, try a different move, or reveal the solution. Filter by mastered or unfinished positions. Solve a position without revealing the solution to mark it mastered. |
| **History** | Reopen past games, track wins and recent precision, start a rematch, or export a game as a standard PGN file. Filter by result. |
| **Settings** | Pick a theme, coordinates, piece animation, and move haptics. Choose the coach’s hint mode and review depth. Import or export a local backup. |

Smart coaching offers a second hint when the engine finds a viable alternative. Hint choices reveal suggested moves and explain the ideas when requested. Opening practice starts from the named opening and excludes its preset moves from your precision. Timed games pause when you switch tabs or background the app. Stockfish is always your opponent. Games, review results, and practice progress are stored on your device. The app works offline without an account or a server.

### Difficulty and precision

- The AI Elo is an estimate. ChessIos uses Stockfish’s strength limit from 1320 Elo upward. Lower levels use shorter searches and choose among more moves so beginners can practice against a wider range of play.
- The precision percentage reflects how much of your estimated winning chance you kept compared with Stockfish’s top move at the same search depth. It averages your scored moves and excludes positions where you had only one legal move.
- Threefold repetition and the fifty-move rule automatically end a game in a draw.

## More ways to play and study

- **Play** has 33 starting positions including the normal start, 15 clock choices including untimed and custom, and eight quick setups. Pick a setup to load its settings, then adjust anything you want before starting. You can flip the board during a game. Use the arrows below the board or tap a move in the live move list to replay the game. The **Live** button returns to the latest position. The AI and any running clock continue while you browse.
- **Practice → Browse puzzles** has 30 original forced mates in one or two. Filter by theme, length, or solved status. Try the daily puzzle, build a streak, or choose a surprise puzzle. Every legal forcing solution is accepted.
- **Study** opens FEN positions or a single pasted PGN game. Explore moves for either side, compare up to three Stockfish lines, save named positions, and share the current FEN or variation as PGN.
- **History** can search by opening, Elo, date, or note. Filter and sort games, mark favorites, and write notes in review. Move-grade filters, autoplay, and buttons for the next or biggest mistake help you review longer games.
- **Settings** offers eight board themes, animation and autoplay speeds, move sounds, optional automatic queen promotion in AI games, adjustable highlights, and display options for the live move list and review evaluation. Backups include puzzle progress and saved Study positions.

## Install on iPhone or iPad

ChessIos requires **iOS or iPadOS 16.4 or later**.

1. Open [ChessIos IPA in GitHub Actions](https://github.com/Tenslaster/ChessIos/actions/workflows/chess-ios.yml) and select the latest successful run. Sign in to GitHub if the artifact download requires it.
2. Download **ChessIos-IPA** from the run’s artifacts and extract `ChessIos-unsigned.ipa`.
3. Sign and install the IPA with AltStore or Sideloadly. The bundle ID is `com.tenslaster.chessios`.

## Develop

Use Node.js 24. A Mac with Xcode is required for the iOS build.

```sh
git clone https://github.com/Tenslaster/ChessIos.git
cd ChessIos
npm ci --ignore-scripts
npm test
npm run build
open ChessIos.xcodeproj
```

Select the `ChessIos` scheme and an iOS simulator. For a quicker browser preview, run `npm run preview` after building and open [localhost:4173](http://localhost:4173). Browser saves are separate from iOS saves.

| Path | Contents |
| --- | --- |
| `Native/` | SwiftUI and WebKit wrapper, on-device storage, and the iOS share sheet |
| `web/` | Board, game rules and records, Stockfish integration, and practice screens |
| `test/` | Rules, scoring, and real Stockfish integration tests |
| `.github/workflows/chess-ios.yml` | GitHub Actions build for the unsigned IPA |

ChessIos uses **Stockfish.js 18** for play and analysis and **chess.js 1.4** for legal moves and notation. See [third-party notices](NOTICE.txt) for licenses and matching source.

For a future TestFlight or App Store release, see [App Store preparation](APP_STORE.md) and the [privacy policy](PRIVACY.md).
