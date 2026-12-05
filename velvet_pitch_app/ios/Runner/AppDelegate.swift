import Flutter
import UIKit
import UserNotifications

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private var pushChannel: FlutterMethodChannel?
  private var pendingToken: String?
  private var initialTap: [String: Any]?

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    if #available(iOS 10.0, *) {
      UNUserNotificationCenter.current().delegate = self as UNUserNotificationCenterDelegate
    }
    if let remote = launchOptions?[.remoteNotification] as? [AnyHashable: Any] {
      initialTap = AppDelegate.payload(remote)
    }
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    guard let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "VelvetPush") else { return }
    let channel = FlutterMethodChannel(name: "velvet/push", binaryMessenger: registrar.messenger())
    pushChannel = channel
    channel.setMethodCallHandler { [weak self] call, result in
      self?.handle(call, result: result)
    }
  }

  private func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    switch call.method {
    case "initialTap":
      result(initialTap)
      initialTap = nil
    case "status":
      UNUserNotificationCenter.current().getNotificationSettings { settings in
        let value: String
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: value = "authorized"
        case .denied: value = "denied"
        default: value = "notDetermined"
        }
        DispatchQueue.main.async {
          if value == "authorized" { UIApplication.shared.registerForRemoteNotifications() }
          result(value)
        }
      }
    case "request":
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { granted, _ in
        DispatchQueue.main.async {
          if granted { UIApplication.shared.registerForRemoteNotifications() }
          result(granted)
        }
      }
    case "token":
      result(pendingToken)
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  override func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
    pendingToken = hex
    pushChannel?.invokeMethod("onToken", arguments: hex)
    super.application(application, didRegisterForRemoteNotificationsWithDeviceToken: deviceToken)
  }

  override func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    pushChannel?.invokeMethod("onTap", arguments: AppDelegate.payload(response.notification.request.content.userInfo))
    super.userNotificationCenter(center, didReceive: response, withCompletionHandler: completionHandler)
  }

  override func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    var info = AppDelegate.payload(notification.request.content.userInfo)
    info["title"] = notification.request.content.title
    info["body"] = notification.request.content.body
    pushChannel?.invokeMethod("onForeground", arguments: info)
    super.userNotificationCenter(center, willPresent: notification, withCompletionHandler: completionHandler)
  }

  private static func payload(_ userInfo: [AnyHashable: Any]) -> [String: Any] {
    var out: [String: Any] = [:]
    for (k, v) in userInfo {
      guard let key = k as? String, key != "aps" else { continue }
      if let s = v as? String { out[key] = s }
    }
    return out
  }
}
