using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace Flumind {
    sealed partial class MainWindow : Form {
        internal const string Origin = "https://flumind.invalid";
        const string Home = Origin + "/index.html";
        readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
        readonly string root = AppDomain.CurrentDomain.BaseDirectory;
        readonly string folder;
        Store store;
        bool ready, closing, approved;
        FormWindowState priorState;

        [STAThread]
        static int Main(string[] args) {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
#if SMOKE
            var data = args[0];
#else
            var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Flumind");
#endif
            using (var screen = new MainWindow(data)) Application.Run(screen);
            return Environment.ExitCode;
        }

        MainWindow(string data) {
            folder = data;
            Text = "Flumind";
            Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(850, 530);
            ClientSize = new Size(1320, 830);
#if !SMOKE
            var area = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(Math.Min(Width, area.Width), Math.Min(Height, area.Height));
#endif
            Controls.Add(view);
            FormClosing += OnClose;
            FormClosed += (s,e) => store?.Dispose();
            Shown += Initialize;
        }

        void Fail(string message) {
#if SMOKE
            File.WriteAllText(Path.Combine(folder, "result.txt"), "FAIL " + message);
#else
            MessageBox.Show(this, message, "Flumind", MessageBoxButtons.OK, MessageBoxIcon.Error);
#endif
            Environment.ExitCode = 1;
            approved = true;
            Close();
        }

        async void Initialize(object sender, EventArgs args) {
            try {
                store = new Store(folder);
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(folder, "WebView2"));
                await view.EnsureCoreWebView2Async(env);
                var web = view.CoreWebView2;
                web.Settings.AreDefaultContextMenusEnabled = false;
                web.Settings.AreBrowserAcceleratorKeysEnabled = false;
                web.Settings.IsZoomControlEnabled = false;
                web.Settings.IsStatusBarEnabled = false;
                web.Settings.AreDevToolsEnabled = false;
                web.Settings.IsPasswordAutosaveEnabled = false;
                web.Settings.IsGeneralAutofillEnabled = false;
                web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                web.WebResourceRequested += Serve;
                web.NavigationStarting += (s,e) => { if (e.Uri != Home || ready) e.Cancel = true; };
                web.NewWindowRequested += (s,e) => {
                    e.Handled = true;
                    if (e.IsUserInitiated && Uri.TryCreate(e.Uri, UriKind.Absolute, out var url)
                        && (url.Scheme == "http" || url.Scheme == "https") && url.Host != "flumind.invalid")
                        BeginInvoke(new Action(() => {
                            try { Process.Start(new ProcessStartInfo(url.AbsoluteUri) { UseShellExecute = true }); }
                            catch { MessageBox.Show(this, "无法打开链接。"); }
                        }));
                };
                web.DownloadStarting += (s,e) => e.Cancel = true;
                web.WebMessageReceived += Receive;
                web.DocumentTitleChanged += (s,e) => Text = web.DocumentTitle;
                using (var script = new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("bridge.js")))
                    await web.AddScriptToExecuteOnDocumentCreatedAsync(script.ReadToEnd());
#if SMOKE
                await PrepareTests(web);
#endif
                web.NavigationCompleted += (s,e) => {
                    if (ready) return;
                    if (!e.IsSuccess) { BeginInvoke(new Action(() => Fail("白板载入失败 " + e.WebErrorStatus))); return; }
                    ready = true;
#if SMOKE
                    BeginInvoke(new Action(RunTests));
#endif
                };
                web.Navigate(Home);
            } catch (WebView2RuntimeNotFoundException) {
                Fail("请先从微软官网下载并安装 Microsoft Edge WebView2 Runtime，再启动 Flumind。\nhttps://developer.microsoft.com/microsoft-edge/webview2/");
            } catch (Exception ex) { Fail("启动失败。" + ex); }
        }

        // No HTTP server. Only serve packaged, single-level asset names and app-generated images.
        void Serve(object sender, CoreWebView2WebResourceRequestedEventArgs e) {
            string address = e.Request.Uri;
            string file = null;
            if (address.StartsWith(Origin + "/", StringComparison.Ordinal)) {
                var name = new Uri(address).AbsolutePath.TrimStart('/');
                if (name == "index.html" || Regex.IsMatch(name, @"^assets/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$"))
                    file = Path.Combine(root, "Web", name);
                else if (Regex.IsMatch(name, @"^images/[a-fA-F0-9-]{36}\.(jpg|png|webp)$"))
                    file = Path.Combine(store.Images, Path.GetFileName(name));
            }
            var env = view.CoreWebView2.Environment;
            try {
                if (file != null && File.Exists(file)) {
                    string type = Path.GetExtension(file).ToLowerInvariant() switch {
                        ".js" => "text/javascript", ".css" => "text/css", ".html" => "text/html; charset=utf-8",
                        ".png" => "image/png", ".jpg" => "image/jpeg", ".svg" => "image/svg+xml", ".webp" => "image/webp",
                        ".woff2" => "font/woff2", ".woff" => "font/woff", ".ttf" => "font/ttf", _ => "application/octet-stream"
                    };
                    e.Response = env.CreateWebResourceResponse(new MemoryStream(File.ReadAllBytes(file)), 200, "OK",
                        "Content-Type: " + type + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
                    return;
                }
            } catch (IOException) { }
            e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "");
        }

        void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
            if (e.Source != Home) return;
            var msg = JObject.Parse(e.WebMessageAsJson);
#if SMOKE
            if (msg["testResult"] != null) { FinishTests((string)msg["testResult"]); return; }
#endif
            if (!(msg["request"] is JObject request) || msg["seq"]?.Type != JTokenType.Integer) return;
            var seq = (long)msg["seq"];
            // Native modal dialogs must run outside the WebView2 callback.
            BeginInvoke(new Action(() => {
                if (IsDisposed || approved) return;
                object value = null;
                string error = null;
                try {
                    switch ((string)request["op"]) {
                        case "export": value = Export(request); break;
                        case "fullscreen":
                            if (FormBorderStyle == FormBorderStyle.None) {
                                WindowState = FormWindowState.Normal;
                                FormBorderStyle = FormBorderStyle.Sizable;
                                WindowState = priorState;
                            } else {
                                priorState = WindowState;
                                WindowState = FormWindowState.Normal;
                                FormBorderStyle = FormBorderStyle.None;
                                WindowState = FormWindowState.Maximized;
                            }
                            value = true;
                            break;
                        default: value = store.Perform(request); break;
                    }
                } catch (Exception ex) { error = ex.Message; }
                view.CoreWebView2.PostWebMessageAsJson(JsonConvert.SerializeObject(new { seq, value, error }));
            }));
        }

        bool Export(JObject message) {
            var bytes = Store.Decode((string)message["data"], out var ext);
            if (ext != "png") throw new InvalidDataException("需要 PNG 文件");
#if SMOKE
            File.WriteAllBytes(Path.Combine(folder, "Export.png"), bytes);
#else
            using (var dialog = new SaveFileDialog { Filter = "PNG (*.png)|*.png", DefaultExt = "png",
                    FileName = "Flumind-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".png" }) {
                if (dialog.ShowDialog(this) != DialogResult.OK) return false;
                File.WriteAllBytes(dialog.FileName, bytes);
            }
#endif
            return true;
        }

        async void OnClose(object sender, FormClosingEventArgs e) {
            if (approved || !ready) return;
            e.Cancel = true;
            if (closing) return;
            closing = true;
            bool saved = false;
            try {
                // ExecuteScriptAsync does not unwrap Promises. Poll a completion flag from the same page.
                var web = view.CoreWebView2;
                await web.ExecuteScriptAsync("window.__closing = null; Promise.resolve(window.flumindFlush?.() ?? true).then(ok=>window.__closing=ok).catch(()=>window.__closing=false);void 0");
                for (int i = 0; i < 200; i++) {
                    await Task.Delay(50);
                    var state = await web.ExecuteScriptAsync("window.__closing");
                    if (state == "null") continue;
                    saved = state == "true";
                    break;
                }
            } catch { }
            if (!saved) {
                if (MessageBox.Show(this, "还没有保存完成。放弃本次未保存的修改并退出吗？", "Flumind",
                    MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes) {
                    closing = false;
                    await view.ExecuteScriptAsync("document.body.inert=false");
                    return;
                }
            }
            approved = true;
            Close();
        }
    }
}
