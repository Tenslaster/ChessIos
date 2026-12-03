# App Store preparation

Test the same source and bundle identifier that you plan to ship. GitHub Actions builds an unsigned IPA for local testing. Use a signed archive from Xcode for TestFlight and App Store Connect.

## Build and release

1. Check Apple’s [current SDK requirements](https://developer.apple.com/support/upcoming-requirements/). Run `npm ci --ignore-scripts`, `npm test`, and `npm run build` before archiving.
2. Open `ChessIos.xcodeproj`, set your Apple Developer team in Signing & Capabilities, and register the bundle ID. Select a generic iOS device and use **Product → Archive**. Use Xcode Organizer to validate and upload the signed archive.
3. Test on physical iPhone and iPad, including iPhone screen sizes, older iOS versions you support, VoiceOver, Reduce Motion, background/foreground, sharing and importing, promotion, clock timeout, puzzle progress, the Study board, and resuming an existing game.
4. Prepare accurate screenshots, a working support URL, age-rating answers, and App Review notes. The main workflow can be demonstrated entirely offline. A reviewer can choose a clock and opening under **Play**, request ideas against the AI, and review or practice their moves from **History**.
5. Enter the public [privacy policy URL](https://github.com/Tenslaster/ChessIos/blob/main/PRIVACY.md) in App Store Connect and verify the [privacy questionnaire](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/) against the exact signed build. Settings contains the bundled policy and a link to the public copy.

## Stockfish distribution

This build includes Stockfish.js under GPLv3. The exact engine source and notices are listed in [NOTICE.txt](NOTICE.txt). Before App Store distribution, get a licensing review of the intended build, including [GPLv3 source and redistribution requirements](https://www.gnu.org/licenses/gpl-3.0.en.html), Apple’s distribution terms, and any end-user license terms. GitHub Actions does not sign or submit the app.
