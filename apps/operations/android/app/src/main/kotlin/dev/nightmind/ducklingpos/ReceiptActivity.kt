package dev.nightmind.ducklingpos

import android.annotation.SuppressLint
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.fragment.app.FragmentActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowInsetsCompat

/** An order-scoped receipt; the POS staff cookie never enters this WebView. */
class ReceiptActivity : FragmentActivity() {
    private lateinit var browser: WebView
    private lateinit var origin: Uri
    private lateinit var root: FrameLayout
    private var pageLoaded = false
    private var printOpen = false
    private var errorView: View? = null

    companion object {
        fun validLink(value: String): Boolean = try {
            val uri = Uri.parse(value)
            val development = BuildConfig.DEBUG && uri.scheme == "http" &&
                uri.host in setOf("localhost", "127.0.0.1", "10.0.2.2", "::1")
            (uri.scheme == "https" || development) && !uri.host.isNullOrEmpty() &&
                uri.userInfo == null && uri.path == "/receipt" && !uri.fragment.isNullOrEmpty()
        } catch (_: Exception) { false }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val address = intent.getStringExtra("url")
        if (address == null || !validLink(address)) { finish(); return }
        origin = Uri.parse(address)
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
        enableEdgeToEdge()
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
        root = FrameLayout(this).apply { setBackgroundColor(Color.rgb(250, 248, 242)) }
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(root)
        browser = WebView(this).apply {
            setBackgroundColor(Color.rgb(250, 248, 242))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            addJavascriptInterface(ReceiptActions(), "DucklingReceipt")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val uri = request.url
                    return uri.scheme != origin.scheme || uri.host != origin.host ||
                        uri.port != origin.port || uri.path != "/receipt"
                }
                override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                    pageLoaded = false
                }
                override fun onPageFinished(view: WebView, url: String) { pageLoaded = errorView == null }
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (request.isForMainFrame) showError()
                }
                override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                    if (request.isForMainFrame && response.statusCode >= 400) showError()
                }
            }
        }
        root.addView(browser, FrameLayout.LayoutParams(-1, -1))
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { finish() }
        })
        browser.loadUrl(origin.buildUpon().appendQueryParameter("native", "1").build().toString())
    }

    private inner class ReceiptActions {
        @JavascriptInterface fun closeReceipt() { runOnUiThread { finish() } }
        @JavascriptInterface fun printReceipt() { runOnUiThread { printDocument() } }
    }

    private fun printDocument() {
        if (!pageLoaded || printOpen || isFinishing) return
        printOpen = true
        // Wait for React's latest order/status changes to reach the compositor.
        browser.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
            override fun onComplete(requestId: Long) {
                if (isFinishing || isDestroyed) return
                try {
                    val manager = getSystemService(PRINT_SERVICE) as PrintManager
                    manager.print("Duckling receipt", browser.createPrintDocumentAdapter("Receipt"), PrintAttributes.Builder().build())
                } catch (_: Exception) {
                    val de = resources.configuration.locales[0].language == "de"
                    android.widget.Toast.makeText(this@ReceiptActivity,
                        if (de) "Drucken ist gerade nicht möglich. Bitte versuche es erneut." else "Printing is unavailable. Please try again.",
                        android.widget.Toast.LENGTH_LONG).show()
                } finally { printOpen = false }
            }
        })
    }

    private fun showError() {
        pageLoaded = false
        if (errorView != null) return
        val de = resources.configuration.locales[0].language == "de"
        errorView = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = android.view.Gravity.CENTER
            setPadding(32, 32, 32, 32)
            setBackgroundColor(Color.rgb(250, 248, 242))
            addView(TextView(context).apply {
                text = if (de) "Der Bon konnte nicht geladen werden. Prüfe die Verbindung und versuche es erneut." else "The receipt could not be loaded. Check your connection and try again."
                textSize = 18f
            })
            addView(Button(context).apply {
                text = if (de) "Erneut versuchen" else "Try again"
                setOnClickListener { root.removeView(errorView); errorView = null; browser.reload() }
            })
            addView(Button(context).apply {
                text = if (de) "Zurück zum POS" else "Back to POS"
                setOnClickListener { finish() }
            })
        }
        root.addView(errorView, FrameLayout.LayoutParams(-1, -1))
    }

    override fun onDestroy() {
        if (::browser.isInitialized) {
            browser.removeJavascriptInterface("DucklingReceipt")
            browser.stopLoading()
            root.removeView(browser)
            browser.destroy()
        }
        super.onDestroy()
    }
}
