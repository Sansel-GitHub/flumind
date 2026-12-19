#!/usr/bin/python3
"""双击同步 Flumind，检测到新的 Mac 版本时一并发布已打好的包。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import tempfile
import time
import zipfile


REPO = "Sansel-GitHub/flumind"
URL = f"https://github.com/{REPO}"
BRANCH = "codex/publish-mac-v"
FLOW = URL + "/actions/workflows/publish-mac.yml"


def git(*args, **kwargs):
    return subprocess.check_output(["git", *args], text=True, **kwargs).rstrip("\n")


def paths(*args):
    return set(git(*args, "-z").split("\0")) - {""}


def check_repository():
    if git("rev-parse", "--show-toplevel") != str(Path.cwd()) or git("branch", "--show-current") != "main":
        sys.exit("请在 Flumind 项目根目录的 main 分支运行。")
    for options in ([], ["--push"]):
        remote = git("remote", "get-url", "--all", *options, "origin").removesuffix(".git")
        if remote not in (URL, f"git@github.com:{REPO}"):
            sys.exit(f"origin 的地址与 {REPO} 不符，已停止。")
    for marker in ("MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-apply", "rebase-merge"):
        if Path(git("rev-parse", "--git-path", marker)).exists():
            sys.exit("Git 操作尚未结束，请先处理当前合并或变基。")


def remote_refs():
    targets = ["refs/heads/main", "refs/tags/v*", f"refs/heads/{BRANCH}*"]
    try:
        lines = git("ls-remote", "--refs", git("remote", "get-url", "--push", "origin"), *targets, timeout=25)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
        print("第一次查询未成功，改用 Git 拉取地址重试…", flush=True)
        lines = git("-c", "http.version=HTTP/1.1", "ls-remote", "--refs", "origin", *targets, timeout=25)
    return {ref: sha for sha, ref in (line.split() for line in lines.splitlines())}


def check_files(remote):
    staged = paths("diff", "--cached", "--name-only", "--no-renames")
    pending = paths("diff", "--name-only", "--no-renames") | paths("ls-files", "--others", "--exclude-standard")
    if git("ls-files", "-u") or staged & pending:
        sys.exit("存在冲突或同一文件只暂存了一部分，请先处理，以免覆盖暂存选择。")
    commits = paths("log", "--format=", "--name-only", "--no-renames", "--diff-filter=ACMRT", f"{remote}..HEAD")
    for name in sorted(staged | pending | commits):
        p = Path(name.lower())
        private = (p.name.startswith(".env") and p.name != ".env.example") or re.search(
            r"(^|/)(id_rsa|id_ed25519|\.npmrc|\.netrc|credentials\.json|secrets?\.json)$"
            r"|\.(key|pem|p12|pfx|sqlite3?|db|dmg|exe|zip)(-wal|-shm)?$"
            r"|(^|/)(\.ssh|\.venv|node_modules|build|dist|backend/data|backend/uploads)/", str(p))
        if private or "\n" in name:
            sys.exit(f"检测到可能是本地数据、凭据或安装包的文件，停止同步，请检查 {name!r}。")
    return staged | pending, pending


def mac_assets(version):
    base = f"Flumind-{version}-macOS-universal"
    dmg, archive = (Path("dist") / (base + ext) for ext in (".dmg", ".zip"))
    if not all(p.is_file() for p in (dmg, archive, Path("dist/SHA256SUMS.txt"))):
        sys.exit(f"缺少 Mac {version} 的安装包或校验文件。请运行 macos/build.sh 或使用 --code-only。")
    sums = Path("dist/SHA256SUMS.txt").read_text().splitlines()
    hashes = {}
    for item in (dmg, archive):
        digest = hashlib.sha256(item.read_bytes()).hexdigest()
        if f"{digest}  {item.name}" not in sums:
            sys.exit(f"{item} 校验失败。请检查 dist 或运行 macos/build.sh 重新打包。")
        hashes[item] = digest
    with zipfile.ZipFile(archive) as package:
        if plistlib.loads(package.read("Flumind.app/Contents/Info.plist")) != plistlib.loads(Path("macos/Info.plist").read_bytes()):
            sys.exit("安装包的版本或构建号与源码不一致，请重新打包。")
    # 避免把改代码之前的旧包配到本次提交上。文档和测试更新无需重建。
    built = min(dmg.stat().st_mtime, archive.stat().st_mtime)
    for name in paths("ls-files", "--cached", "--others", "--exclude-standard"):
        file = Path(name)
        source = (file.parent == Path("macos") and file.suffix in {".swift", ".plist", ".txt"}) or (
            name.startswith("frontend/") and file.suffix in {".js", ".css", ".html", ".svg", ".png", ".yaml", ".json"})
        if source and file.is_file() and file.stat().st_mtime > built:
            sys.exit(f"{name} 比安装包新，请重新运行 macos/build.sh 或使用 --code-only。")
    print(f"Mac {version} 的 DMG、ZIP 和版本信息校验通过。")
    return {("Flumind.dmg" if f == dmg else f.name): (f, digest) for f, digest in hashes.items()}


def plan_release(refs):
    version = plistlib.loads(Path("macos/Info.plist").read_bytes())["CFBundleShortVersionString"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        sys.exit("Mac 版本号应为三段数字。")
    if f"refs/tags/v{version}" in refs:
        print(f"v{version} 已有标签，保留原发布文件。")
        return version, {}
    if f"refs/heads/{BRANCH}{version}" in refs:
        sys.exit(f"已提交本次发布任务，请查看运行结果或重试失败的任务。\n{FLOW}")
    for ref in refs:
        tag = re.fullmatch(r"refs/tags/v(\d+\.\d+\.\d+)", ref)
        if tag and tuple(map(int, tag[1].split("."))) > tuple(map(int, version.split("."))):
            sys.exit("GitHub 已有更高版本。只同步源码请使用 --code-only。")
    files = mac_assets(version)
    print(f"将发布 Mac v{version}，沿用 GitHub 上的 Windows 安装包。")
    return version, files


def package_commit(head, version, files):
    # 独立的临时索引。安装包只出现在发布分支，主分支和用户的索引都不包含它们。
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(os.environ, GIT_INDEX_FILE=str(Path(tmp) / "index"))
        git("read-tree", head, env=env)
        sums = ""
        for name, (file, digest) in files.items():
            data = file.read_bytes()
            if hashlib.sha256(data).hexdigest() != digest:
                sys.exit(f"{file} 在校验后发生变化，已停止推送。")
            blob = subprocess.check_output(["git", "hash-object", "-w", "--stdin"], input=data).decode().strip()
            git("update-index", "--add", "--cacheinfo", f"100644,{blob},dist/{name}", env=env)
            sums += f"{digest}  {name}\n"
        checksum = git("hash-object", "-w", "--stdin", input=sums)
        git("update-index", "--add", "--cacheinfo", f"100644,{checksum},dist/SHA256SUMS.txt", env=env)
        return git("commit-tree", git("write-tree", env=env), "-p", head, "-m", f"Publish Mac {version}")


def wait_for_release(version, files):
    print(f"{BRANCH}{version} 只用来传递安装包，无需创建或合并 PR。")
    print(f"GitHub 正在处理发布，进度见 {FLOW}", flush=True)
    for _ in range(18):
        time.sleep(8)
        try:
            response = subprocess.check_output([
                "curl", "-fsS", "--max-time", "8", f"https://api.github.com/repos/{REPO}/releases/latest"
            ], stderr=subprocess.DEVNULL)
            release = json.loads(response)
        except (subprocess.CalledProcessError, ValueError):
            continue
        if release.get("tag_name") != f"v{version}":
            continue
        assets = {a["name"]: a.get("digest") for a in release["assets"] if a["state"] == "uploaded"}
        required = {"Flumind-Setup-x64.exe", "Flumind-Windows-x64.zip", "Windows-SHA256SUMS.txt", "SHA256SUMS.txt"}
        if required <= assets.keys() and all(assets.get(n) == "sha256:" + d for n, (_, d) in files.items()):
            print(f"Mac {version} 已发布，Windows 下载已保留。\n{URL}/releases/tag/v{version}")
            return
    sys.exit(f"源码已推送，尚未确认安装包发布成功。请查看 {FLOW}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="只读预览，不提交、不推送、不发布")
    parser.add_argument("--code-only", action="store_true", help="只同步源码，跳过 Mac 发布")
    args = parser.parse_args()
    os.chdir(Path(__file__).resolve().parent)
    os.environ["GIT_OPTIONAL_LOCKS"] = "0"
    check_repository()
    print(f"正在核对 {REPO} 的 main 和版本标签…", flush=True)
    refs = remote_refs()
    remote = refs.get("refs/heads/main")
    if not remote or subprocess.run(["git", "merge-base", "--is-ancestor", remote, "HEAD"]).returncode:
        sys.exit("GitHub main 已有本地未合入的提交。请先同步并检查改动，脚本不会强推。")
    head = git("rev-parse", "HEAD")
    changes, pending = check_files(remote)
    if changes:
        print(git("-c", "core.quotepath=false", "status", "--short", "-uall"))
    if head != remote:
        print("待推送的本地提交：", git("log", "--oneline", f"{remote}..HEAD"), sep="\n")

    version, files = ("", {}) if args.code_only else plan_release(refs)
    if not changes and head == remote and not files:
        print("已是最新，无需推送。")
        return
    if args.dry_run:
        print("预览结束，未提交、推送或发布。")
        return
    if files:
        subprocess.run(["macos/tests/verify.sh"], check=True)
        if check_files(remote) != (changes, pending) or mac_assets(version) != files:
            sys.exit("校验期间文件有变化，未推送。请复核后再次运行。")
    if changes:
        if pending:
            git("--literal-pathspecs", "add", "-A", "--", *sorted(pending))
        if paths("diff", "--cached", "--name-only", "--no-renames") != changes:
            sys.exit("暂存文件与预览不一致，未提交。请先复核。")
        subject = f"release: Mac {version}" if files else time.strftime("chore: sync Flumind %Y-%m-%d %H:%M")
        print(git("-c", "core.quotepath=false", "commit", "-m", subject))
        head = git("rev-parse", "HEAD")
    if git("status", "--porcelain"):
        sys.exit("运行期间文件有变化，未推送。请复核后再次运行。")
    pushes = [f"{head}:refs/heads/main"]
    if files:
        pushes.append(f"{package_commit(head, version, files)}:refs/heads/{BRANCH}{version}")
    subprocess.run(["git", "push", "--atomic", "--no-follow-tags", "origin", *pushes], check=True)
    print(f"源码已同步到 {URL}/commit/{head}", flush=True)
    if files:
        wait_for_release(version, files)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("已中止。若已推送，请在 GitHub 查看发布状态。")
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, zipfile.BadZipFile) as exc:
        sys.exit(f"更新未完成，请检查以上提示。\n{exc}")
