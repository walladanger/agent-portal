package app.getopencode.updates

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

private const val PLAY_UPDATE_REQUEST = 27491
private const val APK_PERMISSION_REQUEST = 27492
private const val APK_INSTALL_REQUEST = 27493
private const val GITHUB_OWNER = "walladanger"
private const val GITHUB_REPOSITORY = "agent-portal"
private const val MAX_APK_BYTES = 250L * 1024L * 1024L
private const val UPDATE_PREFERENCES = "opencode-updates"

class OpencodeUpdatesModule : Module() {
  private var manager: AppUpdateManager? = null
  private var consent: Promise? = null
  private var downloaded = false
  private var destroyed = false
  private var waitingForInstallPermission = false
  private val downloadInProgress = AtomicBoolean(false)
  private val ioExecutor = Executors.newSingleThreadExecutor()
  private val mainHandler = Handler(Looper.getMainLooper())

  private fun context() = requireNotNull(appContext.reactContext).applicationContext

  private fun installerPackage(): String? {
    val context = context()
    return try {
      if (Build.VERSION.SDK_INT >= 30) context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName
      else {
        @Suppress("DEPRECATION")
        context.packageManager.getInstallerPackageName(context.packageName)
      }
    } catch (_: Exception) { null }
  }

  private fun isDebuggable(): Boolean = context().applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0

  private fun supportedPlayInstall(): Boolean = !isDebuggable() && installerPackage() == "com.android.vending"

  private fun requestedInstallPermission(): Boolean {
    val context = context()
    val flags = PackageManager.GET_PERMISSIONS
    val info = if (Build.VERSION.SDK_INT >= 33) {
      context.packageManager.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
    } else {
      @Suppress("DEPRECATION")
      context.packageManager.getPackageInfo(context.packageName, flags)
    }
    return info.requestedPermissions?.contains(Manifest.permission.REQUEST_INSTALL_PACKAGES) == true
  }

  private fun supportedGitHubInstall(): Boolean = !isDebuggable() && installerPackage() != "com.android.vending" && requestedInstallPermission()

  private fun updateManager(): AppUpdateManager {
    check(!destroyed)
    return manager ?: AppUpdateManagerFactory.create(context()).also {
      it.registerListener(listener)
      manager = it
    }
  }

  private fun snapshot(info: AppUpdateInfo): Map<String, Any?> {
    downloaded = info.installStatus() == InstallStatus.DOWNLOADED
    val phase = when (info.installStatus()) {
      InstallStatus.DOWNLOADED -> "downloaded"
      InstallStatus.DOWNLOADING, InstallStatus.PENDING -> "downloading"
      InstallStatus.INSTALLING -> "installing"
      else -> if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
        info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) "available" else "none"
    }
    return mapOf("phase" to phase, "version" to info.availableVersionCode().takeIf { it > 0 }?.toString())
  }

  private fun updateDirectory(): File = File(context().cacheDir, "updates")

  private fun updateApk(): File = File(updateDirectory(), "agent-portal-update.apk")

  private fun updatePart(): File = File(updateDirectory(), "agent-portal-update.apk.part")

  private fun preferences() = context().getSharedPreferences(UPDATE_PREFERENCES, Activity.MODE_PRIVATE)

  private fun installedPackageInfo(): PackageInfo {
    val context = context()
    val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    return if (Build.VERSION.SDK_INT >= 33) {
      context.packageManager.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
    } else {
      @Suppress("DEPRECATION")
      context.packageManager.getPackageInfo(context.packageName, flags)
    }
  }

  private fun versionCode(info: PackageInfo): Long = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()

  private fun signingCertificates(info: PackageInfo): Set<String> {
    val signatures = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners else {
      @Suppress("DEPRECATION")
      info.signatures
    }
    return signatures?.map { sha256(it.toByteArray()) }?.toSet().orEmpty()
  }

  private fun sha256(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val count = input.read(buffer)
        if (count < 0) break
        digest.update(buffer, 0, count)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun archiveInfo(file: File): PackageInfo? {
    val context = context()
    val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    return if (Build.VERSION.SDK_INT >= 33) {
      context.packageManager.getPackageArchiveInfo(file.absolutePath, PackageManager.PackageInfoFlags.of(flags.toLong()))
    } else {
      @Suppress("DEPRECATION")
      context.packageManager.getPackageArchiveInfo(file.absolutePath, flags)
    }
  }

  private fun verifiedUpdate(file: File, expectedDigest: String, expectedVersion: String, expectedCode: Long): PackageInfo? {
    if (!file.isFile || file.length() <= 0 || file.length() > MAX_APK_BYTES || sha256(file) != expectedDigest) return null
    val archive = archiveInfo(file) ?: return null
    if (archive.packageName != context().packageName || archive.versionName != expectedVersion || versionCode(archive) != expectedCode) return null
    val installed = signingCertificates(installedPackageInfo())
    if (installed.isEmpty() || signingCertificates(archive) != installed) return null
    return archive
  }

  private fun clearPendingUpdate() {
    updateApk().delete()
    updatePart().delete()
    preferences().edit().remove("github.digest").remove("github.versionName").remove("github.versionCode").apply()
  }

  private fun pendingUpdate(): Map<String, Any?>? {
    val prefs = preferences()
    val digest = prefs.getString("github.digest", null) ?: return null
    val name = prefs.getString("github.versionName", null) ?: return null
    val code = prefs.getLong("github.versionCode", 0L)
    val installedCode = versionCode(installedPackageInfo())
    if (code <= installedCode || verifiedUpdate(updateApk(), digest, name, code) == null) {
      clearPendingUpdate()
      return null
    }
    return mapOf("versionName" to name, "versionCode" to code.toDouble())
  }

  private fun emitStatus(phase: String) {
    if (Looper.myLooper() == Looper.getMainLooper()) {
      if (!destroyed) sendEvent("status", mapOf("phase" to phase))
    } else mainHandler.post { if (!destroyed) sendEvent("status", mapOf("phase" to phase)) }
  }

  private fun startApkInstaller(activity: Activity) {
    val pending = pendingUpdate() ?: error("The verified update file is no longer available.")
    val apk = updateApk()
    check(verifiedUpdate(apk, preferences().getString("github.digest", "") ?: "", pending["versionName"] as String,
      (pending["versionCode"] as Double).toLong()) != null)
    val uri = FileProvider.getUriForFile(context(), "${context().packageName}.opencode-updates", apk)
    val intent = Intent(Intent.ACTION_INSTALL_PACKAGE).apply {
      setDataAndType(uri, "application/vnd.android.package-archive")
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      putExtra(Intent.EXTRA_RETURN_RESULT, true)
    }
    emitStatus("installing")
    activity.startActivityForResult(intent, APK_INSTALL_REQUEST)
  }

  private val listener = InstallStateUpdatedListener { state ->
    if (destroyed) return@InstallStateUpdatedListener
    downloaded = state.installStatus() == InstallStatus.DOWNLOADED
    when (state.installStatus()) {
      InstallStatus.DOWNLOADED -> emitStatus("downloaded")
      InstallStatus.DOWNLOADING, InstallStatus.PENDING -> emitStatus("downloading")
      InstallStatus.CANCELED -> emitStatus("cancelled")
      InstallStatus.FAILED -> emitStatus("failed")
      InstallStatus.INSTALLING -> emitStatus("installing")
      InstallStatus.INSTALLED -> emitStatus("none")
    }
    // Completion is only allowed through the user's explicit completeUpdate call.
  }

  override fun definition() = ModuleDefinition {
    Name("OpencodeUpdates")
    Events("status")

    AsyncFunction("check") { promise: Promise ->
      if (!supportedPlayInstall()) { promise.resolve(mapOf("phase" to "none")); return@AsyncFunction }
      updateManager().appUpdateInfo.addOnSuccessListener {
        if (destroyed) promise.reject("UPDATE_CLOSED", "The update module was closed.", null)
        else promise.resolve(snapshot(it))
      }.addOnFailureListener { promise.reject("UPDATE_CHECK_FAILED", it.message, it) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("getGitHubInstallInfo") { promise: Promise ->
      try {
        if (!supportedGitHubInstall()) { promise.resolve(mapOf("eligible" to false)); return@AsyncFunction }
        val info = installedPackageInfo()
        promise.resolve(mapOf(
          "eligible" to true,
          "packageName" to context().packageName,
          "installedVersionCode" to versionCode(info).toDouble(),
          "downloading" to downloadInProgress.get(),
          "pending" to pendingUpdate(),
        ))
      } catch (error: Exception) { promise.reject("UPDATE_CHECK_FAILED", error.message, error) }
    }.runOnQueue(Queues.DEFAULT)

    AsyncFunction("startGitHubUpdate") { asset: Map<String, Any?>, promise: Promise ->
      if (!supportedGitHubInstall()) { promise.resolve(false); return@AsyncFunction }
      val tag = asset["tag"] as? String
      val name = asset["name"] as? String
      val digest = asset["sha256"] as? String
      val versionName = asset["versionName"] as? String
      val versionCodeValue = asset["versionCode"] as? Double
      val sizeValue = asset["size"] as? Double
      val valid = tag != null && Regex("^v\\d+\\.\\d+\\.\\d+$").matches(tag) &&
        name != null && name == "agent-portal-production-${tag}.apk" &&
        digest != null && Regex("^[a-f0-9]{64}$").matches(digest) && versionName != null && versionName == tag.removePrefix("v") &&
        versionCodeValue != null && versionCodeValue > 0 && versionCodeValue % 1.0 == 0.0 &&
        sizeValue != null && sizeValue > 0 && sizeValue % 1.0 == 0.0 && sizeValue <= MAX_APK_BYTES.toDouble()
      val installedVersionCode = try { versionCode(installedPackageInfo()) } catch (error: Exception) {
        promise.reject("UPDATE_CHECK_FAILED", error.message, error)
        return@AsyncFunction
      }
      if (!valid || versionCodeValue!!.toLong() <= installedVersionCode) {
        promise.reject("UPDATE_INVALID_RELEASE", "The GitHub release metadata is invalid.", null)
        return@AsyncFunction
      }
      if (!downloadInProgress.compareAndSet(false, true)) {
        promise.reject("UPDATE_BUSY", "An update download is already running.", null)
        return@AsyncFunction
      }
      val releaseTag = requireNotNull(tag)
      val assetName = requireNotNull(name)
      val expectedDigest = requireNotNull(digest)
      val expectedVersion = requireNotNull(versionName)
      val expectedCode = requireNotNull(versionCodeValue).toLong()
      val expectedSize = requireNotNull(sizeValue).toLong()
      try {
        emitStatus("downloading")
        ioExecutor.execute {
          try {
            clearPendingUpdate()
            val directory = updateDirectory()
            check(directory.mkdirs() || directory.isDirectory)
            val temporary = updatePart()
            temporary.delete()
            val url = URL("https://github.com/$GITHUB_OWNER/$GITHUB_REPOSITORY/releases/download/$releaseTag/$assetName")
            val connection = url.openConnection() as HttpURLConnection
            connection.instanceFollowRedirects = true
            connection.connectTimeout = 15_000
            connection.readTimeout = 60_000
            connection.setRequestProperty("User-Agent", "AgentPortal-Updater")
            connection.setRequestProperty("Accept", "application/octet-stream")
            try {
              val response = connection.responseCode
              check(response in 200..299) { "GitHub release download returned HTTP $response." }
              val finalUrl = connection.url
              check(finalUrl.protocol == "https" && (finalUrl.host == "github.com" || finalUrl.host.endsWith(".githubusercontent.com"))) {
                "GitHub redirected the APK download to an unsupported host."
              }
              val declaredSize = connection.contentLengthLong
              check(declaredSize == expectedSize && declaredSize in 1..MAX_APK_BYTES) { "The APK size does not match the release metadata." }
              val hasher = MessageDigest.getInstance("SHA-256")
              var received = 0L
              connection.inputStream.use { input -> FileOutputStream(temporary).use { output ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                  val count = input.read(buffer)
                  if (count < 0) break
                  received += count
                  check(received <= MAX_APK_BYTES && received <= expectedSize) { "The APK exceeds its declared size." }
                  hasher.update(buffer, 0, count)
                  output.write(buffer, 0, count)
                }
                output.fd.sync()
              } }
              check(received == expectedSize && hasher.digest().joinToString("") { "%02x".format(it) } == expectedDigest) {
                "The APK checksum does not match the GitHub release."
              }
            } finally { connection.disconnect() }
            check(verifiedUpdate(temporary, expectedDigest, expectedVersion, expectedCode) != null) {
              "The APK package, version or signing certificate does not match this installation."
            }
            val target = updateApk()
            check(temporary.renameTo(target)) { "The verified APK could not be staged for installation." }
            check(preferences().edit().putString("github.digest", expectedDigest)
              .putString("github.versionName", expectedVersion).putLong("github.versionCode", expectedCode).commit()) {
              "The verified APK could not be saved for recovery."
            }
            emitStatus("downloaded")
          } catch (error: Exception) {
            clearPendingUpdate()
            emitStatus("failed")
          } finally { downloadInProgress.set(false) }
        }
      } catch (error: Exception) {
        downloadInProgress.set(false)
        emitStatus("failed")
        promise.reject("GITHUB_UPDATE_FAILED", error.message, error)
        return@AsyncFunction
      }
      promise.resolve(true)
    }

    AsyncFunction("startFlexibleUpdate") { promise: Promise ->
      if (!supportedPlayInstall()) { promise.resolve(false); return@AsyncFunction }
      if (consent != null) { promise.reject("UPDATE_BUSY", "An update confirmation is already open.", null); return@AsyncFunction }
      consent = promise
      updateManager().appUpdateInfo.addOnSuccessListener { info ->
        if (destroyed || consent !== promise) return@addOnSuccessListener
        if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE || !info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
          consent = null; promise.resolve(false); return@addOnSuccessListener
        }
        try {
          val activity = appContext.throwingActivity
          check((activity as? LifecycleOwner)?.lifecycle?.currentState == Lifecycle.State.RESUMED)
          val started = updateManager().startUpdateFlowForResult(info, activity,
            AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(), PLAY_UPDATE_REQUEST)
          if (!started) { consent = null; promise.resolve(false) }
        } catch (error: Exception) {
          consent = null; promise.reject("UPDATE_START_FAILED", error.message, error)
        }
      }.addOnFailureListener {
        if (consent === promise) { consent = null; promise.reject("UPDATE_START_FAILED", it.message, it) }
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, result ->
      if (result.requestCode == PLAY_UPDATE_REQUEST) {
        val pending = consent
        consent = null
        when (result.resultCode) {
          Activity.RESULT_OK -> pending?.resolve(true)
          Activity.RESULT_CANCELED -> pending?.resolve(false)
          else -> pending?.reject("UPDATE_START_FAILED", "Google Play could not start the update.", null)
        }
      } else if (result.requestCode == APK_PERMISSION_REQUEST) {
        val activity = appContext.currentActivity
        val wasWaitingForPermission = waitingForInstallPermission
        waitingForInstallPermission = false
        if (wasWaitingForPermission && activity != null && Build.VERSION.SDK_INT >= 26 && context().packageManager.canRequestPackageInstalls()) {
          try { startApkInstaller(activity) } catch (error: Exception) { emitStatus("failed") }
        } else if (wasWaitingForPermission) emitStatus("downloaded")
      } else if (result.requestCode == APK_INSTALL_REQUEST) {
        val pending = pendingUpdate()
        if (pending == null) emitStatus("none") else {
          val installedCode = versionCode(installedPackageInfo())
          if (installedCode >= (pending["versionCode"] as Double).toLong()) {
            clearPendingUpdate()
            emitStatus("none")
          } else emitStatus("downloaded")
        }
      }
    }

    AsyncFunction("completeGitHubUpdate") { promise: Promise ->
      try {
        check(supportedGitHubInstall() && pendingUpdate() != null)
        val activity = appContext.throwingActivity
        check((activity as? LifecycleOwner)?.lifecycle?.currentState == Lifecycle.State.RESUMED)
        if (Build.VERSION.SDK_INT >= 26 && !context().packageManager.canRequestPackageInstalls()) {
          waitingForInstallPermission = true
          activity.startActivityForResult(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context().packageName}")), APK_PERMISSION_REQUEST)
        } else startApkInstaller(activity)
        promise.resolve()
      } catch (error: Exception) { promise.reject("UPDATE_INSTALL_FAILED", error.message, error) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("completeUpdate") { promise: Promise ->
      try {
        check(supportedPlayInstall() && downloaded && consent == null)
        check((appContext.throwingActivity as? LifecycleOwner)?.lifecycle?.currentState == Lifecycle.State.RESUMED)
        updateManager().completeUpdate().addOnSuccessListener { promise.resolve() }
          .addOnFailureListener { promise.reject("UPDATE_INSTALL_FAILED", it.message, it) }
      } catch (error: Exception) { promise.reject("UPDATE_INSTALL_FAILED", error.message, error) }
    }.runOnQueue(Queues.MAIN)

    OnDestroy {
      destroyed = true
      manager?.unregisterListener(listener)
      consent?.reject("UPDATE_CLOSED", "The update activity was closed.", null)
      consent = null
      ioExecutor.shutdownNow()
    }
  }
}
