package expo.modules.seasonalicon

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SeasonalIconModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SeasonalIcon")

    AsyncFunction("setIconAsync") { requestedIconName: String? ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("Application context is not available.")
      val packageManager = context.packageManager
      val defaultAlias = ComponentName(context, "${context.packageName}.SeasonalIconDefault")

      val requestedAlias = requestedIconName
        ?.takeIf { ICON_NAME_PATTERN.matches(it) }
        ?.let { ComponentName(context, "${context.packageName}.SeasonalIcon_$it") }
        ?.takeIf { alias ->
          try {
            packageManager.getActivityInfo(alias, PackageManager.MATCH_DISABLED_COMPONENTS)
            true
          } catch (_: PackageManager.NameNotFoundException) {
            false
          }
        }

      val targetAlias = requestedAlias ?: defaultAlias
      packageManager.getActivityInfo(targetAlias, PackageManager.MATCH_DISABLED_COMPONENTS)

      val preferences = context.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)
      val currentClassName = preferences.getString(KEY_ACTIVE_ALIAS, defaultAlias.className)
        ?: defaultAlias.className
      val currentAlias = ComponentName(context, currentClassName)
      val targetState = packageManager.getComponentEnabledSetting(targetAlias)
      if (
        currentAlias == targetAlias &&
        targetState != PackageManager.COMPONENT_ENABLED_STATE_DISABLED
      ) {
        return@AsyncFunction false
      }

      val currentAliasExists = if (currentAlias != targetAlias) {
        try {
          packageManager.getActivityInfo(currentAlias, PackageManager.MATCH_DISABLED_COMPONENTS)
          true
        } catch (_: PackageManager.NameNotFoundException) {
          false
        }
      } else {
        false
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val settings = mutableListOf(
          PackageManager.ComponentEnabledSetting(
            targetAlias,
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP,
          ),
        )
        if (currentAliasExists) {
          settings.add(
            PackageManager.ComponentEnabledSetting(
              currentAlias,
              PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
              PackageManager.DONT_KILL_APP,
            ),
          )
        }
        packageManager.setComponentEnabledSettings(settings)
      } else {
        packageManager.setComponentEnabledSetting(
          targetAlias,
          PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
          PackageManager.DONT_KILL_APP,
        )
        if (currentAliasExists) {
          packageManager.setComponentEnabledSetting(
            currentAlias,
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP,
          )
        }
      }

      preferences.edit().putString(KEY_ACTIVE_ALIAS, targetAlias.className).apply()
      true
    }
  }

  private companion object {
    const val PREFERENCES_NAME = "seasonal_app_icon"
    const val KEY_ACTIVE_ALIAS = "active_alias"
    val ICON_NAME_PATTERN = Regex("^[a-z][a-z0-9_]*$")
  }
}
