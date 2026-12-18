#if SMOKE
using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Newtonsoft.Json;

namespace Flumind {
    sealed partial class MainWindow {
        async Task PrepareTests(CoreWebView2 web) {
            await web.AddScriptToExecuteOnDocumentCreatedAsync(@"
                window.failures = [];
                addEventListener('error', e => failures.push(e.message));
                addEventListener('unhandledrejection', e => failures.push(String(e.reason)));
                console.error = (...args) => failures.push(args.map(String).join(' '));");
        }

        async void RunTests() {
            try {
                var args = Environment.GetCommandLineArgs();
                var phase = JsonConvert.SerializeObject(args[3]);
                var js = File.ReadAllText(args[2]).Replace("metaKey:true", "ctrlKey:true");
                await view.ExecuteScriptAsync("(async (phase)=>{" + js + "\n})(" + phase +
                    ").then(testResult=>chrome.webview.postMessage({testResult})).catch(e=>chrome.webview.postMessage({testResult:'FAIL '+e}));void 0");
            } catch(Exception ex) { Fail(ex.ToString()); }
        }

        void FinishTests(string result) {
            File.WriteAllText(Path.Combine(folder, "result.txt"), result);
            Environment.ExitCode = result.StartsWith("PASS") ? 0 : 1;
            approved = true;
            BeginInvoke(new Action(Close));
        }
    }
}
#endif
