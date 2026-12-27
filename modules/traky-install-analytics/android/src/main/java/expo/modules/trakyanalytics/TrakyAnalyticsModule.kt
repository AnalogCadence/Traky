package expo.modules.trakyanalytics

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.analytics.FirebaseAnalytics
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TrakyAnalyticsModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  private val preferences
    get() = context.getSharedPreferences("traky_usage_analytics", Context.MODE_PRIVATE)

  @Synchronized
  private fun applyEnabled(enabled: Boolean, reset: Boolean = false): String {
    check(FirebaseApp.getApps(context).isNotEmpty()) { "Analytics is unavailable" }
    val preference = if (enabled) "on" else "off"
    check(preferences.edit().putString("consent", preference).commit()) { "Could not save analytics preference" }
    val analytics = FirebaseAnalytics.getInstance(context)
    analytics.setConsent(mapOf(
      FirebaseAnalytics.ConsentType.AD_STORAGE to FirebaseAnalytics.ConsentStatus.DENIED,
      FirebaseAnalytics.ConsentType.AD_USER_DATA to FirebaseAnalytics.ConsentStatus.DENIED,
      FirebaseAnalytics.ConsentType.AD_PERSONALIZATION to FirebaseAnalytics.ConsentStatus.DENIED,
      FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE to
        if (enabled) FirebaseAnalytics.ConsentStatus.GRANTED else FirebaseAnalytics.ConsentStatus.DENIED
    ))
    analytics.setAnalyticsCollectionEnabled(enabled)
    if (!enabled && reset) analytics.resetAnalyticsData()
    return preference
  }

  override fun definition() = ModuleDefinition {
    Name("TrakyInstallAnalytics")

    AsyncFunction("initialize") {
      if (FirebaseApp.getApps(context).isEmpty()) "unavailable"
      // Start automatically after the app loads; never override a user's saved opt-out.
      else applyEnabled(preferences.getString("consent", "on") != "off")
    }

    AsyncFunction("setEnabled") { enabled: Boolean ->
      applyEnabled(enabled, reset = !enabled)
    }
  }
}
