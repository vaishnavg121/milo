package app.milo.phone;

import android.annotation.SuppressLint;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Asks the computer now and then for what the widgets show, without opening Milo. Android decides when, about every half
 * hour and only with a network, and it takes a few seconds. The connection is the app's own code (phone/src/widgetPage.ts)
 * in a page without a window. That page comes from this app, can load nothing else, and only reads.
 */
public class WidgetJob extends JobService {

    private static final int NOW_AND_THEN = 71, ONCE = 72;
    private static final long EVERY_MS = 30 * 60_000L, MOST_MS = 25_000;
    private static final String PAGE = "http://localhost/widgets.html";
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView page;
    private JobParameters job;

    static void plan(Context context) {
        JobScheduler jobs = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (jobs.getPendingJob(NOW_AND_THEN) != null) return;
        jobs.schedule(about(context, NOW_AND_THEN).setPeriodic(EVERY_MS).build());
    }

    static void soon(Context context) {
        JobScheduler jobs = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        jobs.schedule(about(context, ONCE).setMinimumLatency(0).setOverrideDeadline(4000).build());
    }

    static void stop(Context context) {
        JobScheduler jobs = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        jobs.cancel(NOW_AND_THEN);
        jobs.cancel(ONCE);
    }

    private static JobInfo.Builder about(Context context, int id) {
        return new JobInfo.Builder(id, new ComponentName(context, WidgetJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }

    @Override
    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    public boolean onStartJob(JobParameters params) {
        // While Milo is open it keeps the widgets fresh itself.
        String link = MiloWidgets.inFront ? null : new WidgetStore(this).link();
        if (link == null || page != null || HomeWidget.placed(this).length() == 0) {
            HomeWidget.draw(this, false);
            return false;
        }
        job = params;
        try {
            page = new WebView(this);
        } catch (RuntimeException e) {
            // Android is just putting in a newer WebView.
            HomeWidget.draw(this, false);
            return false;
        }
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.addJavascriptInterface(new Milo(link), "MiloJob");
        page.setWebViewClient(new Own());
        page.loadUrl(PAGE);
        main.postDelayed(this::end, MOST_MS);
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        close();
        return false;
    }

    private void close() {
        main.removeCallbacksAndMessages(null);
        if (page != null) page.destroy();
        page = null;
        HomeWidget.draw(this, false);
    }

    private void end() {
        if (page == null) return;
        close();
        jobFinished(job, false);
    }

    private final class Milo {

        private final String link;

        Milo(String link) {
            this.link = link;
        }

        @JavascriptInterface
        public String start() {
            try {
                return new JSONObject().put("link", link).put("kinds", HomeWidget.placed(WidgetJob.this)).put("name", Build.MODEL).toString();
            } catch (JSONException e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void done(String data) {
            main.post(() -> {
                if (page == null) return;
                WidgetStore store = new WidgetStore(WidgetJob.this);
                try {
                    // Disconnected in the meantime: nothing comes back.
                    if (link.equals(store.link())) store.save(new JSONObject(data), null);
                } catch (JSONException e) {
                    // What was there stays.
                }
                end();
            });
        }

        @JavascriptInterface
        public void failed() {
            main.post(WidgetJob.this::end);
        }
    }

    /** Only files of this app. */
    private final class Own extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String path = request.getUrl().getPath();
            if ("localhost".equals(request.getUrl().getHost()) && path != null && !path.contains("..")) {
                try {
                    return new WebResourceResponse(path.endsWith(".js") ? "text/javascript" : path.endsWith(".html") ? "text/html" : "application/octet-stream", "utf-8", getAssets().open("public" + path));
                } catch (IOException e) {
                    // Not there.
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true;
        }
    }
}
