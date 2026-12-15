import ExpoModulesCore
import UIKit

public class SeasonalIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SeasonalIcon")

    AsyncFunction("setIconAsync") { (requestedIconName: String?) async throws -> Bool in
      try await Self.applyIcon(requestedIconName)
    }.runOnQueue(.main)
  }

  @MainActor
  private static func applyIcon(_ requestedIconName: String?) async throws -> Bool {
    guard UIApplication.shared.supportsAlternateIcons else {
      return false
    }

    let infoDictionary = Bundle.main.infoDictionary ?? [:]
    let bundleIcons = infoDictionary["CFBundleIcons"] as? [String: Any]
    let ipadBundleIcons = infoDictionary["CFBundleIcons~ipad"] as? [String: Any]
    let iphoneAlternateIcons = bundleIcons?["CFBundleAlternateIcons"] as? [String: Any] ?? [:]
    let ipadAlternateIcons = ipadBundleIcons?["CFBundleAlternateIcons"] as? [String: Any] ?? [:]
    let alternateIcons = iphoneAlternateIcons.merging(ipadAlternateIcons) { current, _ in current }
    let targetIconName = requestedIconName.flatMap { alternateIcons[$0] == nil ? nil : $0 }

    guard UIApplication.shared.alternateIconName != targetIconName else {
      return false
    }

    return try await withCheckedThrowingContinuation { continuation in
      UIApplication.shared.setAlternateIconName(targetIconName) { error in
        if let error {
          continuation.resume(throwing: error)
        } else {
          continuation.resume(returning: true)
        }
      }
    }
  }
}
