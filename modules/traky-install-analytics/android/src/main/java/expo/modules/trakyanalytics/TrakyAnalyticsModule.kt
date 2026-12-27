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

  override fun definition() = ModuleDefinition {
    Name("TrakyInstallAnalytics")

    AsyncFunction("getPreference") {
      if (FirebaseApp.getApps(context).isEmpty()) "unavailable"
      else preferences.getString("consent", "unset") ?: "unset"
    }

    AsyncFunction("setEnabled") { enabled: Boolean ->
      check(FirebaseApp.getApps(context).isNotEmpty()) { "Analytics is unavailable" }
      val analytics = FirebaseAnalytics.getInstance(context)
      analytics.setConsent(mapOf(
        FirebaseAnalytics.ConsentType.AD_STORAGE to FirebaseAnalytics.ConsentStatus.DENIED,
        FirebaseAnalytics.ConsentType.AD_USER_DATA to FirebaseAnalytics.ConsentStatus.DENIED,
        FirebaseAnalytics.ConsentType.AD_PERSONALIZATION to FirebaseAnalytics.ConsentStatus.DENIED,
        FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE to
          if (enabled) FirebaseAnalytics.ConsentStatus.GRANTED else FirebaseAnalytics.ConsentStatus.DENIED
      ))
      analytics.setAnalyticsCollectionEnabled(enabled)
      if (!enabled) analytics.resetAnalyticsData()
      // Only Firebase's standard first-open/session metrics; never send account or viewing data.
      val preference = if (enabled) "on" else "off"
      check(preferences.edit().putString("consent", preference).commit()) { "Could not save analytics preference" }
      preference
    }
  }
}
