"use strict";

// 简体原文就是键：页面、Rust 和 PowerShell 都只写简体，在这里翻译成繁体、英文和日文。
// {0} 是占位符。新增文案后运行 node installer/check-i18n.mjs 检查遗漏。
const i18n = (() => {
  const MESSAGES = [
    // 页面
    ["检查中", "檢查中", "Checking", "確認中"],
    ["重新检查", "重新檢查", "Check again", "再確認"],
    ["外观", "外觀", "Appearance", "外観"],
    ["外观 · {0}", "外觀 · {0}", "Appearance · {0}", "外観 · {0}"],
    ["最小化", "最小化", "Minimize", "最小化"],
    ["最大化或还原", "最大化或還原", "Maximize or restore", "最大化または元に戻す"],
    ["关闭", "關閉", "Close", "閉じる"],
    ["选择外观", "選擇外觀", "Choose appearance", "外観を選択"],
    ["跟随系统", "跟隨系統", "System", "システム"],
    ["浅色", "淺色", "Light", "ライト"],
    ["深色", "深色", "Dark", "ダーク"],
    ["正在查找应用…", "正在尋找應用程式…", "Looking for the app…", "アプリを検索中…"],
    ["在访达中显示 Claude", "在 Finder 中顯示 Claude", "Show Claude in Finder", "Finder で Claude を表示"],
    ["Claude 注入", "Claude 注入", "Claude injection", "Claude インジェクション"],
    ["正在检查安装状态…", "正在檢查安裝狀態…", "Checking the installation…", "インストール状態を確認中…"],
    ["运行日志", "執行記錄", "Activity log", "実行ログ"],
    ["清空", "清除", "Clear", "クリア"],
    ["暂无日志", "尚無記錄", "No activity yet", "ログはありません"],
    ["高级", "進階", "Advanced", "詳細設定"],
    ["插件目录", "外掛資料夾", "Plugin folder", "プラグインフォルダ"],
    ["重启 Claude 后生效，已有插件不会自动移动。", "重新啟動 Claude 後生效，現有外掛不會自動移動。", "Restart Claude to apply. Plugins are not moved.", "Claude の再起動後に反映されます。既存のプラグインは自動では移動されません。"],
    ["恢复默认", "恢復預設", "Reset", "既定に戻す"],
    ["打开", "打開", "Open", "開く"],
    ["选择…", "選擇…", "Choose…", "選択…"],
    ["Claude 网络代理", "Claude 網路代理", "Claude proxy", "Claude のプロキシ"],
    ["端口，如 2080", "連接埠，如 2080", "Port, e.g. 2080", "ポート（例: 2080）"],
    ["保存", "儲存", "Save", "保存"],
    ["Claude 模式", "Claude 模式", "Claude mode", "Claude モード"],
    ["订阅", "訂閱", "Subscription", "サブスク"],
    ["三方", "第三方", "Third-party", "サードパーティ"],
    ["语言", "語言", "Language", "言語"],
    ["选择启动模式", "選擇啟動模式", "Choose how to start", "起動モードを選択"],
    ["启动方式", "啟動方式", "App", "起動方法"],
    ["独立副本", "獨立副本", "Separate copy", "独立コピー"],
    ["原版不变，照常更新", "原版不變，照常更新", "Original keeps updating", "元アプリはそのまま更新"],
    ["修改原版", "修改原版", "In place", "既存アプリを変更"],
    ["不另建副本，无法自动更新", "不另建副本，無法自動更新", "No automatic updates", "コピーを作らず、自動更新不可"],
    ["数据", "資料", "Data", "データ"],
    ["共用数据", "共用資料", "Shared data", "共有データ"],
    ["沿用现有登录和会话", "沿用現有登入和對話", "Keeps your login", "既存のログインを引き継ぐ"],
    ["独立数据", "獨立資料", "Separate data", "独立データ"],
    ["需重新登录，互不影响", "需重新登入，互不影響", "Needs a new login", "再ログインが必要、互いに影響なし"],
    ["取消", "取消", "Cancel", "キャンセル"],
    ["开启", "開啟", "Turn on", "有効にする"],

    // 状态和操作
    ["请先完全退出 Claude。需要更新时，先关闭开关恢复原版。首次启动时请允许访问钥匙串，否则无法继续加载。", "請先完全結束 Claude。需要更新時，先關閉開關恢復原版。首次啟動時請允許取用鑰匙圈，否則無法繼續載入。", "Quit Claude first, and turn this off when you want to update it. Allow keychain access on first launch, or loading stops.", "Claude を完全に終了してから操作してください。更新するときは、スイッチをオフにして元のアプリに戻します。初回起動時はキーチェーンへのアクセスを許可してください。許可しないと読み込みを続けられません。"],
    ["不能与原版同时运行。首次启动时请允许访问钥匙串，否则无法继续加载。", "不能與原版同時執行。首次啟動時請允許取用鑰匙圈，否則無法繼續載入。", "Cannot run alongside the original. Allow keychain access on first launch, or loading stops.", "元のアプリと同時には起動できません。初回起動時はキーチェーンへのアクセスを許可してください。許可しないと読み込みを続けられません。"],
    ["可以与原版同时运行。首次启动时请允许访问钥匙串，否则无法继续加载。", "可以與原版同時執行。首次啟動時請允許取用鑰匙圈，否則無法繼續載入。", "Can run alongside the original. Allow keychain access on first launch, or loading stops.", "元のアプリと同時に起動できます。初回起動時はキーチェーンへのアクセスを許可してください。許可しないと読み込みを続けられません。"],
    ["已检测到 Claude", "已偵測到 Claude", "Claude detected", "Claude を検出"],
    ["未检测到 Claude", "未偵測到 Claude", "Claude not found", "Claude 未検出"],
    ["Claude 异常", "Claude 異常", "Problem with Claude", "Claude に問題"],
    ["Claude 可能已损坏或被修改，请从官网重新安装。", "Claude 可能已損壞或遭修改，請從官網重新安裝。", "Claude may be damaged or modified. Reinstall it from the official site.", "Claude が破損または変更されている可能性があります。公式サイトから再インストールしてください。"],
    ["开启时可选择启动方式和数据。", "開啟時可選擇啟動方式和資料。", "Choose the app and data when turning this on.", "有効にすると、起動方法とデータを選べます。"],
    ["Claude 已更新，请关闭后重新开启。", "Claude 已更新，請關閉後重新開啟。", "Claude was updated. Turn this off and on again.", "Claude が更新されました。オフにしてから、もう一度有効にしてください。"],
    ["加载器有新版本，请关闭后重新开启。", "載入器有新版本，請關閉後重新開啟。", "A new loader is available. Turn this off and on again.", "ローダーの新しいバージョンがあります。オフにしてから、もう一度有効にしてください。"],
    ["请打开“Claude LiteLoader”使用插件。", "請打開「Claude LiteLoader」使用外掛。", "Open “Claude LiteLoader” to use plugins.", "プラグインを使うには「Claude LiteLoader」を開いてください。"],
    ["重启 Claude 后生效，关闭时恢复原版。", "重新啟動 Claude 後生效，關閉時恢復原版。", "Restart Claude to apply. Turn off to restore the original.", "Claude の再起動後に反映されます。無効にすると元のアプリに戻ります。"],
    ["未找到安装路径", "找不到安裝路徑", "Install location not found", "インストール先が見つかりません"],
    ["请先安装 Claude Desktop，再重新检查。", "請先安裝 Claude Desktop，再重新檢查。", "Install Claude Desktop, then check again.", "Claude Desktop をインストールしてから、再確認してください。"],
    ["请以管理员身份运行安装器。", "請以系統管理員身分執行安裝程式。", "Run this installer as administrator.", "インストーラーを管理者として実行してください。"],
    ["关闭时将从备份恢复原版。", "關閉時將從備份恢復原版。", "Turning this off restores the original from the backup.", "無効にするとバックアップから元のアプリに戻します。"],
    ["未找到原版备份，恢复可能失败。", "找不到原版備份，恢復可能失敗。", "No backup of the original was found, so restoring may fail.", "元のアプリのバックアップが見つからないため、復元に失敗する可能性があります。"],
    ["请先退出 Claude，开启时会自动备份原版。", "請先結束 Claude，開啟時會自動備份原版。", "Quit Claude first. The original is backed up automatically.", "先に Claude を終了してください。有効にすると元のアプリが自動でバックアップされます。"],
    ["未知安装模式", "未知的安裝模式", "Unknown install mode", "不明なインストールモード"],
    ["无法读取安装信息", "無法讀取安裝資訊", "Cannot read the installation", "インストール情報を読み取れません"],
    ["检查失败", "檢查失敗", "Check failed", "確認に失敗しました"],
    ["请查看日志后重新检查。", "請查看記錄後重新檢查。", "See the log, then check again.", "ログを確認してから、再確認してください。"],
    ["未检测到 Claude Desktop", "未偵測到 Claude Desktop", "Claude Desktop not found", "Claude Desktop が見つかりません"],
    ["Claude Desktop {0} 可能已损坏或被修改", "Claude Desktop {0} 可能已損壞或遭修改", "Claude Desktop {0} may be damaged or modified", "Claude Desktop {0} は破損または変更されている可能性があります"],
    ["已检测到 Claude Desktop {0}", "已偵測到 Claude Desktop {0}", "Found Claude Desktop {0}", "Claude Desktop {0} を検出しました"],
    ["Claude 注入已开启，{0}", "已開啟 Claude 注入，{0}", "Claude injection is on: {0}", "Claude インジェクションは有効です：{0}"],
    ["Claude 注入已开启", "已開啟 Claude 注入", "Claude injection is on", "Claude インジェクションは有効です"],
    ["检查失败，{0}", "檢查失敗，{0}", "Check failed: {0}", "確認に失敗しました：{0}"],
    ["处理中", "處理中", "Working", "処理中"],
    ["请勿关闭窗口。", "請勿關閉視窗。", "Do not close this window.", "ウィンドウを閉じないでください。"],
    ["正在读取安装信息…", "正在讀取安裝資訊…", "Reading the installation…", "インストール情報を読み取り中…"],
    ["开始开启 Claude 注入", "開始開啟 Claude 注入", "Turning on Claude injection", "Claude インジェクションを有効にしています"],
    ["开始关闭 Claude 注入", "開始關閉 Claude 注入", "Turning off Claude injection", "Claude インジェクションを無効にしています"],
    ["开始恢复原版", "開始恢復原版", "Restoring the original", "元のアプリに戻しています"],
    ["实际状态与预期不符，请检查日志。", "實際狀態與預期不符，請檢查記錄。", "The result is not as expected. Check the log.", "実際の状態が想定と異なります。ログを確認してください。"],
    ["开启 Claude 注入完成，请打开 {0}", "已開啟 Claude 注入，請打開 {0}", "Claude injection is on. Open {0}", "Claude インジェクションを有効にしました。{0} を開いてください"],
    ["开启 Claude 注入完成，请重启 Claude。", "已開啟 Claude 注入，請重新啟動 Claude。", "Claude injection is on. Restart Claude.", "Claude インジェクションを有効にしました。Claude を再起動してください。"],
    ["关闭 Claude 注入完成，副本已删除。", "已關閉 Claude 注入，副本已刪除。", "Claude injection is off. The copy was deleted.", "Claude インジェクションを無効にしました。コピーは削除されました。"],
    ["恢复原版完成，请重启 Claude。", "已恢復原版，請重新啟動 Claude。", "The original is restored. Restart Claude.", "元のアプリに戻しました。Claude を再起動してください。"],
    ["操作失败，{0}", "操作失敗，{0}", "Failed: {0}", "操作に失敗しました：{0}"],
    ["窗口尺寸调整失败，{0}", "視窗大小調整失敗，{0}", "Could not resize the window: {0}", "ウィンドウのサイズ変更に失敗しました：{0}"],
    ["窗口操作失败，{0}", "視窗操作失敗，{0}", "Window action failed: {0}", "ウィンドウ操作に失敗しました：{0}"],
    ["无法订阅日志，{0}", "無法接收記錄，{0}", "Cannot receive log messages: {0}", "ログを購読できません：{0}"],
    ["请从 LiteLoaderCC 安装器打开此页面。", "請從 LiteLoaderCC 安裝程式打開此頁面。", "Open this page from the LiteLoaderCC installer.", "このページは LiteLoaderCC インストーラーから開いてください。"],

    // 高级选项
    ["环境变量", "環境變數", "Environment", "環境変数"],
    ["自定义", "自訂", "Custom", "カスタム"],
    ["默认", "預設", "Default", "既定"],
    ["由 CLAUDE_PLUGIN_HOME 指定，需在系统中修改。", "由 CLAUDE_PLUGIN_HOME 指定，需在系統中修改。", "Set by CLAUDE_PLUGIN_HOME. Change it in your system.", "CLAUDE_PLUGIN_HOME で指定されています。変更するにはシステム側で設定してください。"],
    ["选择插件目录", "選擇外掛資料夾", "Choose the plugin folder", "プラグインフォルダを選択"],
    ["插件目录已改为 {0}", "外掛資料夾已改為 {0}", "Plugin folder changed to {0}", "プラグインフォルダを {0} に変更しました"],
    ["插件目录已恢复默认 {0}", "外掛資料夾已恢復預設 {0}", "Plugin folder reset to {0}", "プラグインフォルダを既定の {0} に戻しました"],
    ["重启 Claude 后生效，留空则不使用。", "重新啟動 Claude 後生效，留空則不使用。", "Restart to apply. Empty means off.", "Claude の再起動後に反映されます。空欄の場合は使用しません。"],
    ["注入后生效，留空则不使用。", "注入後生效，留空則不使用。", "Needs injection. Empty means off.", "インジェクション後に反映されます。空欄の場合は使用しません。"],
    ["Claude 的代理已设为 {0}，重启后生效。", "Claude 的代理已設為 {0}，重新啟動後生效。", "Claude proxy set to {0}. Restart Claude to apply.", "Claude のプロキシを {0} に設定しました。再起動後に反映されます。"],
    ["已关闭 Claude 的代理，重启后生效。", "已關閉 Claude 的代理，重新啟動後生效。", "Claude proxy turned off. Restart Claude to apply.", "Claude のプロキシを無効にしました。再起動後に反映されます。"],
    ["代理没有响应，请先启动代理软件，否则 Claude 无法联网。", "代理沒有回應，請先啟動代理軟體，否則 Claude 無法連網。", "The proxy is not responding. Start it first, or Claude will be offline.", "プロキシが応答しません。先にプロキシアプリを起動してください。起動しないと Claude はネットワークに接続できません。"],
    ["加载器有新版本，请关闭 Claude 注入后重新开启，代理才会生效。", "載入器有新版本，請關閉 Claude 注入後重新開啟，代理才會生效。", "The proxy needs the new loader. Turn Claude injection off and on again.", "プロキシを反映するには新しいローダーが必要です。Claude インジェクションをオフにしてから、もう一度有効にしてください。"],
    ["由管理员统一配置，无法在这里切换。", "由管理員統一設定，無法在這裡切換。", "Managed by your administrator.", "管理者によって一括設定されているため、ここでは切り替えられません。"],
    ["请先退出 Claude 再切换，两边的会话分开保存。", "請先結束 Claude 再切換，兩邊的對話分開儲存。", "Quit Claude first. Sessions are separate.", "切り替える前に Claude を終了してください。セッションはそれぞれ別に保存されます。"],
    ["使用三方前，请先在 Claude 中配置第三方推理。", "使用第三方前，請先在 Claude 中設定第三方推論。", "Set up third-party inference in Claude first.", "サードパーティを利用する前に、Claude でサードパーティ推論を設定してください。"],
    ["Claude 已切换为订阅模式，打开后生效。", "Claude 已切換為訂閱模式，打開後生效。", "Switched to subscription mode. Open Claude to apply.", "Claude をサブスクリプションモードに切り替えました。Claude を開くと反映されます。"],
    ["Claude 已切换为三方模式，打开后生效。", "Claude 已切換為第三方模式，打開後生效。", "Switched to third-party mode. Open Claude to apply.", "Claude をサードパーティモードに切り替えました。Claude を開くと反映されます。"],

    // Rust
    ["无法调整窗口", "無法調整視窗", "The window cannot be resized", "ウィンドウのサイズを変更できません"],
    ["无法执行 {0}，{1}", "無法執行 {0}，{1}", "Cannot run {0}: {1}", "{0} を実行できません：{1}"],
    ["{0} 执行失败，{1}", "{0} 執行失敗，{1}", "{0} failed: {1}", "{0} の実行に失敗しました：{1}"],
    ["{0} 执行失败", "{0} 執行失敗", "{0} failed", "{0} の実行に失敗しました"],
    ["app.asar 格式无法识别", "無法辨識 app.asar 格式", "Unrecognized app.asar format", "app.asar の形式を認識できません"],
    ["app.asar 文件头已损坏", "app.asar 檔案標頭已損壞", "The app.asar header is damaged", "app.asar のヘッダーが破損しています"],
    ["package.json 位置无效", "package.json 位置無效", "Invalid package.json position", "package.json の位置が無効です"],
    ["package.json 大小无效", "package.json 大小無效", "Invalid package.json size", "package.json のサイズが無効です"],
    ["Claude 的启动入口已变化，需要更新 LiteLoaderCC", "Claude 的啟動入口已變更，需要更新 LiteLoaderCC", "Claude starts differently now. LiteLoaderCC needs an update", "Claude の起動エントリが変更されました。LiteLoaderCC の更新が必要です"],
    ["package.json 没有足够空间写入加载器入口", "package.json 沒有足夠空間寫入載入器入口", "Not enough room in package.json for the loader entry", "package.json にローダーのエントリを書き込む十分な領域がありません"],
    ["Electron 配置位格式无法识别", "無法辨識 Electron 設定位元格式", "Unrecognized Electron fuse format", "Electron の fuse 形式を認識できません"],
    ["未找到 Electron 配置位", "找不到 Electron 設定位元", "Electron fuses not found", "Electron の fuse が見つかりません"],
    ["正在复制 Claude", "正在複製 Claude", "Copying Claude", "Claude をコピーしています"],
    ["正在写入插件加载器", "正在寫入外掛載入器", "Adding the plugin loader", "プラグインローダーを書き込んでいます"],
    ["正在重新签名", "正在重新簽章", "Signing again", "再署名しています"],
    ["Claude 的配置文件无法解析，{0}", "無法解析 Claude 的設定檔，{0}", "Cannot parse Claude's configuration: {0}", "Claude の設定ファイルを解析できません：{0}"],
    ["无法读取 Claude 的配置，{0}", "無法讀取 Claude 的設定，{0}", "Cannot read Claude's configuration: {0}", "Claude の設定を読み取れません：{0}"],
    ["无法保存 Claude 的配置，{0}", "無法儲存 Claude 的設定，{0}", "Cannot save Claude's configuration: {0}", "Claude の設定を保存できません：{0}"],
    ["Claude 的模式由管理员统一配置，无法在这里切换", "Claude 的模式由管理員統一設定，無法在這裡切換", "Claude's mode is managed by your administrator", "Claude のモードは管理者によって一括設定されているため、ここでは切り替えられません"],
    ["尚未在 Claude 中配置第三方推理", "尚未在 Claude 中設定第三方推論", "Third-party inference is not set up in Claude", "Claude でサードパーティ推論が設定されていません"],
    ["后台任务失败 {0}", "背景工作失敗 {0}", "Background task failed: {0}", "バックグラウンドタスクに失敗しました：{0}"],
    ["未找到 Claude Desktop", "找不到 Claude Desktop", "Claude Desktop not found", "Claude Desktop が見つかりません"],
    ["Claude 注入已经开启，请先关闭再更换启动方式", "已開啟 Claude 注入，請先關閉再更換啟動方式", "Claude injection is already on. Turn it off before changing how to start", "Claude インジェクションはすでに有効です。起動方法を変更する前に無効にしてください"],
    ["Claude 可能已损坏或被修改，请从官网重新安装", "Claude 可能已損壞或遭修改，請從官網重新安裝", "Claude may be damaged or modified. Reinstall it from the official site", "Claude が破損または変更されている可能性があります。公式サイトから再インストールしてください"],
    ["{0} 已存在且不是由本程序生成", "{0} 已存在且不是由本程式產生", "{0} already exists and was not created by this app", "{0} はすでに存在し、このアプリが作成したものではありません"],
    ["安装路径无效", "安裝路徑無效", "Invalid install location", "インストール先が無効です"],
    ["正在等待管理员授权", "正在等待系統管理員授權", "Waiting for administrator approval", "管理者の承認を待っています"],
    ["没有获得管理员授权，未做任何修改", "沒有取得系統管理員授權，未做任何修改", "Not approved by an administrator, nothing was changed", "管理者の承認が得られなかったため、何も変更していません"],
    ["无法运行 pkexec，{0}", "無法執行 pkexec，{0}", "Cannot run pkexec: {0}", "pkexec を実行できません：{0}"],
    ["正在备份原版并替换", "正在備份原版並替換", "Backing up and replacing the original", "元のアプリをバックアップして置き換えています"],
    ["正在删除副本", "正在刪除副本", "Deleting the copy", "コピーを削除しています"],
    ["正在恢复原版", "正在恢復原版", "Restoring the original app", "元のアプリに戻しています"],
    ["原版备份缺失或已损坏，请重新下载安装 Claude", "原版備份遺失或已損壞，請重新下載安裝 Claude", "The backup is missing or damaged. Download and reinstall Claude", "元のアプリのバックアップが見つからないか破損しています。Claude をダウンロードして再インストールしてください"],
    ["{0}；自动还原失败，原应用位于 {1}，{2}", "{0}；自動還原失敗，原應用程式位於 {1}，{2}", "{0}. Undoing the change also failed; the original app is at {1}: {2}", "{0}。自動復元にも失敗しました。元のアプリは {1} にあります：{2}"],
    ["没有修改应用的权限，请在“系统设置 › 隐私与安全性 › App 管理”中允许 LiteLoaderCC Installer", "沒有修改 App 的權限，請在「系統設定 › 隱私權與安全性 › App 管理」中允許 LiteLoaderCC Installer", "No permission to modify apps. Allow LiteLoaderCC Installer in System Settings › Privacy & Security › App Management", "アプリを変更する権限がありません。「システム設定 › プライバシーとセキュリティ › App 管理」で LiteLoaderCC Installer を許可してください"],
    ["文件操作失败，{0}", "檔案操作失敗，{0}", "File operation failed: {0}", "ファイル操作に失敗しました：{0}"],
    ["{0} 正在运行，请完全退出后再试", "{0} 正在執行，請完全結束後再試", "{0} is running. Quit it completely and try again", "{0} は実行中です。完全に終了してからもう一度お試しください"],
    ["{0} 的启动设置已损坏，{1}", "{0} 的啟動設定已損壞，{1}", "The launch settings in {0} are damaged: {1}", "{0} の起動設定が破損しています：{1}"],
    ["无法访问 {0}，{1}", "無法存取 {0}，{1}", "Cannot access {0}: {1}", "{0} にアクセスできません：{1}"],
    ["无法执行签名检查，{0}", "無法執行簽章檢查，{0}", "Cannot check the signature: {0}", "署名を確認できません：{0}"],
    ["无法读取 Claude Desktop 版本", "無法讀取 Claude Desktop 版本", "Cannot read the Claude Desktop version", "Claude Desktop のバージョンを読み取れません"],
    ["访达无法定位 Claude Desktop", "Finder 無法顯示 Claude Desktop", "Finder cannot show Claude Desktop", "Finder で Claude Desktop を表示できません"],
    ["正在检测 Claude Desktop", "正在偵測 Claude Desktop", "Looking for Claude Desktop", "Claude Desktop を検索しています"],
    ["已保存的插件目录无效，使用默认目录", "已儲存的外掛資料夾無效，使用預設資料夾", "The saved plugin folder is invalid. Using the default", "保存されたプラグインフォルダが無効なため、既定のフォルダを使用します"],
    ["目录名包含无法保存的字符", "資料夾名稱包含無法儲存的字元", "The folder name contains unsupported characters", "フォルダ名に保存できない文字が含まれています"],
    ["选中的是单个插件，请选择它的上一级目录", "選取的是單一外掛，請選擇它的上一層資料夾", "That is a single plugin. Choose the folder that contains it", "選択したのは単一のプラグインです。その親フォルダを選択してください"],
    ["已安装内置插件 {0} {1}", "已安裝內建外掛 {0} {1}", "Installed the built-in plugin {0} {1}", "組み込みプラグイン {0} {1} をインストールしました"],
    ["已更新内置插件 {0}，{1} → {2}", "已更新內建外掛 {0}，{1} → {2}", "Updated the built-in plugin {0}: {1} → {2}", "組み込みプラグイン {0} を更新しました：{1} → {2}"],
    ["未替换插件 {0}，已安装 {1}，安装器自带 {2}", "未替換外掛 {0}，已安裝 {1}，安裝程式內建 {2}", "Kept plugin {0}: {1} is installed, the installer has {2}", "プラグイン {0} は置き換えませんでした。インストール済みは {1}、インストーラー同梱は {2} です"],
    ["无法复制内置插件 {0}，{1}", "無法複製內建外掛 {0}，{1}", "Cannot copy the built-in plugin {0}: {1}", "組み込みプラグイン {0} をコピーできません：{1}"],
    ["无法复制内置插件，{0}", "無法複製內建外掛，{0}", "Cannot copy the built-in plugins: {0}", "組み込みプラグインをコピーできません：{0}"],
    ["无法创建插件目录，{0}", "無法建立外掛資料夾，{0}", "Cannot create the plugin folder: {0}", "プラグインフォルダを作成できません：{0}"],
    ["无法打开插件目录，{0}", "無法打開外掛資料夾，{0}", "Cannot open the plugin folder: {0}", "プラグインフォルダを開けません：{0}"],
    ["代理地址无效，可以填写端口，例如 2080", "代理位址無效，可以填寫連接埠，例如 2080", "Invalid proxy address. A port such as 2080 is enough", "プロキシのアドレスが無効です。2080 のようなポート番号も指定できます"],
    ["只支持 HTTP 代理，混合端口可以直接填写端口号", "只支援 HTTP 代理，混合連接埠可以直接填寫號碼", "Only HTTP proxies are supported. For a mixed port, enter just the number", "HTTP プロキシのみに対応しています。混合ポートはポート番号だけを入力してください"],
    ["不支持带用户名和密码的代理", "不支援帶使用者名稱和密碼的代理", "Proxies with a user name and password are not supported", "ユーザー名とパスワードを含むプロキシには対応していません"],
    ["已保存的代理无效，请重新设置", "已儲存的代理無效，請重新設定", "The saved proxy is invalid. Set it again", "保存されたプロキシが無効です。もう一度設定してください"],
    ["设置文件无法解析，{0}", "無法解析設定檔，{0}", "Cannot parse the settings file: {0}", "設定ファイルを解析できません：{0}"],
    ["无法读取设置，{0}", "無法讀取設定，{0}", "Cannot read the settings: {0}", "設定を読み取れません：{0}"],
    ["无法保存设置，{0}", "無法儲存設定，{0}", "Cannot save the settings: {0}", "設定を保存できません：{0}"],
    ["安装辅助脚本未生成状态文件", "安裝輔助指令碼未產生狀態檔", "The helper script produced no status file", "インストール補助スクリプトが状態ファイルを生成しませんでした"],
    ["读取状态文件失败: {0}", "讀取狀態檔失敗：{0}", "Cannot read the status file: {0}", "状態ファイルを読み取れません：{0}"],
    ["解析状态文件失败: {0}", "解析狀態檔失敗：{0}", "Cannot parse the status file: {0}", "状態ファイルを解析できません：{0}"],
    ["未找到安装辅助脚本: {0}", "找不到安裝輔助指令碼：{0}", "Helper script not found: {0}", "インストール補助スクリプトが見つかりません：{0}"],
    ["启动 PowerShell 失败: {0}", "啟動 PowerShell 失敗：{0}", "Cannot start PowerShell: {0}", "PowerShell を起動できません：{0}"],
    ["读取脚本错误输出失败: {0}", "讀取指令碼錯誤輸出失敗：{0}", "Cannot read the script's errors: {0}", "スクリプトのエラー出力を読み取れません：{0}"],
    ["读取脚本输出失败: {0}", "讀取指令碼輸出失敗：{0}", "Cannot read the script's output: {0}", "スクリプトの出力を読み取れません：{0}"],
    ["等待 PowerShell 退出失败: {0}", "等待 PowerShell 結束失敗：{0}", "Failed waiting for PowerShell: {0}", "PowerShell の終了待機に失敗しました：{0}"],

    ["无法读取 app.asar，{0}", "無法讀取 app.asar，{0}", "Cannot read app.asar: {0}", "app.asar を読み取れません：{0}"],
    ["正在用已安装的 Claude 生成 app.asar", "正在用已安裝的 Claude 產生 app.asar", "Building app.asar from the installed Claude", "インストール済みの Claude から app.asar を生成しています"],
    ["无法生成 app.asar，{0}", "無法產生 app.asar，{0}", "Cannot build app.asar: {0}", "app.asar を生成できません：{0}"],

    // PowerShell
    ["takeown 返回 {0}（{1}），继续尝试授权", "takeown 傳回 {0}（{1}），繼續嘗試授權", "takeown returned {0} ({1}); still trying to grant access", "takeown が {0}（{1}）を返しました。引き続きアクセス許可を試みます"],
    ["icacls 授权失败: {0} (exit {1})", "icacls 授權失敗：{0} (exit {1})", "icacls could not grant access: {0} (exit {1})", "icacls によるアクセス許可に失敗しました：{0}（終了コード {1}）"],
    ["已确认管理员可写: {0}", "已確認系統管理員可寫入：{0}", "Administrators can write: {0}", "管理者が書き込み可能であることを確認しました：{0}"],
    ["未在 claude.exe 中找到 Electron fuse 标记", "在 claude.exe 中找不到 Electron fuse 標記", "Electron fuse marker not found in claude.exe", "claude.exe に Electron fuse のマーカーが見つかりません"],
    ["fuse wire 版本异常: 0x{0}", "fuse wire 版本異常：0x{0}", "Unexpected fuse wire version: 0x{0}", "fuse wire のバージョンが異常です：0x{0}"],
    ["fuse wire 长度不足: {0}", "fuse wire 長度不足：{0}", "Fuse wire too short: {0}", "fuse wire の長さが不足しています：{0}"],
    ["配置位 EnableEmbeddedAsarIntegrityValidation 已是 Disabled (wire={0})", "設定位元 EnableEmbeddedAsarIntegrityValidation 已是 Disabled (wire={0})", "Fuse EnableEmbeddedAsarIntegrityValidation is already Disabled (wire={0})", "fuse EnableEmbeddedAsarIntegrityValidation はすでに Disabled です（wire={0}）"],
    ["配置位 EnableEmbeddedAsarIntegrityValidation: Enabled(1) -> Disabled(0)；OnlyLoadAppFromAsar 保持 {0}", "設定位元 EnableEmbeddedAsarIntegrityValidation: Enabled(1) -> Disabled(0)；OnlyLoadAppFromAsar 保持 {0}", "Fuse EnableEmbeddedAsarIntegrityValidation: Enabled(1) -> Disabled(0); OnlyLoadAppFromAsar stays {0}", "fuse EnableEmbeddedAsarIntegrityValidation: Enabled(1) -> Disabled(0)。OnlyLoadAppFromAsar は {0} のままです"],
    ["配置位状态异常: {0}", "設定位元狀態異常：{0}", "Unexpected fuse state: {0}", "fuse の状態が異常です：{0}"],
    ["OnlyLoadAppFromAsar 当前为 {0}，预期 1", "OnlyLoadAppFromAsar 目前為 {0}，預期 1", "OnlyLoadAppFromAsar is {0}, expected 1", "OnlyLoadAppFromAsar は現在 {0} です（期待値: 1）"],
    ["配置位无需改动", "設定位元無需變更", "Fuses need no change", "fuse の変更は不要です"],
    ["检查桌面 Claude 快捷方式", "檢查桌面 Claude 捷徑", "Checking Claude shortcuts on the desktop", "デスクトップの Claude ショートカットを確認しています"],
    ["桌面未发现 Claude 快捷方式，跳过检查", "桌面沒有 Claude 捷徑，略過檢查", "No Claude shortcut on the desktop, skipping", "デスクトップに Claude のショートカットがないため、確認をスキップします"],
    ["桌面快捷方式正常: {0}（启动标识: {1}）", "桌面捷徑正常：{0}（啟動識別碼：{1}）", "Desktop shortcut is fine: {0} (launch ID: {1})", "デスクトップのショートカットは正常です：{0}（起動 ID: {1}）"],
    ["执行别名", "執行別名", "execution alias", "実行エイリアス"],
    ["桌面快捷方式 {0} 指向 app\\claude.exe 且缺少 MSIX 应用标识，双击会崩溃，准备替换", "桌面捷徑 {0} 指向 app\\claude.exe 且缺少 MSIX 應用程式識別碼，按兩下會當機，準備替換", "Desktop shortcut {0} points to app\\claude.exe without the MSIX app ID and would crash; replacing it", "デスクトップのショートカット {0} は app\\claude.exe を指していますが MSIX アプリ ID がなく、ダブルクリックするとクラッシュするため、置き換えます"],
    ["未找到可用的开始菜单 Claude 快捷方式，无法自动修复桌面快捷方式", "找不到可用的開始功能表 Claude 捷徑，無法自動修復桌面捷徑", "No usable Claude shortcut in the Start menu, so the desktop shortcut cannot be repaired", "使用できる Claude のスタート メニューのショートカットが見つからないため、デスクトップのショートカットを自動修復できません"],
    ["快捷方式已替换但读取到的启动标识为 '{0}'，预期 '{1}'", "捷徑已替換，但讀取到的啟動識別碼為 '{0}'，預期 '{1}'", "The shortcut was replaced, but its launch ID is '{0}' instead of '{1}'", "ショートカットは置き換えましたが、読み取った起動 ID は「{0}」で、期待値は「{1}」です"],
    ["已替换桌面快捷方式 {0} 为带 MSIX 应用标识的正规快捷方式（标识: {1}；旧快捷方式已备份到 {2}）", "已將桌面捷徑 {0} 替換為帶 MSIX 應用程式識別碼的正規捷徑（識別碼：{1}；舊捷徑已備份到 {2}）", "Replaced desktop shortcut {0} with one that has the MSIX app ID (ID: {1}; old shortcut backed up to {2})", "デスクトップのショートカット {0} を、MSIX アプリ ID を持つ正規のショートカットに置き換えました（ID: {1}、元のショートカットは {2} にバックアップ済み）"],
    ["替换桌面快捷方式 {0} 失败: {1}", "替換桌面捷徑 {0} 失敗：{1}", "Cannot replace desktop shortcut {0}: {1}", "デスクトップのショートカット {0} を置き換えられませんでした：{1}"],
    ["桌面快捷方式 {0} 未发现直接启动风险，保留（target={1}, aumid={2}）", "桌面捷徑 {0} 未發現直接啟動風險，保留（target={1}, aumid={2}）", "Desktop shortcut {0} is safe and was kept (target={1}, aumid={2})", "デスクトップのショートカット {0} に直接起動のリスクはないため、そのままにします（target={1}, aumid={2}）"],
    ["无法创建用户插件目录: {0}", "無法建立使用者外掛資料夾：{0}", "Cannot create the user plugin folder: {0}", "ユーザーのプラグインフォルダを作成できません：{0}"],
    ["定位到 Claude {0}", "找到 Claude {0}", "Found Claude {0}", "Claude {0} を検出しました"],
    ["安装目录: {0}", "安裝資料夾：{0}", "Install folder: {0}", "インストール先：{0}"],
    ["找不到生成的 app.asar: {0}", "找不到產生的 app.asar：{0}", "The generated app.asar is missing: {0}", "生成された app.asar が見つかりません：{0}"],
    ["备份文件与原版不一致: {0}", "備份檔案與原版不一致：{0}", "The backup does not match the original: {0}", "バックアップファイルが元のアプリと一致しません：{0}"],
    ["首次运行：备份原版 claude.exe 与 app.asar", "首次執行：備份原版 claude.exe 與 app.asar", "First run: backing up the original claude.exe and app.asar", "初回実行：元の claude.exe と app.asar をバックアップしています"],
    ["原版备份完成: {0}", "原版備份完成：{0}", "Original backed up: {0}", "元のアプリのバックアップが完了しました：{0}"],
    ["已存在原版备份: {0}", "已有原版備份：{0}", "Backup already exists: {0}", "元のアプリのバックアップはすでにあります：{0}"],
    ["检查桌面快捷方式失败: {0}", "檢查桌面捷徑失敗：{0}", "Cannot check the desktop shortcuts: {0}", "デスクトップのショートカットの確認に失敗しました：{0}"],
    ["调整应用文件权限（取所有权并授予 Administrators 完全控制）", "調整應用程式檔案權限（取得擁有權並授予 Administrators 完全控制）", "Adjusting file permissions (taking ownership and granting Administrators full control)", "アプリファイルのアクセス許可を調整しています（所有権を取得し、Administrators にフル コントロールを付与）"],
    ["更新 claude.exe 的 Electron fuse 配置", "更新 claude.exe 的 Electron fuse 設定", "Updating the Electron fuses in claude.exe", "claude.exe の Electron fuse 設定を更新しています"],
    ["写入带加载器的 app.asar", "寫入帶載入器的 app.asar", "Writing the app.asar with the loader", "ローダーを含む app.asar を書き込んでいます"],
    ["已写入 {0} MB", "已寫入 {0} MB", "Wrote {0} MB", "{0} MB を書き込みました"],
    ["校验写入结果", "驗證寫入結果", "Verifying the result", "書き込み結果を検証しています"],
    ["写入后的 app.asar 校验失败", "寫入後的 app.asar 驗證失敗", "The written app.asar failed verification", "書き込んだ app.asar の検証に失敗しました"],
    ["SHA-256 匹配: {0}…", "SHA-256 相符：{0}…", "SHA-256 matches: {0}…", "SHA-256 が一致しました：{0}…"],
    ["注入完成，请重启 Claude 后生效（请通过开始菜单或正常快捷方式启动）", "注入完成，重新啟動 Claude 後生效（請從開始功能表或正常捷徑啟動）", "Done. Restart Claude to apply (use the Start menu or a regular shortcut)", "インジェクションが完了しました。Claude を再起動すると反映されます（スタート メニューまたは通常のショートカットから起動してください）"],
    ["缺少原始备份，无法恢复: {0}", "缺少原始備份，無法恢復：{0}", "The original backup is missing, cannot restore: {0}", "元のバックアップがないため復元できません：{0}"],
    ["使用原版备份: {0}", "使用原版備份：{0}", "Using the original backup: {0}", "元のアプリのバックアップを使用します：{0}"],
    ["当前已是原版状态，无需恢复", "目前已是原版狀態，無需恢復", "Already the original, nothing to restore", "すでに元の状態のため、復元は不要です"],
    ["从备份恢复 claude.exe", "從備份恢復 claude.exe", "Restoring claude.exe from the backup", "バックアップから claude.exe を復元しています"],
    ["已恢复 claude.exe ({0} MB)", "已恢復 claude.exe ({0} MB)", "Restored claude.exe ({0} MB)", "claude.exe を復元しました（{0} MB）"],
    ["从备份恢复 app.asar", "從備份恢復 app.asar", "Restoring app.asar from the backup", "バックアップから app.asar を復元しています"],
    ["已恢复 app.asar ({0} MB)", "已恢復 app.asar ({0} MB)", "Restored app.asar ({0} MB)", "app.asar を復元しました（{0} MB）"],
    ["校验恢复结果", "驗證恢復結果", "Verifying the restored files", "復元結果を検証しています"],
    ["恢复后的 claude.exe 哈希与备份不一致", "恢復後的 claude.exe 雜湊與備份不一致", "The restored claude.exe does not match the backup hash", "復元した claude.exe のハッシュがバックアップと一致しません"],
    ["恢复后的 app.asar 哈希与备份不一致", "恢復後的 app.asar 雜湊與備份不一致", "The restored app.asar does not match the backup hash", "復元した app.asar のハッシュがバックアップと一致しません"],
    ["已恢复原版文件，请重启 Claude 后生效", "已恢復原版檔案，重新啟動 Claude 後生效", "Original files restored. Restart Claude to apply", "元のファイルに戻しました。Claude を再起動すると反映されます"],
    ["管理员权限: OK", "系統管理員權限：OK", "Administrator rights: OK", "管理者権限：OK"],
    ["当前不是管理员权限，启用/关闭开关会失败", "目前沒有系統管理員權限，切換開關會失敗", "No administrator rights, so the switch will not work", "管理者権限がないため、スイッチのオン・オフに失敗します"],
    ["检测到 Claude {0}，当前状态: {1}", "偵測到 Claude {0}，目前狀態：{1}", "Found Claude {0}, current state: {1}", "Claude {0} を検出しました。現在の状態：{1}"],
    ["已注入", "已注入", "modified", "注入済み"],
    ["未注入", "未注入", "original", "未注入"],
    ["未检测到已安装的 Claude（Get-AppxPackage -Name Claude）", "未偵測到已安裝的 Claude（Get-AppxPackage -Name Claude）", "No installed Claude found (Get-AppxPackage -Name Claude)", "インストール済みの Claude が検出されません（Get-AppxPackage -Name Claude）"],
    ["需要管理员权限才能执行注入/恢复操作", "需要系統管理員權限才能執行注入或恢復", "Administrator rights are required to modify or restore Claude", "注入または復元操作には管理者権限が必要です"],
    ["操作失败: {0}", "操作失敗：{0}", "Failed: {0}", "操作に失敗しました：{0}"],
  ];

  const KEY = "liteloadercc.language";
  const LANGUAGES = ["zh-Hans", "zh-Hant", "en", "ja"];
  const HAN = /\p{Script=Han}/u;
  const table = new Map(MESSAGES.map(row => [row[0], row]));
  // 带占位符的原文，用来识别后端已经填好参数的整句；固定文字多的优先。
  const patterns = MESSAGES.filter(([key]) => /\{\d\}/.test(key))
    .map(([key]) => {
      const parts = key.split(/\{\d\}/);
      const escaped = parts.map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      return { key, fixed: parts.join("").length, regex: new RegExp("^" + escaped.join("([^]*?)") + "$") };
    })
    .sort((a, b) => b.fixed - a.fixed);

  let choice = "system";
  try {
    const saved = localStorage.getItem(KEY);
    if (LANGUAGES.includes(saved)) choice = saved;
  } catch {}

  function current() {
    if (choice !== "system") return choice;
    const [system = "en"] = navigator.languages;
    if (/^ja(?:-|$)/i.test(system)) return "ja";
    if (!/^zh\b/i.test(system)) return "en";
    return /hant|-(tw|hk|mo)\b/i.test(system) ? "zh-Hant" : "zh-Hans";
  }

  /** 参数可以是原文，也可以是 [原文, ...参数]。 */
  function t(message, ...args) {
    const text = String(message ?? "");
    const column = LANGUAGES.indexOf(current());
    const row = table.get(text);
    if (!row && !args.length && column && HAN.test(text)) {
      for (const { key, regex } of patterns) {
        const match = regex.exec(text);
        if (match) return t(key, ...match.slice(1));
      }
    }
    return (row ? row[column] : text).replace(/\{(\d)\}/g, (whole, i) =>
      i in args ? (Array.isArray(args[i]) ? t(...args[i]) : t(args[i])) : whole);
  }

  // 已显示的文案，切换语言时重新翻译；离开页面的元素在那时移除。
  const shown = new Map();

  function show(node, slot, message) {
    const slots = shown.get(node) ?? {};
    slots[slot] = message;
    shown.set(node, slots);
    paint(node, slot, message);
  }

  function paint(node, slot, message) {
    if (slot === "text") node.textContent = t(...message);
    else node.setAttribute(slot, t(...message));
  }

  function scan() {
    for (const element of document.querySelectorAll("body, body *")) {
      if (element.closest('[translate="no"]')) continue;
      for (const name of ["title", "aria-label", "placeholder"]) {
        const value = element.getAttribute(name);
        if (value && HAN.test(value)) show(element, name, [value]);
      }
      for (const node of element.childNodes) {
        const value = node.nodeType === Node.TEXT_NODE ? node.data.trim() : "";
        if (HAN.test(value)) show(node, "text", [value]);
      }
    }
  }

  function apply() {
    document.documentElement.lang = { "zh-Hans": "zh-CN", "zh-Hant": "zh-TW", en: "en", ja: "ja" }[current()];
    document.documentElement.style.setProperty("--empty-log", JSON.stringify(t("暂无日志")));
    for (const [node, slots] of shown) {
      if (!node.isConnected) shown.delete(node);
      else for (const [slot, message] of Object.entries(slots)) paint(node, slot, message);
    }
  }

  apply();
  document.addEventListener("DOMContentLoaded", scan, { once: true });
  addEventListener("languagechange", apply);

  return {
    t,
    set: (element, ...message) => show(element, "text", message),
    attr: (element, name, ...message) => show(element, name, message),
    get choice() { return choice; },
    choose(language) {
      choice = LANGUAGES.includes(language) ? language : "system";
      try {
        if (choice === "system") localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, choice);
      } catch {}
      apply();
    },
  };
})();
