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

            val now = Calendar.getInstance()
            val currentHour = now.get(Calendar.HOUR_OF_DAY)
            val currentMonth = now.get(Calendar.MONTH)
            val currentDay = now.get(Calendar.DAY_OF_MONTH)
            val currentYear = now.get(Calendar.YEAR)
            val isNewYearDay = currentMonth == Calendar.JANUARY && currentDay == 1
            val isChristmasSeason = currentMonth == Calendar.DECEMBER && currentDay in 20..26
            val showNewYearOllie = practicedToday && isNewYearDay
            val showChristmasOllie = practicedToday && isChristmasSeason
            val showSkeletonOllie = !practicedToday && currentHour >= 21
            val showSadOllie = !practicedToday && currentHour in 15..20

            val views = RemoteViews(context.packageName, R.layout.widget_layout)

            // Switch background artwork:
            // - Jan 1 & practiced today: New Year Ollie
            // - Dec 20–26 & practiced today: Christmas Ollie
            // - Practiced today or before 3 PM: happy Ollie
            // - 3:00 PM to 8:59 PM (not practiced): sad Ollie
            // - 9:00 PM onward (not practiced): skeleton Ollie
            views.setImageViewResource(
                R.id.widget_bg_image,
                when {
                    showNewYearOllie -> R.drawable.widget_bg_ollie_new_year
                    showChristmasOllie -> R.drawable.widget_bg_ollie_christmas
                    showSkeletonOllie -> R.drawable.widget_bg_ollie_skeleton
                    showSadOllie -> R.drawable.widget_bg_ollie_sad
                    else -> R.drawable.widget_bg_ollie
                }
            )

            // Streak count + unit label
            views.setTextViewText(R.id.widget_streak_count, streakDays.toString())
            views.setTextViewText(
                R.id.widget_streak_unit,
                if (streakDays == 1) "day streak" else "day streak"
            )

            // Match label / sub-stat contrast to light vs dark skeleton background
            views.setTextColor(
                R.id.widget_streak_unit,
                Color.parseColor(if (showSkeletonOllie) "#CBD5E1" else "#475569")
            )
            views.setTextColor(
                R.id.widget_sub_stat,
                Color.parseColor(if (showSkeletonOllie) "#94A3B8" else "#4F6B57")
            )

            // Dynamic status badge, flame icon, count accent color, and motivational prompt
            when {
                showNewYearOllie -> {
                    views.setImageViewResource(R.id.widget_streak_icon, R.drawable.ic_streak_flame)
                    views.setTextViewText(R.id.widget_status_badge, "HAPPY NEW YEAR \uD83C\uDF89")
                    views.setInt(
                        R.id.widget_status_badge,
                        "setBackgroundResource",
                        R.drawable.widget_status_pill_new_year
                    )
                    views.setTextColor(R.id.widget_status_badge, Color.parseColor("#92400E"))
                    views.setTextColor(R.id.widget_streak_count, Color.parseColor("#1E3A5F"))

                    val newYearPrompt = when {
                        streakDays >= 30 -> "Happy New Year $currentYear \uD83C\uDF89! $streakDays days strong!"
                        dailyXp > 0 -> "Happy New Year $currentYear \uD83C\uDF89! +$dailyXp XP earned."
                        else -> "Happy New Year $currentYear \uD83C\uDF89! Great start!"
                    }
                    views.setTextViewText(R.id.widget_streak_prompt, newYearPrompt)
                    views.setTextColor(R.id.widget_streak_prompt, Color.parseColor("#1E3A5F"))
                }

                showChristmasOllie -> {
                    views.setImageViewResource(R.id.widget_streak_icon, R.drawable.ic_streak_flame)
                    views.setTextViewText(R.id.widget_status_badge, "MERRY CHRISTMAS \uD83C\uDF84")
                    views.setInt(
                        R.id.widget_status_badge,
                        "setBackgroundResource",
                        R.drawable.widget_status_pill_christmas
                    )
                    views.setTextColor(R.id.widget_status_badge, Color.parseColor("#991B1B"))
                    views.setTextColor(R.id.widget_streak_count, Color.parseColor("#DC2626"))

                    val christmasPrompt = when {
                        streakDays >= 30 -> "Merry Christmas \uD83C\uDF84! $streakDays days strong!"
                        dailyXp > 0 -> "Merry Christmas \uD83C\uDF84! +$dailyXp XP locked in."
                        else -> "Merry Christmas \uD83C\uDF84! Your flame is safe today."
                    }
                    views.setTextViewText(R.id.widget_streak_prompt, christmasPrompt)
                    views.setTextColor(R.id.widget_streak_prompt, Color.parseColor("#14532D"))
                }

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
                    views.setTextColor(
                        R.id.widget_streak_count,
                        Color.parseColor(if (showSkeletonOllie) "#FB923C" else "#D97706")
                    )

                    val comebackPrompt =
                        "Don't lose your ${streakDays}d streak! Practice now."
                    views.setTextViewText(R.id.widget_streak_prompt, comebackPrompt)
                    views.setTextColor(
                        R.id.widget_streak_prompt,
                        Color.parseColor(if (showSkeletonOllie) "#FDE68A" else "#7C2D12")
                    )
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
                    views.setTextColor(
                        R.id.widget_streak_count,
                        Color.parseColor(if (showSkeletonOllie) "#F1F5F9" else "#334155")
                    )

                    val startPrompt = if (hasSyncedStats) {
                        "Ollie misses you! Climb 1 lesson today."
                    } else {
                        "Tap to climb & light your streak!"
                    }
                    views.setTextViewText(R.id.widget_streak_prompt, startPrompt)
                    views.setTextColor(
                        R.id.widget_streak_prompt,
                        Color.parseColor(if (showSkeletonOllie) "#E2E8F0" else "#1E293B")
                    )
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
                val currentHour = now.get(Calendar.HOUR_OF_DAY)
                val next = Calendar.getInstance().apply {
                    when {
                        currentHour < 15 -> {
                            // Trigger today at 3:00 PM to swap to sad Ollie if lesson isn't done yet
                            set(Calendar.HOUR_OF_DAY, 15)
                            set(Calendar.MINUTE, 0)
                            set(Calendar.SECOND, 5)
                            set(Calendar.MILLISECOND, 0)
                        }
                        currentHour < 21 -> {
                            // Trigger today at 9:00 PM to swap to skeleton Ollie if lesson isn't done yet
                            set(Calendar.HOUR_OF_DAY, 21)
                            set(Calendar.MINUTE, 0)
                            set(Calendar.SECOND, 5)
                            set(Calendar.MILLISECOND, 0)
                        }
                        else -> {
                            // Trigger tomorrow at midnight to reset practiced-today state
                            add(Calendar.DAY_OF_YEAR, 1)
                            set(Calendar.HOUR_OF_DAY, 0)
                            set(Calendar.MINUTE, 0)
                            set(Calendar.SECOND, 5)
                            set(Calendar.MILLISECOND, 0)
                        }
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
