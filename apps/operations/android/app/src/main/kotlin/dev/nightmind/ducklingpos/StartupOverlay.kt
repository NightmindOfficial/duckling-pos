package dev.nightmind.ducklingpos

import android.app.Activity
import android.graphics.*
import android.media.MediaPlayer
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.*
import android.view.animation.OvershootInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import kotlin.math.min

/** Playback is independent of Flutter; the loading loop never delays a ready app. */
class StartupOverlay(
    activity: Activity,
    private val playbackReady: () -> Unit,
    private val dismissed: () -> Unit
) : FrameLayout(activity), TextureView.SurfaceTextureListener {
    private val video = TextureView(activity).apply { isOpaque = false }
    private val cover = ImageView(activity)
    private val wordmark = ImageView(activity)
    private val reduced = Settings.Global.getFloat(activity.contentResolver,
        Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    private val started = SystemClock.elapsedRealtime()
    private var surface: Surface? = null
    private var player: MediaPlayer? = null
    private var resource = R.raw.duckling_intro
    private var prepared = false
    private var introDone = reduced
    private var ready = false
    private var closing = false
    private var released = false
    private var active = true
    private var textStarted = false
    private var position = 0
    private var applicationStarted = false

    init {
        setBackgroundColor(Color.rgb(255, 248, 233))
        isClickable = true
        val metrics = resources.displayMetrics
        val size = (min(240f, min(metrics.widthPixels / metrics.density * .65f,
            metrics.heightPixels / metrics.density * .55f)) * metrics.density).toInt()
        val column = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
        }
        val artwork = EdgeFadeFrame(activity)
        video.surfaceTextureListener = this
        artwork.addView(video, LayoutParams(-1, -1))
        if (reduced) cover.setImageResource(R.drawable.duckling_mark)
        cover.setBackgroundColor(Color.rgb(255, 248, 233))
        cover.scaleType = ImageView.ScaleType.FIT_CENTER
        cover.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        artwork.addView(cover, LayoutParams(-1, -1))
        column.addView(artwork, LinearLayout.LayoutParams(size, size))
        val markWidth = min(320f * metrics.density, metrics.widthPixels * .82f).toInt()
        wordmark.apply {
            setImageResource(R.drawable.duckling_wordmark)
            contentDescription = "Duckling POS"
            scaleType = ImageView.ScaleType.FIT_CENTER
            alpha = if (reduced) 1f else 0f
            scaleX = if (reduced) 1f else .88f
            scaleY = scaleX
            rotation = if (reduced) 0f else -2f
            translationY = if (reduced) 0f else 16f * metrics.density
        }
        column.addView(wordmark, LinearLayout.LayoutParams(markWidth, (markWidth * 99.35f / 621f).toInt()).apply {
            topMargin = (16 * metrics.density).toInt()
        })
        addView(column, LayoutParams(-2, -2, Gravity.CENTER))
        if (reduced) {
            video.visibility = View.GONE
            post { prepareApplication() }
        }
    }

    private fun timing(event: String) {
        if (BuildConfig.DEBUG) Log.d("DucklingStartup", "$event ${SystemClock.elapsedRealtime() - started}ms")
    }

    private fun play() {
        if (released || surface == null) return
        player?.release()
        prepared = false
        val current = MediaPlayer()
        player = current
        try {
            current.setSurface(surface)
            current.setVolume(0f, 0f)
            current.isLooping = resource == R.raw.duckling_loading
            current.setOnPreparedListener {
                if (released || player !== current) return@setOnPreparedListener
                prepared = true
                if (position > 0) current.seekTo(position)
                position = 0
                if (active) current.start()
            }
            current.setOnInfoListener { _, what, _ ->
                if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) {
                    postOnAnimation {
                        if (!released) {
                            cover.visibility = View.INVISIBLE
                            if (!textStarted) {
                                textStarted = true
                                timing("intro.visible")
                                wordmark.animate().alpha(1f).translationY(0f).scaleX(1f).scaleY(1f).rotation(0f)
                                    .setStartDelay(120).setDuration(650).setInterpolator(OvershootInterpolator(.8f)).start()
                            }
                            prepareApplication()
                        }
                    }
                }
                false
            }
            current.setOnCompletionListener {
                if (!introDone) {
                    introDone = true
                    timing("intro.finished")
                    if (ready) finishIfReady() else {
                        cover.setImageBitmap(video.bitmap)
                        cover.visibility = View.VISIBLE
                        resource = R.raw.duckling_loading
                        play()
                    }
                }
            }
            current.setOnErrorListener { _, _, _ -> fallback(); true }
            resources.openRawResourceFd(resource).use {
                current.setDataSource(it.fileDescriptor, it.startOffset, it.length)
            }
            current.prepareAsync()
        } catch (_: Exception) { fallback() }
    }

    private fun fallback() {
        if (released) return
        introDone = true
        prepared = false
        cover.setImageResource(R.drawable.duckling_mark)
        cover.visibility = View.VISIBLE
        wordmark.animate().cancel()
        wordmark.alpha = 1f; wordmark.scaleX = 1f; wordmark.scaleY = 1f
        wordmark.rotation = 0f; wordmark.translationY = 0f
        prepareApplication()
        finishIfReady()
    }

    private fun prepareApplication() {
        if (applicationStarted) return
        applicationStarted = true
        post { if (!released) playbackReady() }
    }

    fun applicationReady() {
        ready = true
        timing("app.ready")
        finishIfReady()
    }

    private fun finishIfReady() {
        if (!ready || !introDone || closing || released) return
        closing = true
        // The Dart signal follows a framework frame; allow its GPU buffer to present.
        postOnAnimation { postOnAnimation {
            if (!released) animate().alpha(0f).setDuration(if (reduced) 0 else 320).withEndAction {
                timing("splash.hidden")
                (parent as? ViewGroup)?.removeView(this)
                release()
                dismissed()
            }.start()
        } }
    }

    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
        surface = Surface(texture)
        play()
    }
    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {}
    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {}
    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
        if (prepared) position = player?.currentPosition ?: 0
        prepared = false
        player?.release(); player = null
        surface?.release(); surface = null
        return true
    }
    fun pause() { active = false; if (prepared) player?.pause() }
    fun resume() { active = true; if (prepared && !closing) player?.start() }
    fun release() {
        if (released) return
        released = true
        player?.release(); player = null; prepared = false
        surface?.release(); surface = null
        wordmark.animate().cancel(); animate().cancel()
    }
}

/** Blend the video edges into the backdrop without cropping any artwork. */
private class EdgeFadeFrame(activity: Activity) : FrameLayout(activity) {
    private val brush = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
    }
    override fun dispatchDraw(canvas: Canvas) {
        val w = width.toFloat(); val h = height.toFloat()
        if (w == 0f || h == 0f) return
        val layer = canvas.saveLayer(0f, 0f, w, h, null)
        super.dispatchDraw(canvas)
        brush.shader = LinearGradient(0f, 0f, w, 0f,
            intArrayOf(Color.TRANSPARENT, Color.BLACK, Color.BLACK, Color.TRANSPARENT),
            floatArrayOf(0f, .05f, .95f, 1f), Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, w, h, brush)
        brush.shader = LinearGradient(0f, 0f, 0f, h,
            intArrayOf(Color.TRANSPARENT, Color.BLACK, Color.BLACK, Color.TRANSPARENT),
            floatArrayOf(0f, .05f, .95f, 1f), Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, w, h, brush)
        canvas.restoreToCount(layer)
    }
}
