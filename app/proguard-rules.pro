# Keep Android JavaScript bridge methods intact
-keepclassmembers class com.goojodoq.aifit.MainActivity$AndroidWatchBridge {
    @android.webkit.JavascriptInterface <methods>;
}
