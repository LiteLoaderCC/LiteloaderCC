// 检查所有简体文案都有繁体、英文和日文翻译，且没有多余条目。用法：node installer/check-i18n.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = import.meta.dirname;
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const HAN = /\p{Script=Han}/u;
const storage = { getItem: () => null, setItem() {}, removeItem() {} };
const context = { navigator: { languages: ["zh-TW"] }, localStorage: storage, addEventListener() {},
  document: { documentElement: { style: { setProperty() {} } }, addEventListener() {} } };
const source = read("ui/i18n.js");
const { i18n, rows } = vm.runInNewContext(
  source.replace("const table =", "globalThis.rows = MESSAGES; const table =") + "\n({ i18n, rows })", context);

const used = new Map();
const add = (text, file) => { if (HAN.test(text)) used.set(text, file); };
const number = (text, placeholder) => { let i = 0; return text.replace(placeholder, () => `{${i++}}`); };

for (const file of ["ui/main.js", "ui/appearance.js"]) {
  const code = read(file).replace(/^\s*\/\/.*$|console\.\w+\(.*$/gm, "");
  for (const [, text] of code.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) add(text, file);
}
const html = read("ui/index.html").replace(/<(\w+)[^>]*translate="no"[^>]*>[^<]*<\/\1>/g, "");
for (const [, text] of html.matchAll(/>([^<]+)</g)) add(text.trim(), "ui/index.html");
for (const [, text] of html.matchAll(/(?:title|aria-label|placeholder)="([^"]*)"/g)) add(text, "ui/index.html");
for (const name of fs.readdirSync(path.join(root, "src-tauri/src"))) {
  const code = read("src-tauri/src/" + name).split(/#\[cfg\(test\)\]\s*mod /)[0].replace(/\br"[^"]*"/g, "").replace(/^\s*\/\/.*$/gm, "");
  for (const [, text] of code.matchAll(/"((?:[^"\\]|\\.)*)"/g)) add(number(text, /\{\w*\}/g), name);
}
const script = read("src-tauri/resources/liteloadercc-installer.ps1").replace(/<#[^]*?#>|^\s*#.*$/gm, "");
for (const [, a, b] of script.matchAll(/"([^"\n]*)"|'([^'\n]*)'/g)) add(number(a ?? b, /\{\d(?::\w+)?\}/g), "ps1");
add("暂无日志", "i18n.js");

const problems = [];
const keys = rows.map(row => row[0]);
for (const [text, file] of used) if (!keys.includes(text)) problems.push(`缺少翻译（${file}）：${text}`);
for (const [i, row] of rows.entries()) {
  if (keys.indexOf(row[0]) !== i) problems.push("重复：" + row[0]);
  if (!used.has(row[0])) problems.push("未使用：" + row[0]);
  if (row.length !== 4 || row.some(text => !text)) problems.push("不完整：" + row[0]);
  if (HAN.test(row[2])) problems.push("英文含中文：" + row[2]);
  const holes = text => (text.match(/\{\d\}/g) ?? []).sort().join();
  if (row.some(text => holes(text) !== holes(row[0]))) problems.push("占位符不一致：" + row[0]);
}

// 后端填好参数的整句也要能识别，包括嵌套的错误。
const expect = (language, message, result) => {
  i18n.choose(language);
  const actual = i18n.t(...message);
  if (actual !== result) problems.push(`${message} → ${actual}，应为 ${result}`);
};
expect("en", ["Claude 正在运行，请完全退出后再试"], "Claude is running. Quit it completely and try again");
expect("en", ["操作失败，{0}", "无法保存设置，disk full"], "Failed: Cannot save the settings: disk full");
expect("en", ["检测到 Claude 1.2，当前状态: 已注入"], "Found Claude 1.2, current state: modified");
expect("en", ["Claude 注入已开启，{0}", ["{0} · {1}", "独立副本", "共用数据"]], "Claude injection is on: Separate copy · Shared data");
expect("zh-Hant", ["/bin/ps 执行失败"], "/bin/ps 執行失敗");
expect("ja", ["Claude 正在运行，请完全退出后再试"], "Claude は実行中です。完全に終了してからもう一度お試しください");
expect("ja", ["操作失败，{0}", "无法保存设置，disk full"], "操作に失敗しました：設定を保存できません：disk full");
expect("ja", ["Claude 注入已开启，{0}", ["{0} · {1}", "独立副本", "共用数据"]], "Claude インジェクションは有効です：独立コピー · 共有データ");
expect("system", ["高级"], "進階");
expect("zh-Hans", ["无法访问 /a，b"], "无法访问 /a，b");
context.navigator.languages = ["ja-JP"];
expect("system", ["高级"], "詳細設定");

console.log(problems.join("\n") || `翻译完整，共 ${rows.length} 条`);
process.exitCode = problems.length ? 1 : 0;
