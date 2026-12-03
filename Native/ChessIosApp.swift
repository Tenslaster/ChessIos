import SwiftUI
import UIKit
import WebKit

@main
struct ChessIosApp: App {
    var body: some Scene {
        WindowGroup {
            ChessWebView()
                .ignoresSafeArea()
                .preferredColorScheme(.dark)
        }
    }
}

private struct ChessWebView: UIViewRepresentable {
    @Environment(\.scenePhase) private var scenePhase
    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.userContentController.add(context.coordinator, name: "chess")

        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 16.0 / 255, green: 20.0 / 255, blue: 25.0 / 255, alpha: 1)
        view.scrollView.backgroundColor = view.backgroundColor
        view.scrollView.contentInsetAdjustmentBehavior = .never

        context.coordinator.preventDoubleTapZoom(in: view)
        context.coordinator.load(in: view)
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.setForeground(scenePhase == .active, in: view)
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "chess")
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, UIGestureRecognizerDelegate {
        func preventDoubleTapZoom(in view: WKWebView) {
            // Older iOS WebKit can still zoom on a double tap with touch-action: manipulation.
            for fingers in 1...2 {
                let doubleTap = UITapGestureRecognizer(target: nil, action: nil)
                doubleTap.numberOfTapsRequired = 2
                doubleTap.numberOfTouchesRequired = fingers
                doubleTap.allowedTouchTypes = [NSNumber(value: UITouch.TouchType.direct.rawValue)]
                doubleTap.cancelsTouchesInView = false
                doubleTap.delaysTouchesBegan = false
                doubleTap.delaysTouchesEnded = false
                doubleTap.delegate = self
                view.addGestureRecognizer(doubleTap)
            }
        }

        func gestureRecognizer(
            _ gestureRecognizer: UIGestureRecognizer,
            shouldBeRequiredToFailBy otherGestureRecognizer: UIGestureRecognizer
        ) -> Bool {
            guard let doubleTap = gestureRecognizer as? UITapGestureRecognizer,
                  let view = doubleTap.view as? WKWebView,
                  let tap = otherGestureRecognizer as? UITapGestureRecognizer,
                  let target = tap.view else { return false }
            return tap.numberOfTapsRequired == 2 &&
                tap.numberOfTouchesRequired == doubleTap.numberOfTouchesRequired &&
                target.isDescendant(of: view.scrollView)
        }

        private var foreground = true

        func setForeground(_ active: Bool, in view: WKWebView) {
            guard foreground != active else { return }
            foreground = active
            sendForeground(to: view)
        }

        private func sendForeground(to view: WKWebView) {
            let value = foreground ? "true" : "false"
            view.evaluateJavaScript("window.chessIosSetForeground?.(\(value))")
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            sendForeground(to: webView)
        }

        private let webDirectory = Bundle.main.resourceURL?.appendingPathComponent("dist", isDirectory: true)

        private func saveLocation() throws -> URL {
            let support = try FileManager.default.url(
                for: .applicationSupportDirectory,
                in: .userDomainMask,
                appropriateFor: nil,
                create: true
            )
            return support.appendingPathComponent("chessios-v1.json")
        }

        func load(in view: WKWebView) {
            guard let directory = webDirectory else { return }
            let snapshot = (try? String(contentsOf: saveLocation(), encoding: .utf8)) ?? ""
            let encoded = (try? JSONEncoder().encode(snapshot)).flatMap { String(data: $0, encoding: .utf8) } ?? "\"\""
            let scripts = view.configuration.userContentController
            scripts.removeAllUserScripts()
            scripts.addUserScript(WKUserScript(
                source: "window.chessIosInitialState = \(encoded);",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            ))
            view.loadFileURL(directory.appendingPathComponent("index.html"), allowingReadAccessTo: directory)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            load(in: webView)
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            let isAppPage = navigationAction.request.url == webDirectory?.appendingPathComponent("index.html")
            decisionHandler(isAppPage ? .allow : .cancel)
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame,
                  let request = message.body as? [String: String],
                  let text = request["text"] else { return }

            switch request["action"] {
            case "save":
                do {
                    try Data(text.utf8).write(to: saveLocation(), options: .atomic)
                } catch {
                    message.webView?.evaluateJavaScript("window.chessIosSaveFailed?.()")
                }
            case "haptic":
                let style: UIImpactFeedbackGenerator.FeedbackStyle = text == "capture" ? .medium : .soft
                UIImpactFeedbackGenerator(style: style).impactOccurred()
            case "privacy":
                if let url = URL(string: "https://github.com/Tenslaster/ChessIos/blob/main/PRIVACY.md") {
                    UIApplication.shared.open(url)
                }
            case "share":
                guard let view = message.webView, let filename = request["filename"],
                      ["ChessIos-backup.json", "ChessIos-position.fen", "ChessIos-study.pgn"].contains(filename) || filename.range(of: #"^ChessIos-\d{4}-\d{2}-\d{2}\.pgn$"#, options: .regularExpression) != nil
                else { return }
                share(text: text, filename: filename, from: view)
            default:
                break
            }
        }

        private func share(text: String, filename: String, from view: WKWebView) {
            guard var presenter = view.window?.rootViewController else { return }
            while let presented = presenter.presentedViewController { presenter = presented }

            let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
            let file = directory.appendingPathComponent(filename)
            let activity: UIActivityViewController
            do {
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                try Data(text.utf8).write(to: file, options: .atomic)
                activity = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            } catch {
                activity = UIActivityViewController(activityItems: [text], applicationActivities: nil)
            }
            activity.completionWithItemsHandler = { _, _, _, _ in
                try? FileManager.default.removeItem(at: directory)
            }
            activity.popoverPresentationController?.sourceView = view
            activity.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            presenter.present(activity, animated: true)
        }
    }
}
