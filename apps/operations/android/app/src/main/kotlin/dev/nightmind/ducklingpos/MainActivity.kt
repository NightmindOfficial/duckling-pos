package dev.nightmind.ducklingpos

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import io.flutter.FlutterInjector
import android.graphics.Color
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.core.view.WindowCompat
import androidx.activity.enableEdgeToEdge
import io.flutter.embedding.android.FlutterFragment
import io.flutter.embedding.android.TransparencyMode
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.embedding.android.FlutterEngineConfigurator
import io.flutter.embedding.engine.FlutterShellArgs
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugins.GeneratedPluginRegistrant

/** Paint the native intro before creating the Flutter engine. */
class MainActivity : FragmentActivity(), FlutterEngineConfigurator {
    private var startup: StartupOverlay? = null
    private var flutter: FlutterFragment? = null
    private var channel: MethodChannel? = null
    private var receiptChannel: MethodChannel? = null
    private var attachRequested = false
    private var warming = false
    private lateinit var root: FrameLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        // Sessions, drafts and pending checkouts are restored by Dart from durable
        // storage. Recreate the host so engine restoration cannot delay the intro.
        super.onCreate(null)
        // FlutterFragment hosts must opt in explicitly (FlutterActivity does this itself).
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
        enableEdgeToEdge()
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
        root = FrameLayout(this).apply { setBackgroundColor(Color.rgb(255, 248, 233)) }
        root.addView(FrameLayout(this).apply { id = R.id.flutter_container }, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)
        startup = StartupOverlay(this, playbackReady = { warmFlutter() }, dismissed = { startup = null }).also {
            root.addView(it, FrameLayout.LayoutParams(-1, -1))
        }
    }

    private fun warmFlutter() {
        if (warming) return
        warming = true
        val loader = FlutterInjector.instance().flutterLoader()
        loader.startInitialization(applicationContext)
        loader.ensureInitializationCompleteAsync(applicationContext,
            FlutterShellArgs.fromIntent(intent).toArray(), Handler(Looper.getMainLooper())) {
            if (!isDestroyed) attachFlutter()
        }
    }

    private fun attachFlutter() {
        attachRequested = true
        if (flutter != null || supportFragmentManager.isStateSaved ||
            !lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) return
        val fragment = FlutterFragment.withNewEngine()
            .flutterShellArgs(FlutterShellArgs.fromIntent(intent))
            .transparencyMode(TransparencyMode.opaque)
            .shouldDelayFirstAndroidViewDraw(false)
            .shouldAutomaticallyHandleOnBackPressed(true)
            .build<FlutterFragment>()
        flutter = fragment
        supportFragmentManager.beginTransaction()
            .add(R.id.flutter_container, fragment, "duckling_flutter")
            .runOnCommit { if (lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) fragment.onPostResume() }
            .commit()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        GeneratedPluginRegistrant.registerWith(flutterEngine)
        channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "dev.nightmind.ducklingpos/startup").also {
            it.setMethodCallHandler { call, result ->
                if (call.method == "ready") {
                    startup?.applicationReady()
                    result.success(null)
                } else result.notImplemented()
            }
        }
        receiptChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "dev.nightmind.ducklingpos/receipt").also {
            it.setMethodCallHandler { call, result ->
                if (call.method != "open") result.notImplemented()
                else {
                    val url = call.argument<String>("url")
                    if (url == null || !ReceiptActivity.validLink(url))
                        result.error("INVALID_RECEIPT", "The receipt link is invalid.", null)
                    else {
                        startActivity(Intent(this, ReceiptActivity::class.java).putExtra("url", url))
                        result.success(null)
                    }
                }
            }
        }
    }

    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        channel?.setMethodCallHandler(null)
        channel = null
        receiptChannel?.setMethodCallHandler(null)
        receiptChannel = null
    }

    override fun onPostResume() { super.onPostResume(); flutter?.onPostResume() }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); flutter?.onNewIntent(intent) }
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        flutter?.onActivityResult(requestCode, resultCode, data)
    }
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        flutter?.onRequestPermissionsResult(requestCode, permissions, grantResults)
    }
    override fun onUserLeaveHint() { super.onUserLeaveHint(); flutter?.onUserLeaveHint() }
    override fun onTrimMemory(level: Int) { super.onTrimMemory(level); flutter?.onTrimMemory(level) }
    override fun onPause() { startup?.pause(); super.onPause() }
    override fun onResume() { super.onResume(); startup?.resume(); if (attachRequested) attachFlutter() }
    override fun onDestroy() { startup?.release(); super.onDestroy() }
}
