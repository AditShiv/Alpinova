package com.alpinova.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class MyWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val action = intent.action
        if (
            action == ACTION_REFRESH_WIDGET ||
            action == Intent.ACTION_DATE_CHANGED ||
            action == Intent.ACTION_TIME_CHANGED ||
            action == Intent.ACTION_TIMEZONE_CHANGED ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            updateAllWidgets(context)
        }
    }

    companion object {
        private const val CAPACITOR_PREFS = "CapacitorStorage"
        private const val KEY_STREAK_DAYS = "alpinova_streak_days"
        private const val KEY_PRACTICED_TODAY = "alpinova_practiced_today"
        private const val KEY_LAST_PRACTICED_DATE = "alpinova_last_practiced_date"
        private const val KEY_STREAK_PROMPT = "alpinova_streak_prompt"
        private const val KEY_TOTAL_XP = "alpinova_total_xp"
        private const val KEY_LEVEL = "alpinova_level"
        private const val KEY_DAILY_XP = "alpinova_daily_xp"

        const val ACTION_REFRESH_WIDGET = "com.alpinova.app.ACTION_REFRESH_STREAK_WIDGET"

        @JvmStatic
        fun updateAllWidgets(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, MyWidgetProvider::class.java)
            val ids = appWidgetManager.getAppWidgetIds(componentName)
            for (appWidgetId in ids) {
                updateAppWidget(context, appWidgetManager, appWidgetId)
            }
        }

        private fun getTodayDateKey(): String {
            return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        }

        private fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val prefs = context.getSharedPreferences(CAPACITOR_PREFS, Context.MODE_PRIVATE)
            val rawStreak = prefs.getString(KEY_STREAK_DAYS, null)
            val hasSyncedStats = rawStreak != null

            val streakDays = rawStreak?.toIntOrNull()?.coerceAtLeast(0) ?: 0
            val lastPracticedDate = prefs.getString(KEY_LAST_PRACTICED_DATE, "")?.trim().orEmpty()
            val practicedFlag = prefs.getString(KEY_PRACTICED_TODAY, "false") == "true"
            val totalXp = prefs.getString(KEY_TOTAL_XP, "0")?.toIntOrNull()?.coerceAtLeast(0) ?: 0
            val level = prefs.getString(KEY_LEVEL, "1")?.toIntOrNull()?.coerceAtLeast(1) ?: 1
            val dailyXp = prefs.getString(KEY_DAILY_XP, "0")?.toIntOrNull()?.coerceAtLeast(0) ?: 0
            val savedPrompt = prefs.getString(KEY_STREAK_PROMPT, null)?.trim().orEmpty()

            val todayKey = getTodayDateKey()
            val practicedToday = if (lastPracticedDate.isNotEmpty()) {
                lastPracticedDate == todayKey
            } else {
                practicedFlag
            }

            val currentHour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
            val showSadOllie = !practicedToday && currentHour >= 15

            val views = RemoteViews(context.packageName, R.layout.widget_layout)

            // Switch background artwork: existing Ollie if practiced today or before 3 PM; sad Ollie at/after 3 PM if not practiced
            views.setImageViewResource(
                R.id.widget_bg_image,
                if (showSadOllie) R.drawable.widget_bg_ollie_sad else R.drawable.widget_bg_ollie
            )

            // Streak count + unit label
            views.setTextViewText(R.id.widget_streak_count, streakDays.toString())
            views.setTextViewText(
                R.id.widget_streak_unit,
                if (streakDays == 1) "day streak" else "day streak"
            )

            // Dynamic status badge, flame icon, count accent color, and motivational prompt
            when {
                practicedToday -> {
                    views.setImageViewResource(R.id.widget_streak_icon, R.drawable.ic_streak_flame)
                    views.setTextViewText(R.id.widget_status_badge, "PRACTICED TODAY")
                    views.setInt(
                        R.id.widget_status_badge,
                        "setBackgroundResource",
                        R.drawable.widget_status_pill_done
                    )
                    views.setTextColor(R.id.widget_status_badge, Color.parseColor("#065F46"))
                    views.setTextColor(R.id.widget_streak_count, Color.parseColor("#EA580C"))

                    val donePrompt = when {
                        savedPrompt.isNotEmpty() && lastPracticedDate == todayKey -> savedPrompt
                        streakDays >= 30 -> "Unstoppable! $streakDays days strong — you did it!"
                        dailyXp > 0 -> "You did it! +$dailyXp XP locked in today."
                        else -> "You did it! Your flame is safe today."
                    }
                    views.setTextViewText(R.id.widget_streak_prompt, donePrompt)
                    views.setTextColor(R.id.widget_streak_prompt, Color.parseColor("#14532D"))
                }

                streakDays > 0 -> {
                    views.setImageViewResource(
                        R.id.widget_streak_icon,
                        R.drawable.ic_streak_flame_pending
                    )
                    views.setTextViewText(R.id.widget_status_badge, "STREAK AT RISK")
                    views.setInt(
                        R.id.widget_status_badge,
                        "setBackgroundResource",
                        R.drawable.widget_status_pill_pending
                    )
                    views.setTextColor(R.id.widget_status_badge, Color.parseColor("#9A3412"))
                    views.setTextColor(R.id.widget_streak_count, Color.parseColor("#D97706"))

                    val comebackPrompt =
                        "Don't lose your ${streakDays}d streak! Practice now."
                    views.setTextViewText(R.id.widget_streak_prompt, comebackPrompt)
                    views.setTextColor(R.id.widget_streak_prompt, Color.parseColor("#7C2D12"))
                }

                else -> {
                    views.setImageViewResource(
                        R.id.widget_streak_icon,
                        R.drawable.ic_streak_flame_pending
                    )
                    views.setTextViewText(R.id.widget_status_badge, "START STREAK")
                    views.setInt(
                        R.id.widget_status_badge,
                        "setBackgroundResource",
                        R.drawable.widget_status_pill_neutral
                    )
                    views.setTextColor(R.id.widget_status_badge, Color.parseColor("#075985"))
                    views.setTextColor(R.id.widget_streak_count, Color.parseColor("#334155"))

                    val startPrompt = if (hasSyncedStats) {
                        "Ollie misses you! Climb 1 lesson today."
                    } else {
                        "Tap to climb & light your streak!"
                    }
                    views.setTextViewText(R.id.widget_streak_prompt, startPrompt)
                    views.setTextColor(R.id.widget_streak_prompt, Color.parseColor("#1E293B"))
                }
            }

            // Compact level / XP footer on the left column
            val formattedXp = NumberFormat.getIntegerInstance(Locale.US).format(totalXp)
            val subText = if (hasSyncedStats) {
                "Lv $level · $formattedXp XP"
            } else {
                "Alpinova · Tap to open"
            }
            views.setTextViewText(R.id.widget_sub_stat, subText)

            // Launch Alpinova when tapping anywhere on the widget
            val launchIntent =
                context.packageManager.getLaunchIntentForPackage(context.packageName)
                    ?: Intent(context, MainActivity::class.java)
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

            val pendingIntent = PendingIntent.getActivity(
                context,
                appWidgetId,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
            scheduleNextBoundaryRefresh(context)
        }

        private fun scheduleNextBoundaryRefresh(context: Context) {
            try {
                val alarmManager =
                    context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val now = Calendar.getInstance()
                val next = Calendar.getInstance().apply {
                    if (now.get(Calendar.HOUR_OF_DAY) < 15) {
                        // Trigger today at 3:00 PM to swap to sad Ollie if lesson isn't done yet
                        set(Calendar.HOUR_OF_DAY, 15)
                        set(Calendar.MINUTE, 0)
                        set(Calendar.SECOND, 5)
                        set(Calendar.MILLISECOND, 0)
                    } else {
                        // Trigger tomorrow at midnight to reset practiced-today state
                        add(Calendar.DAY_OF_YEAR, 1)
                        set(Calendar.HOUR_OF_DAY, 0)
                        set(Calendar.MINUTE, 0)
                        set(Calendar.SECOND, 5)
                        set(Calendar.MILLISECOND, 0)
                    }
                }
                val refreshIntent = Intent(context, MyWidgetProvider::class.java).apply {
                    action = ACTION_REFRESH_WIDGET
                }
                val pendingRefresh = PendingIntent.getBroadcast(
                    context,
                    9001,
                    refreshIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                alarmManager.set(AlarmManager.RTC, next.timeInMillis, pendingRefresh)
            } catch (_: Exception) {
                // Non-fatal; periodic updatePeriodMillis will still refresh the widget
            }
        }
    }
}
