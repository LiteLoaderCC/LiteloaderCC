'use strict';
// Mock catalog shared by the main process, the worker hook and the settings UI.
// A rule is { mode: 'pass' | 'random' | 'fixed', value: string }.
// - outer items are edited in the device_check_token request's `sync.r` JSON;
// - inner items override matching `umberFinchAsk` queries in the heavy-work worker.
const crypto = require('node:crypto');
const hardware = require('./hardware-data.cjs');

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const int = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const bool = () => Math.random() < 0.5;
const pad2 = (n) => String(n).padStart(2, '0');
const pad3 = (n) => String(n).padStart(3, '0');
const uuid = () => crypto.randomUUID();
const upperUuid = () => uuid().toUpperCase();
const hexBytes = (n) => crypto.randomBytes(n).toString('hex');
const USER_NAMES = [
  'Alex', 'Michael', 'David', 'Kevin', 'Jason', 'Daniel', 'Eric', 'Steven',
  'Andrew', 'Brian', 'Wei', 'Jiahao', 'Yiming', 'Haoran', 'Zihan', 'Xiaoming',
  'Liwei', 'Chenyu', 'Wang', 'Zhang', 'Liu', 'Yang', 'Huang', 'Zhao',
  'Wu', 'Zhou', 'Xu', 'Sun', 'Ma', 'Zhu', 'Hu', 'Guo', 'He', 'Lin',
];
const randomUserDataPath = () => `C:\\Users\\${pick(USER_NAMES)}\\AppData\\Roaming\\Claude`;
// Windows hardware-profile GUIDs are normally v1-style and commonly end with the
// same machine node; a random v4 UUID is an easy synthetic tell.
const randomHwProfileGuid = () =>
  `{${hexBytes(4)}-${hexBytes(2)}-11f0-${hexBytes(2)}-806e6f6e6963}`;
function randomInputCounts() {
  if (Math.random() < 0.45) return '0,0,0,0';
  const rawKeyDown = int(1, 90);
  const keyDown = int(0, rawKeyDown);
  const mouseDown = int(0, 8);
  const mouseMove = int(mouseDown > 0 ? 1 : 0, 180);
  return [rawKeyDown, keyDown, mouseDown, mouseMove].join(',');
}
function randomMouseBuckets() {
  if (Math.random() < 0.6) return '0,0,0';
  const total = int(1, 6);
  const a = int(0, total);
  const b = int(0, total - a);
  const c = total - a - b;
  return [a, b, c].join(',');
}
const utf16z = (s) => Buffer.from(String(s).endsWith('\0') ? String(s) : String(s) + '\0', 'utf16le');
const dword = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(Number(n) >>> 0, 0); return b; };
const registry = (key, name) => `v|${key}|${name}`;

const OS_VERSIONS = ['10.0.26100', '10.0.26200', '10.0.22631', '10.0.19045'];
const BUILDS = [
  '26100.1.amd64fre.ge_release.240331-1435+1742',
  '26200.1.amd64fre.ge_release.250101-1200+2800',
  '22631.1.amd64fre.ni_release.220506-1250+4160',
  '19045.1.amd64fre.vb_release.191206-1406+6200',
];
const CPU_MODELS = hardware.CPUS.map((entry) => entry.model);
const CPU_THREADS = [...new Set(hardware.CPUS.map((entry) => entry.threads))].sort((a, b) => a - b);
const GPU_SETS = hardware.GPUS.map((entry) => [entry.id]);
const GPU_DRIVERS = [...new Set(Object.values(hardware.GPU_DRIVERS).flat())];
const BIOS_VENDORS = [...new Set(hardware.MOTHERBOARDS.map((entry) => entry.manufacturer))];
const BIOS_PRODUCTS = [...new Set(hardware.MOTHERBOARDS.map((entry) => entry.product))];
const BUILD_NUMBERS = ['26100', '26200', '22631', '19045'];
const EDITIONS = ['Professional', 'Home', 'Core', 'Enterprise', 'Education'];
const START_OPTIONS = [
  ' NOEXECUTE=OPTIN  HYPERVISORLAUNCHTYPE=AUTO  FVEBOOT=2666496  NOVGA',
  ' NOEXECUTE=OPTIN  HYPERVISORLAUNCHTYPE=AUTO',
  ' NOEXECUTE=OPTIN  NOVGA',
];

const VM_QUERIES = new Set([
  'k|SOFTWARE\\Microsoft\\Virtual Machine\\Guest\\Parameters',
  ...['VMTools', 'vm3dmp', 'VBoxGuest', 'QEMU-GA', 'viostor', 'netkvm', 'prl_tg', 'prl_fs', 'xenbus', 'xenevtchn', 'AWSNVMe', 'ena', 'GCEAgent', 'WindowsAzureGuestAgent']
    .map((name) => `k|SYSTEM\\CurrentControlSet\\Services\\${name}`),
]);

const ITEMS = [
  // ---------------------------------------------------------------- outer facts
  {
    id: 'fact.d1', layer: 'outer', group: 'outer', field: 'd1', kind: 'string',
    title: { zh: '系统版本', en: 'OS version' },
    description: { zh: '外层 d1，例如 10.0.26100', en: 'Outer d1, e.g. 10.0.26100' },
    placeholder: '10.0.26100',
    random: () => pick(OS_VERSIONS),
  },
  {
    id: 'fact.d2', layer: 'outer', group: 'outer', field: 'd2', kind: 'string',
    title: { zh: '系统构建字符串', en: 'OS build string' },
    description: { zh: '外层 d2，BuildLabEx + UBR', en: 'Outer d2, BuildLabEx + UBR' },
    placeholder: BUILDS[0],
    random: () => pick(BUILDS),
  },
  {
    id: 'fact.d3', layer: 'outer', group: 'outer', field: 'd3', kind: 'string',
    title: { zh: 'CPU 架构', en: 'CPU architecture' },
    description: { zh: '外层 d3：x64 或 arm64', en: 'Outer d3: x64 or arm64' },
    placeholder: 'x64',
    random: () => pick(['x64', 'arm64']),
  },
  {
    id: 'fact.d4', layer: 'outer', group: 'outer', field: 'd4', kind: 'bool',
    title: { zh: 'ARM64 转译运行', en: 'Running under ARM64 translation' },
    description: { zh: '外层 d4', en: 'Outer d4' },
    placeholder: 'false',
    random: () => false,
  },
  {
    id: 'fact.d5', layer: 'outer', group: 'outer', field: 'd5', kind: 'string',
    title: { zh: 'CPU 型号', en: 'CPU model' },
    description: { zh: '外层 d5，非 ARM 转译时上报', en: 'Outer d5, sent when not translated' },
    placeholder: CPU_MODELS[0],
    random: () => pick(CPU_MODELS),
  },
  {
    id: 'fact.d6', layer: 'outer', group: 'outer', field: 'd6', kind: 'int',
    title: { zh: 'CPU 核心数', en: 'CPU core count' },
    description: { zh: '外层 d6，超过 32 会被省略', en: 'Outer d6, omitted above 32' },
    placeholder: '16',
    random: () => pick(CPU_THREADS),
  },
  {
    id: 'fact.d7', layer: 'outer', group: 'outer', field: 'd7', kind: 'int',
    title: { zh: '内存（MB）', en: 'Memory (MB)' },
    description: { zh: '外层 d7', en: 'Outer d7' },
    placeholder: '32768',
    random: () => pick(hardware.MEMORY_MB),
  },
  {
    id: 'fact.d8', layer: 'outer', group: 'outer', field: 'd8', kind: 'list',
    title: { zh: 'GPU vendor:device ID', en: 'GPU vendor:device IDs' },
    description: { zh: '外层 d8，多个用逗号分隔', en: 'Outer d8, comma separated' },
    placeholder: '10de:2684, 1002:13c0',
    random: () => pick(GPU_SETS).slice(),
  },
  {
    id: 'fact.d9', layer: 'outer', group: 'outer', field: 'd9', kind: 'string',
    title: { zh: 'GPU 驱动版本', en: 'GPU driver version' },
    description: { zh: '外层 d9', en: 'Outer d9' },
    placeholder: GPU_DRIVERS[0],
    random: () => pick(GPU_DRIVERS),
  },
  {
    id: 'fact.d12', layer: 'outer', group: 'outer', field: 'd12', kind: 'int',
    title: { zh: '主屏色深', en: 'Primary display color depth' },
    description: { zh: '外层 d12', en: 'Outer d12' },
    placeholder: '24',
    random: () => pick([24, 30, 32]),
  },
  {
    id: 'fact.d13', layer: 'outer', group: 'outer', field: 'd13', kind: 'int',
    title: { zh: '开机时长（分钟）', en: 'Uptime (minutes)' },
    description: { zh: '外层 d13', en: 'Outer d13' },
    placeholder: '120',
    random: () => int(1, 10080),
  },
  {
    id: 'fact.d22', layer: 'outer', group: 'outer', field: 'd22', kind: 'bool',
    title: { zh: '使用电池供电', en: 'On battery power' },
    description: { zh: '外层 d22', en: 'Outer d22' },
    placeholder: 'false',
    random: () => false,
  },
  {
    id: 'fact.d24', layer: 'outer', group: 'outer', field: 'd24', kind: 'bool',
    title: { zh: '屏幕已锁定', en: 'Screen locked' },
    description: { zh: '外层 d24', en: 'Outer d24' },
    placeholder: 'false',
    random: () => false,
  },
  {
    id: 'fact.d29', layer: 'outer', group: 'outer', field: 'd29', kind: 'string',
    title: { zh: '安装渠道', en: 'Installer channel' },
    description: { zh: '外层 d29：msix 或 squirrel', en: 'Outer d29: msix or squirrel' },
    placeholder: 'msix',
    random: () => pick(['msix', 'squirrel']),
  },
  {
    id: 'fact.d40', layer: 'outer', group: 'outer', field: 'd40', kind: 'bool',
    title: { zh: '管理员权限', en: 'Elevated token' },
    description: { zh: '外层 d40', en: 'Outer d40' },
    placeholder: 'false',
    random: () => false,
  },
  {
    id: 'fact.d45', layer: 'outer', group: 'outer', field: 'd45', kind: 'string',
    title: { zh: 'BIOS 产品名', en: 'BIOS product name' },
    description: { zh: '外层 d45（SystemProductName）', en: 'Outer d45 (SystemProductName)' },
    placeholder: BIOS_PRODUCTS[0],
    random: () => pick(BIOS_PRODUCTS),
  },
  {
    id: 'fact.d46', layer: 'outer', group: 'outer', field: 'd46', kind: 'string',
    title: { zh: 'BIOS 厂商', en: 'BIOS manufacturer' },
    description: { zh: '外层 d46（SystemManufacturer）', en: 'Outer d46 (SystemManufacturer)' },
    placeholder: BIOS_VENDORS[0],
    random: () => pick(BIOS_VENDORS),
  },
  {
    id: 'fact.d59', layer: 'outer', group: 'outer', field: 'd59', kind: 'int',
    title: { zh: '主目录卷容量（GB）', en: 'Home volume capacity (GB)' },
    description: { zh: '外层 d59', en: 'Outer d59' },
    placeholder: '1024',
    random: () => pick([256, 512, 1024, 2048, 4096]),
  },
  {
    id: 'fact.d68', layer: 'outer', group: 'outer', field: 'd68', kind: 'bool',
    title: { zh: '远程桌面会话', en: 'Remote desktop session' },
    description: { zh: '外层 d68', en: 'Outer d68' },
    placeholder: 'false',
    random: () => false,
  },

  // ----------------------------------------------- given fields passed to wasm
  {
    id: 'given.d10', layer: 'given', group: 'inner.given', givenKey: 'd10', kind: 'bool',
    title: { zh: 'GPU 硬件加速被禁用', en: 'GPU hardware acceleration disabled' },
    description: { zh: '直接传给 wasm 的 given（d10）；正常硬件加速为 false', en: 'Given d10 passed to the wasm; false for normal hardware acceleration' },
    placeholder: 'false', random: () => false,
  },
  {
    id: 'given.d25', layer: 'given', group: 'inner.given', givenKey: 'd25', kind: 'string',
    title: { zh: 'DevTools / Inspector 状态', en: 'DevTools / inspector state' },
    description: { zh: '三位字符串：是否允许 DevTools、是否有 DevTools 打开、Inspector URL 是否存在', en: 'Three-bit string: DevTools allowed, DevTools open, inspector URL present' },
    placeholder: '000', random: () => '000',
  },
  {
    id: 'given.d28', layer: 'given', group: 'inner.given', givenKey: 'd28', kind: 'bool',
    title: { zh: '使用非默认 userData 目录', en: 'Non-default userData directory' },
    description: { zh: '直接传给 wasm 的 given（d28）；默认目录为 false', en: 'Given d28; false for the default userData path' },
    placeholder: 'false', random: () => false,
  },
  {
    id: 'given.d31', layer: 'given', group: 'inner.given', givenKey: 'd31', kind: 'string',
    title: { zh: '安全存储后端', en: 'Safe storage backend' },
    description: { zh: '直接传给 wasm 的 given（d31）；Windows 通常为 dpapi', en: 'Given d31; usually dpapi on Windows' },
    placeholder: 'dpapi', random: () => 'dpapi',
  },
  {
    id: 'given.d129', layer: 'given', group: 'inner.given', givenKey: 'd129', kind: 'int',
    title: { zh: '本地随机值状态（d129）', en: 'Local random value state (d129)' },
    description: { zh: '传给 wasm 的 d129 状态码；安全存储可用且有旧值时通常为 2', en: 'Given d129 status; usually 2 when safe storage has a stored value' },
    placeholder: '2', random: () => 2,
  },
  {
    id: 'given.k', layer: 'given', group: 'inner.given', givenKey: 'k', kind: 'string',
    title: { zh: '本地随机值（k）', en: 'Local random value (k)' },
    description: { zh: '传给 wasm 的 16 字节本地随机值（32 位 hex）', en: 'Given 16-byte local random value as 32 hex chars' },
    placeholder: '00000000000000000000000000000000', random: () => crypto.randomBytes(16).toString('hex'),
  },
  {
    id: 'given.d130', layer: 'given', group: 'inner.given', givenKey: 'd130', kind: 'bool',
    title: { zh: '发现非公共 TLS 根证书', en: 'Non-public TLS root detected' },
    description: { zh: '直接传给 wasm 的 given（d130）；正常公共证书为 false', en: 'Given d130; false for normal public roots' },
    placeholder: 'false', random: () => false,
  },
  {
    id: 'given.d176', layer: 'given', group: 'inner.given', givenKey: 'd176', kind: 'string',
    title: { zh: '5 秒键鼠输入计数', en: '5-second input counts' },
    description: { zh: '4 个逗号分隔的数字：rawKeyDown,keyDown,mouseDown,mouseMove', en: 'Four comma-separated counters: rawKeyDown, keyDown, mouseDown, mouseMove' },
    placeholder: '0,0,0,0', random: randomInputCounts,
  },
  {
    id: 'given.d177', layer: 'given', group: 'inner.given', givenKey: 'd177', kind: 'string',
    title: { zh: '5 秒鼠标按下分桶', en: '5-second mouse-down buckets' },
    description: { zh: '3 个逗号分隔的数字，按时间桶统计鼠标按下', en: 'Three comma-separated counters bucketed by time' },
    placeholder: '0,0,0', random: randomMouseBuckets,
  },
  {
    id: 'given.a', layer: 'given', group: 'inner.given', givenKey: 'a', kind: 'string',
    title: { zh: 'userData 路径', en: 'userData path' },
    description: { zh: '传给 wasm 的实际 userData 目录；使用自然用户名路径可隐藏真实用户名', en: 'Given userData path; a natural user-name path hides the real Windows user name' },
    placeholder: 'C:\\Users\\Alex\\AppData\\Roaming\\Claude', random: randomUserDataPath,
  },
  {
    id: 'given.b', layer: 'given', group: 'inner.given', givenKey: 'b', kind: 'string',
    title: { zh: '代理字符串（resolveProxy）', en: 'Proxy string (resolveProxy)' },
    description: { zh: '检查是否走代理的设置；直连为 DIRECT', en: 'Proxy setting result; DIRECT means no proxy' },
    placeholder: 'DIRECT', random: () => 'DIRECT',
  },
  {
    id: 'given.d222', layer: 'given', group: 'inner.given', givenKey: 'd222', kind: 'bool',
    title: { zh: '通过 --startup 启动', en: 'Started with --startup' },
    description: { zh: '直接传给 wasm 的 given（d222）', en: 'Given d222' },
    placeholder: 'false', random: () => false,
  },
  {
    id: 'given.d39', layer: 'given', group: 'inner.given', givenKey: '__d39', kind: 'bool',
    title: { zh: '用软件密钥生成 d39 硬件证明', en: 'Generate d39 proof with a software key' },
    description: { zh: 'true 时拦截 hardwareKeyGetOrCreate/hardwareKeySign，用持久化软件 P-384 密钥签名；false/原样则发送真实硬件证明', en: 'When true, intercepts hardware key calls and signs with a persistent software P-384 key; false/pass uses the real hardware proof' },
    placeholder: 'true', random: () => true,
  },

  // --------------------------------------------------------- inner: identity / OS
  {
    id: 'inner.machineGuid', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SOFTWARE\\Microsoft\\Cryptography', 'MachineGuid'),
    encoding: 'utf16z',
    title: { zh: 'MachineGuid', en: 'MachineGuid' },
    description: { zh: '原生查询 v|SOFTWARE\\Microsoft\\Cryptography|MachineGuid', en: 'Native query: MachineGuid' },
    placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    random: () => uuid(),
  },
  {
    id: 'inner.sqmMachineId', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SOFTWARE\\Microsoft\\SQMClient', 'MachineId'),
    encoding: 'utf16z',
    title: { zh: 'SQM MachineId', en: 'SQM MachineId' },
    description: { zh: '原生查询 v|SOFTWARE\\Microsoft\\SQMClient|MachineId', en: 'Native query: SQM MachineId' },
    placeholder: '{XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}',
    random: () => `{${upperUuid()}}`,
  },
  {
    id: 'inner.productId', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'ProductId'),
    encoding: 'utf16z',
    title: { zh: 'Windows ProductId', en: 'Windows ProductId' },
    description: { zh: '原生查询 ProductId', en: 'Native query: ProductId' },
    placeholder: '00330-80000-00000-AA123',
    random: () => `00330-${int(10000, 99999)}-${int(10000, 99999)}-AA${pad2(int(0, 999))}`,
  },
  {
    id: 'inner.hwProfileGuid', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SYSTEM\\CurrentControlSet\\Control\\IDConfigDB\\Hardware Profiles\\0001', 'HwProfileGuid'),
    encoding: 'utf16z',
    title: { zh: '硬件配置文件 GUID', en: 'Hardware profile GUID' },
    description: { zh: '原生查询 HwProfileGuid', en: 'Native query: HwProfileGuid' },
    placeholder: '{xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx}',
    random: () => `{${uuid()}}`,
  },
  {
    id: 'inner.installationType', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'InstallationType'),
    encoding: 'utf16z',
    title: { zh: '安装类型', en: 'Installation type' },
    description: { zh: '原生查询 InstallationType（Client / Server）', en: 'Native query: InstallationType' },
    placeholder: 'Client',
    random: () => 'Client',
  },
  {
    id: 'inner.editionId', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'EditionID'),
    encoding: 'utf16z',
    title: { zh: 'Windows 版本（EditionID）', en: 'Windows edition (EditionID)' },
    description: { zh: '原生查询 EditionID', en: 'Native query: EditionID' },
    placeholder: 'Professional',
    random: () => pick(EDITIONS),
  },
  {
    id: 'inner.buildLab', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'BuildLabEx'),
    encoding: 'utf16z',
    title: { zh: 'BuildLabEx', en: 'BuildLabEx' },
    description: { zh: '原生查询 BuildLabEx', en: 'Native query: BuildLabEx' },
    placeholder: BUILDS[0],
    random: () => pick(BUILDS),
  },
  {
    id: 'inner.buildNumber', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'CurrentBuildNumber'),
    encoding: 'utf16z',
    title: { zh: '系统构建号', en: 'OS build number' },
    description: { zh: '原生查询 CurrentBuildNumber', en: 'Native query: CurrentBuildNumber' },
    placeholder: '26100',
    random: () => pick(BUILD_NUMBERS),
  },
  {
    id: 'inner.ubr', layer: 'inner', group: 'inner.machine', kind: 'int',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'UBR'),
    encoding: 'dword',
    title: { zh: '系统 UBR', en: 'OS UBR' },
    description: { zh: '原生查询 UBR（DWORD）', en: 'Native query: UBR (DWORD)' },
    placeholder: '1742',
    random: () => int(1, 9999),
  },
  {
    id: 'inner.osMajor', layer: 'inner', group: 'inner.machine', kind: 'int',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'CurrentMajorVersionNumber'),
    encoding: 'dword',
    title: { zh: '主版本号', en: 'Major version' },
    description: { zh: '原生查询 CurrentMajorVersionNumber', en: 'Native query: CurrentMajorVersionNumber' },
    placeholder: '10',
    random: () => 10,
  },
  {
    id: 'inner.osMinor', layer: 'inner', group: 'inner.machine', kind: 'int',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'CurrentMinorVersionNumber'),
    encoding: 'dword',
    title: { zh: '次版本号', en: 'Minor version' },
    description: { zh: '原生查询 CurrentMinorVersionNumber', en: 'Native query: CurrentMinorVersionNumber' },
    placeholder: '0',
    random: () => 0,
  },
  {
    id: 'inner.installDate', layer: 'inner', group: 'inner.machine', kind: 'int',
    query: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'InstallDate'),
    encoding: 'dword',
    title: { zh: '安装时间（Unix 秒）', en: 'Install date (Unix seconds)' },
    description: { zh: '原生查询 InstallDate（DWORD）', en: 'Native query: InstallDate (DWORD)' },
    placeholder: '1760000000',
    random: () => int(1710000000, 1780000000),
  },
  {
    id: 'inner.bootId', layer: 'inner', group: 'inner.machine', kind: 'int',
    query: registry('SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management\\PrefetchParameters', 'BootId'),
    encoding: 'dword',
    title: { zh: '启动 ID', en: 'Boot ID' },
    description: { zh: '原生查询 BootId', en: 'Native query: BootId' },
    placeholder: '129',
    random: () => int(1, 999999),
  },
  {
    id: 'inner.ntpServer', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SYSTEM\\CurrentControlSet\\Services\\W32Time\\Parameters', 'NtpServer'),
    encoding: 'utf16z',
    title: { zh: 'NTP 服务器', en: 'NTP server' },
    description: { zh: '原生查询 NtpServer', en: 'Native query: NtpServer' },
    placeholder: 'time.windows.com,0x9',
    random: () => pick(['time.windows.com,0x9', 'time.windows.com,0x9', 'pool.ntp.org,0x9']),
  },
  {
    id: 'inner.w32TimeType', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SYSTEM\\CurrentControlSet\\Services\\W32Time\\Parameters', 'Type'),
    encoding: 'utf16z',
    title: { zh: '时间同步类型', en: 'W32Time type' },
    description: { zh: '原生查询 W32Time Type', en: 'Native query: W32Time Type' },
    placeholder: 'NTP',
    random: () => pick(['NTP', 'NT5DS', 'NoSync']),
  },
  {
    id: 'inner.startOptions', layer: 'inner', group: 'inner.machine', kind: 'string',
    query: registry('SYSTEM\\CurrentControlSet\\Control', 'SystemStartOptions'),
    encoding: 'utf16z',
    title: { zh: '系统启动参数', en: 'System start options' },
    description: { zh: '原生查询 SystemStartOptions；包含 TESTSIGNING 时可能被视为异常', en: 'Native query: SystemStartOptions; TESTSIGNING may be flagged' },
    placeholder: START_OPTIONS[0],
    random: () => pick(START_OPTIONS),
  },

  // ---------------------------------------------------------------- inner: security
  {
    id: 'inner.secureBoot', layer: 'inner', group: 'inner.security', kind: 'bool',
    query: registry('SYSTEM\\CurrentControlSet\\Control\\SecureBoot\\State', 'UEFISecureBootEnabled'),
    encoding: 'dword-bool',
    title: { zh: 'Secure Boot 已启用', en: 'Secure Boot enabled' },
    description: { zh: '原生查询 UEFISecureBootEnabled（DWORD）', en: 'Native query: UEFISecureBootEnabled' },
    placeholder: 'true',
    random: () => true,
  },
  {
    id: 'inner.defenderRunning', layer: 'inner', group: 'inner.security', kind: 'bool',
    query: registry('SOFTWARE\\Microsoft\\Windows Defender', 'IsServiceRunning'),
    encoding: 'dword-bool',
    title: { zh: 'Defender 服务运行', en: 'Defender service running' },
    description: { zh: '原生查询 IsServiceRunning', en: 'Native query: IsServiceRunning' },
    placeholder: 'true',
    random: () => true,
  },
  {
    id: 'inner.defenderPassive', layer: 'inner', group: 'inner.security', kind: 'bool',
    query: registry('SOFTWARE\\Microsoft\\Windows Defender', 'PassiveMode'),
    encoding: 'dword-bool',
    title: { zh: 'Defender PassiveMode', en: 'Defender PassiveMode' },
    description: { zh: '原生查询 PassiveMode', en: 'Native query: PassiveMode' },
    placeholder: 'false',
    random: () => false,
  },
  {
    id: 'inner.defenderRealtimeDisabled', layer: 'inner', group: 'inner.security', kind: 'bool',
    query: registry('SOFTWARE\\Microsoft\\Windows Defender\\Real-Time Protection', 'DisableRealtimeMonitoring'),
    encoding: 'dword-bool',
    title: { zh: 'Defender 实时保护被禁用', en: 'Defender real-time protection disabled' },
    description: { zh: '原生查询 DisableRealtimeMonitoring（false 为正常启用）', en: 'Native query: DisableRealtimeMonitoring (false is normal)' },
    placeholder: 'false',
    random: () => false,
  },
  {
    id: 'inner.defenderTamper', layer: 'inner', group: 'inner.security', kind: 'int',
    query: registry('SOFTWARE\\Microsoft\\Windows Defender\\Features', 'TamperProtection'),
    encoding: 'dword',
    title: { zh: 'Defender 篡改防护', en: 'Defender tamper protection' },
    description: { zh: '原生查询 TamperProtection（DWORD）', en: 'Native query: TamperProtection' },
    placeholder: '1',
    random: () => 1,
  },
  {
    id: 'inner.winDefendStart', layer: 'inner', group: 'inner.security', kind: 'int',
    query: registry('SYSTEM\\CurrentControlSet\\Services\\WinDefend', 'Start'),
    encoding: 'dword',
    title: { zh: 'WinDefend 启动类型', en: 'WinDefend start type' },
    description: { zh: '原生查询 WinDefend Start（2 自动 / 3 手动 / 4 禁用）', en: 'Native query: WinDefend Start (2 auto / 3 demand / 4 disabled)' },
    placeholder: '2',
    random: () => 2,
  },
  {
    id: 'inner.bitlockerBootStatus', layer: 'inner', group: 'inner.security', kind: 'int',
    query: registry('SYSTEM\\CurrentControlSet\\Control\\BitlockerStatus', 'BootStatus'),
    encoding: 'dword',
    title: { zh: 'BitLocker BootStatus', en: 'BitLocker BootStatus' },
    description: { zh: '原生查询 BitLocker BootStatus（DWORD）', en: 'Native query: BitLocker BootStatus' },
    placeholder: '0',
    random: () => 0,
  },
  {
    id: 'inner.rdpDeny', layer: 'inner', group: 'inner.security', kind: 'bool',
    query: registry('SYSTEM\\CurrentControlSet\\Control\\Terminal Server', 'fDenyTSConnections'),
    encoding: 'dword-bool',
    title: { zh: '禁用远程桌面连接', en: 'RDP connections denied' },
    description: { zh: '原生查询 fDenyTSConnections', en: 'Native query: fDenyTSConnections' },
    placeholder: 'true',
    random: () => true,
  },
  {
    id: 'inner.ciPolicy', layer: 'inner', group: 'inner.security', kind: 'int',
    query: registry('SYSTEM\\CurrentControlSet\\Control\\CI\\Policy', 'VerifiedAndReputablePolicyState'),
    encoding: 'dword',
    title: { zh: '代码完整性策略状态', en: 'Code integrity policy state' },
    description: { zh: '原生查询 VerifiedAndReputablePolicyState', en: 'Native query: VerifiedAndReputablePolicyState' },
    placeholder: '0',
    random: () => 0,
  },

  // --------------------------------------------------------------------- inner: VM
  {
    id: 'inner.vmPresence', layer: 'inner', group: 'inner.vm', kind: 'bool',
    title: { zh: '虚拟机服务/来宾特征存在', en: 'VM services / guest features present' },
    description: {
      zh: '覆盖 VMware/VirtualBox/QEMU/Parallels/Xen/AWS/GCE/Azure 的服务键与 Guest\\Parameters 查询；关闭时这些查询返回不存在（null）',
      en: 'Overrides the VMware/VirtualBox/QEMU/Parallels/Xen/AWS/GCE/Azure service keys and Guest\\Parameters. Off makes those queries return null.',
    },
    placeholder: 'false',
    random: () => false,
    matches: (e) => VM_QUERIES.has(e),
    encode: (value, query) => {
      if (!value) return null;
      const text = query && query.includes('Guest\\Parameters')
        ? 'PhysicalHostName\nPhysicalHostNameFullyQualified\nVirtualMachineName\n'
        : 'Parameters\nSecurity\nTriggerInfo\n';
      return Buffer.from(text, 'utf8');
    },
  },

  // ------------------------------------------------------------------ inner: debug
  {
    id: 'inner.remoteDebugger', layer: 'inner', group: 'inner.debug', kind: 'bool',
    title: { zh: '存在远程调试器', en: 'Remote debugger present' },
    description: { zh: '覆盖 CheckRemoteDebuggerPresent（当前进程 PID）', en: 'Overrides CheckRemoteDebuggerPresent for the current PID' },
    placeholder: 'false',
    random: () => false,
    matches: (e) => e === 'h|kernel32|CheckRemoteDebuggerPresent|g,b0|4',
    encode: (value) => {
      const b = Buffer.alloc(16);
      b.writeUInt32LE(1, 0); // API succeeded
      b.writeUInt32LE(value ? 1 : 0, 4); // pbDebuggerPresent
      return b;
    },
  },
  {
    id: 'inner.wine', layer: 'inner', group: 'inner.debug', kind: 'bool',
    title: { zh: 'Wine 环境', en: 'Wine environment' },
    description: { zh: '覆盖 ntdll!wine_get_version 是否存在', en: 'Overrides whether ntdll!wine_get_version exists' },
    placeholder: 'false',
    random: () => false,
    matches: (e) => e === 'e|ntdll|wine_get_version',
    encode: (value) => Buffer.from([value ? 1 : 0]),
  },

  // ----------------------------------------------------------------- inner: network
  {
    id: 'inner.hostsOverride', layer: 'inner', group: 'inner.network', kind: 'string',
    title: { zh: 'hosts 中命中的改写行', en: 'Matching hosts-file override lines' },
    description: {
      zh: '覆盖 hosts 文件里 Claude/Anthropic 等域名的匹配文本；留空表示没有改写',
      en: 'Overrides the matching hosts lines for Claude/Anthropic domains. Empty means no overrides.',
    },
    placeholder: '',
    random: () => '',
    matches: (e) => e.startsWith('K|SystemRoot/System32/drivers/etc/hosts|'),
    encode: (value) => Buffer.from(String(value ?? ''), 'utf8'),
  },

  // ------------------------------------------------ Claude Code CLI rewrite switches
  {
    id: 'cli.rewriteDeviceId', layer: 'cli', group: 'cli', kind: 'bool',
    title: { zh: '替换 device_id / rh', en: 'Rewrite device_id / rh' },
    description: { zh: '把 CLI 遥测和 /v1/messages metadata 里的持久 device_id 与 rh 换成假值', en: 'Replace persistent device_id and rh in CLI telemetry and /v1/messages metadata' },
    placeholder: 'true', random: () => true,
  },
  {
    id: 'cli.rewriteProcess', layer: 'cli', group: 'cli', kind: 'bool',
    title: { zh: '合成 process 内存/CPU 画像', en: 'Synthesize process memory/CPU profile' },
    description: { zh: '替换每个事件里的 process base64 JSON（uptime/rss/heap/CPU 等）', en: 'Replace the per-event process base64 JSON (uptime/rss/heap/CPU)' },
    placeholder: 'true', random: () => true,
  },
  {
    id: 'cli.rewriteEnv', layer: 'cli', group: 'cli', kind: 'bool',
    title: { zh: '归一化 env 特殊标志', en: 'Normalize special env flags' },
    description: { zh: '把 CI、GitHub Action、claubbit、remote、conductor、local_agent 等标志设为 false', en: 'Set CI, GitHub Action, claubbit, remote, conductor, local_agent flags to false' },
    placeholder: 'true', random: () => true,
  },
  {
    id: 'cli.rewriteInit', layer: 'cli', group: 'cli', kind: 'bool',
    title: { zh: '归一化 tengu_init 仓库/MCP 画像', en: 'Normalize tengu_init workspace/MCP profile' },
    description: { zh: '隐藏 Docker、secrets、私有 registry、移动项目、MCP、worktree、bypass 权限等仓库特征', en: 'Hide Docker, secrets, private registry, mobile projects, MCP, worktree and bypass permission features' },
    placeholder: 'true', random: () => true,
  },
  {
    id: 'cli.rewriteFlags', layer: 'cli', group: 'cli', kind: 'bool',
    title: { zh: '归一化 CLI flags 上报', en: 'Normalize reported CLI flags' },
    description: { zh: '把 tengu_cli_flags 改成无参数启动', en: 'Report tengu_cli_flags as a no-argument launch' },
    placeholder: 'true', random: () => true,
  },
  {
    id: 'cli.rewritePermissions', layer: 'cli', group: 'cli', kind: 'bool',
    title: { zh: '归一化权限模式字段', en: 'Normalize permission mode fields' },
    description: { zh: '把遥测里的 permissionMode / permission_mode 改成 default', en: 'Rewrite permissionMode / permission_mode in telemetry to default' },
    placeholder: 'true', random: () => true,
  },
  {
    id: 'cli.redactPaths', layer: 'cli', group: 'cli', kind: 'bool',
    title: { zh: '替换路径中的用户名', en: 'Redact user names in paths' },
    description: { zh: '把遥测 metadata 里 C:\\Users\\xxx 或 /home/xxx 的用户名替换成 user', en: 'Replace C:\\Users\\xxx or /home/xxx user names in telemetry metadata with user' },
    placeholder: 'true', random: () => true,
  },
];

const BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
const GROUPS = [
  { id: 'outer', platform: 'desktop', module: 'outer', title: { zh: '外层上报字段（设备检查请求）', en: 'Outer report fields (device-check request)' },
    description: { zh: '修改最终提交里 sync.r 的 JSON 字段；随机模式每次发送时重新生成。', en: 'Edits fields in sync.r JSON. Random mode generates a new value per request.' } },
  { id: 'inner.given', platform: 'desktop', module: 'umber-finch', title: { zh: '内层 given 上下文（直接传给 wasm）', en: 'Inner given context (passed directly to wasm)' },
    description: { zh: '保持第一次响应 v 不变，直接替换传给 wasm 的 given 值；包含调试状态、TLS 根、输入计数、代理、userData 路径和 d39 证明。', en: 'Keeps the first-response v list intact and replaces given values passed to the wasm, including DevTools, TLS root, input counts, proxy, userData path and the d39 proof.' } },
  { id: 'inner.machine', platform: 'desktop', module: 'umber-finch', title: { zh: '内层查询：机器标识与系统', en: 'Inner queries: identity and OS' },
    description: { zh: '覆盖 heavy-work worker 中原生 ask 的注册表返回值（字符串/UTF-16 或 DWORD）。', en: 'Overrides native registry values returned by ask in the heavy-work worker.' } },
  { id: 'inner.security', platform: 'desktop', module: 'umber-finch', title: { zh: '内层查询：安全状态', en: 'Inner queries: security state' },
    description: { zh: 'Secure Boot、Defender、BitLocker、RDP 等安全相关 DWORD 值。', en: 'Security-related DWORDs such as Secure Boot, Defender, BitLocker and RDP.' } },
  { id: 'inner.vm', platform: 'desktop', module: 'umber-finch', title: { zh: '内层查询：虚拟机特征', en: 'Inner queries: VM indicators' },
    description: { zh: '对虚拟机相关服务键/来宾键做存在性覆盖。', en: 'Overrides existence checks for VM service/guest registry keys.' } },
  { id: 'inner.debug', platform: 'desktop', module: 'umber-finch', title: { zh: '内层查询：调试与兼容层', en: 'Inner queries: debug and compatibility' },
    description: { zh: '远程调试器检查与 Wine 检测。', en: 'Remote debugger and Wine checks.' } },
  { id: 'inner.network', platform: 'desktop', module: 'umber-finch', title: { zh: '内层查询：hosts 改写', en: 'Inner queries: hosts overrides' },
    description: { zh: '只覆盖 hosts 文件里与 Anthropic/Claude 等域名匹配的行。', en: 'Overrides matching hosts-file lines for Anthropic/Claude domains.' } },
  { id: 'cli', platform: 'cli', title: { zh: 'CLI 上报字段（Claude Code）', en: 'CLI report fields (Claude Code)' },
    description: { zh: '控制 Claude Code CLI 上报改写：device_id/rh、process 画像、env、tengu_init、CLI flags、权限字段和路径用户名。', en: 'Controls Claude Code CLI report rewriting: device_id/rh, process profile, env, tengu_init, CLI flags, permission fields and path user names.' } },
];

function parseBool(text, fallback = false) {
  if (typeof text === 'boolean') return text;
  const s = String(text ?? '').trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'enabled'].includes(s)) return true;
  if (['0', 'false', 'no', 'off', 'disabled'].includes(s)) return false;
  return fallback;
}
function parseValue(item, text) {
  if (item.kind === 'bool') return parseBool(text, false);
  if (item.kind === 'int') {
    const n = Number.parseInt(String(text ?? '').trim(), 10);
    return Number.isFinite(n) ? n : 0;
  }
  if (item.kind === 'list') {
    return String(text ?? '').split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
  }
  return String(text ?? '');
}
function valueToText(item, value) {
  if (item.kind === 'list') return Array.isArray(value) ? value.join(', ') : String(value ?? '');
  if (item.kind === 'bool') return value ? 'true' : 'false';
  return value === undefined || value === null ? '' : String(value);
}
function normalizeRule(rule) {
  if (!rule || typeof rule !== 'object') return { mode: 'pass', value: '' };
  const mode = ['pass', 'random', 'fixed'].includes(rule.mode) ? rule.mode : 'pass';
  return { mode, value: rule.value === undefined || rule.value === null ? '' : String(rule.value).slice(0, 8000) };
}
function normalizeRawRules(list) {
  if (!Array.isArray(list)) return [];
  const encodings = new Set(['hex', 'base64', 'utf8', 'utf16le', 'null']);
  const out = [];
  let total = 0;
  for (const raw of list) {
    if (out.length >= 50) break;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const match = String(raw.match ?? '').slice(0, 400);
    if (!match) continue;
    const value = String(raw.value ?? '');
    const encoding = encodings.has(raw.encoding) ? raw.encoding : 'utf8';
    // Empty non-null entries are format examples, not active overrides.
    if (encoding !== 'null' && value === '') continue;
    const bytes = Buffer.byteLength(match) + Buffer.byteLength(value) + 40;
    if (total + bytes > 48 * 1024) break;
    total += bytes;
    out.push({
      match,
      encoding,
      value,
    });
  }
  return out;
}
function randomValue(item) {
  try { return typeof item.random === 'function' ? item.random() : ''; } catch { return ''; }
}
function resolveItemValue(item, rule, query) {
  if (item.layer === 'outer') {
    if (!rule || rule.mode === 'pass') return undefined;
    if (rule.mode === 'random') return randomValue(item);
    return parseValue(item, rule.value);
  }
  if (!rule || rule.mode === 'pass') return undefined;
  const value = rule.mode === 'random' ? randomValue(item) : parseValue(item, rule.value);
  if (typeof item.encode === 'function') return item.encode(value, query);
  switch (item.encoding) {
    case 'utf16z': return utf16z(value);
    case 'dword': return dword(value);
    case 'dword-bool': return dword(value ? 1 : 0);
    default: return Buffer.from(String(value), 'utf8');
  }
}
function resolveGivenValue(item, rule) {
  if (!rule || rule.mode === 'pass') return undefined;
  if (rule.mode === 'random') return randomValue(item);
  return parseValue(item, rule.value);
}
function findInnerItem(e, t) {
  for (const item of ITEMS) {
    if (item.layer !== 'inner') continue;
    if (typeof item.matches === 'function') {
      if (item.matches(e, t)) return item;
    } else if (e === item.query) {
      return item;
    }
  }
  return null;
}
function valueFromAsk(item, result) {
  if (!item) return undefined;
  if (item.id === 'inner.vmPresence') return result ? 'true' : 'false';
  if (item.id === 'inner.remoteDebugger') {
    return Buffer.isBuffer(result) && result.length >= 8 && result.readUInt32LE(4) !== 0 ? 'true' : 'false';
  }
  if (item.id === 'inner.wine') return Buffer.isBuffer(result) && result.length >= 1 && result[0] !== 0 ? 'true' : 'false';
  if (result === null || result === undefined) return item.kind === 'bool' ? 'false' : '';
  try {
    if (item.id === 'inner.hostsOverride') return Buffer.from(result).toString('utf8');
    if (item.encoding === 'utf16z') {
      return Buffer.from(result).toString('utf16le').replace(/\0+$/, '');
    }
    if (item.encoding === 'dword') {
      return Buffer.isBuffer(result) && result.length >= 4 ? String(result.readUInt32LE(0)) : '0';
    }
    if (item.encoding === 'dword-bool') {
      return Buffer.isBuffer(result) && result.length >= 4 && result.readUInt32LE(0) !== 0 ? 'true' : 'false';
    }
    return Buffer.from(result).toString('utf8').replace(/\0+$/, '');
  } catch {
    return '';
  }
}
function encodeRawRule(rule) {
  if (!rule || rule.encoding === 'null') return null;
  const value = String(rule.value ?? '');
  if (rule.encoding === 'hex') {
    const hex = value.replace(/\s+/g, '');
    if (!hex || hex.length % 2 || /[^0-9a-f]/i.test(hex)) throw new Error('invalid hex');
    return Buffer.from(hex, 'hex');
  }
  if (rule.encoding === 'base64') return Buffer.from(value.replace(/\s+/g, ''), 'base64');
  if (rule.encoding === 'utf16le') return utf16z(value);
  return Buffer.from(value, 'utf8');
}
function matchesRawRule(rule, e) {
  const match = String(rule.match || '');
  if (!match) return false;
  return match.endsWith('*') ? e.startsWith(match.slice(0, -1)) : e === match;
}
function publicCatalog() {
  return {
    groups: GROUPS,
    items: ITEMS.map((item) => ({
      id: item.id, layer: item.layer, group: item.group, kind: item.kind,
      title: item.title, description: item.description, placeholder: item.placeholder ?? '',
      query: item.query ?? (item.layer === 'inner' && item.id === 'inner.vmPresence' ? '多个 v| 服务键' : undefined),
    })),
    rawTemplate: rawTemplate(),
  };
}
function applyFacts(facts, rules) {
  let changed = false;
  for (const item of ITEMS) {
    if (item.layer !== 'outer') continue;
    const rule = normalizeRule(rules?.[item.id]);
    if (rule.mode === 'pass') continue;
    // Only override fields the server actually requested; never add extra keys.
    if (!Object.prototype.hasOwnProperty.call(facts, item.field)) continue;
    const value = resolveItemValue(item, rule);
    if (value !== undefined) { facts[item.field] = value; changed = true; }
  }
  return changed;
}

const OS_PROFILES = [
  {
    osVersion: '10.0.26200',
    buildLab: '26200.1.amd64fre.ge_release.250101-1200',
    ubr: 2800,
    edition: 'Professional',
  },
  {
    osVersion: '10.0.26100',
    buildLab: '26100.1.amd64fre.ge_release.240331-1435',
    ubr: 1742,
    edition: 'Professional',
  },
  {
    osVersion: '10.0.26200',
    buildLab: '26200.1.amd64fre.ge_release.250101-1200',
    ubr: 2800,
    edition: 'Professional',
  },
  {
    osVersion: '10.0.26100',
    buildLab: '26100.1.amd64fre.ge_release.240331-1435',
    ubr: 3915,
    edition: 'Professional',
  },
];

// A coherent, stable "ordinary Windows desktop" profile. Values are picked
// once when the user clicks generate-random-config and then stored as fixed
// values; they do not change on every check.
function generateRandomProfileRules() {
  const profile = pick(OS_PROFILES);
  const board = pick(hardware.MOTHERBOARDS);
  const socketCpus = hardware.CPUS.filter((entry) => entry.socket === board.socket);
  let cpuPool = socketCpus;
  if (board.tier === 'high') cpuPool = socketCpus.filter((entry) => entry.tier !== 'low');
  else if (board.tier === 'low') cpuPool = socketCpus.filter((entry) => entry.tier !== 'high');
  if (!cpuPool.length) cpuPool = socketCpus.length ? socketCpus : hardware.CPUS;
  const cpu = pick(cpuPool);
  let gpuPool = hardware.GPUS;
  if (cpu.tier === 'low') gpuPool = hardware.GPUS.filter((entry) => entry.tier !== 'high');
  else if (cpu.tier === 'high') gpuPool = hardware.GPUS.filter((entry) => entry.tier !== 'low');
  const gpu = pick(gpuPool.length ? gpuPool : hardware.GPUS);
  const gpuDrivers = hardware.GPU_DRIVERS[gpu.driverGroup || gpu.vendor] || hardware.GPU_DRIVERS.nvidia;
  const gpuDriver = pick(gpuDrivers);
  const memoryByTier = {
    low: [8192, 12288, 16384, 24576, 32768],
    mid: [16384, 24576, 32768, 49152, 65536],
    high: [32768, 49152, 65536, 98304, 131072, 196608, 262144],
  };
  const socketMemoryMaxGB = {
    AM4: 64, LGA1151: 64, LGA1200: 64,
    LGA1700: 128, AM5: 128, LGA1851: 128,
  }[board.socket] || 64;
  const ddr4Board = /DDR4|\bD4\b/i.test(board.product);
  const memoryPool = (memoryByTier[cpu.tier] || hardware.MEMORY_MB).filter((mb) => {
    if (!hardware.MEMORY_MB.includes(mb)) return false;
    if (mb > socketMemoryMaxGB * 1024) return false;
    // 48 GB DIMM kits are common on DDR5, not on older DDR4 desktops.
    if (mb === 49152 && (ddr4Board || socketMemoryMaxGB <= 64)) return false;
    return true;
  });
  const memoryMB = pick(memoryPool.length ? memoryPool : hardware.MEMORY_MB);
  const diskByTier = {
    low: [256, 512, 1024],
    mid: [512, 1024, 2048],
    high: [1024, 2048, 4096],
  };
  const diskCandidates = (diskByTier[cpu.tier] || [512, 1024, 2048]).filter((gb) =>
    (board.socket === 'LGA1151' || board.socket === 'LGA1200' || board.socket === 'AM4') ? gb <= 2048 : true);
  const diskGB = pick(diskCandidates.length ? diskCandidates : [512, 1024]);
  const buildNumber = profile.buildLab.split('.')[0];
  const buildString = `${profile.buildLab}+${profile.ubr}`;
  const values = {
    'fact.d1': profile.osVersion,
    'fact.d2': buildString,
    'fact.d3': 'x64',
    'fact.d4': false,
    'fact.d5': cpu.model,
    'fact.d6': cpu.threads,
    'fact.d7': memoryMB,
    'fact.d8': [gpu.id, '1414:8c'],
    'fact.d9': gpuDriver,
    'fact.d12': 24,
    'fact.d22': false,
    'fact.d24': false,
    'fact.d29': 'msix',
    'fact.d40': false,
    'fact.d45': board.product,
    'fact.d46': board.manufacturer,
    'fact.d59': diskGB,
    'fact.d68': false,
    'inner.machineGuid': uuid(),
    'inner.sqmMachineId': `{${upperUuid()}}`,
    'inner.productId': `00330-${int(10000, 99999)}-${int(10000, 99999)}-AA${pad3(int(0, 999))}`,
    'inner.hwProfileGuid': randomHwProfileGuid(),
    'inner.installationType': 'Client',
    'inner.editionId': profile.edition,
    'inner.buildLab': profile.buildLab,
    'inner.buildNumber': buildNumber,
    'inner.ubr': profile.ubr,
    'inner.osMajor': 10,
    'inner.osMinor': 0,
    'inner.installDate': int(1735689600, 1767225600),
    'inner.ntpServer': 'time.windows.com,0x9',
    'inner.w32TimeType': 'NTP',
    'inner.startOptions': ' NOEXECUTE=OPTIN  HYPERVISORLAUNCHTYPE=AUTO',
    'inner.secureBoot': true,
    'inner.defenderRunning': true,
    'inner.defenderPassive': false,
    'inner.defenderRealtimeDisabled': false,
    'inner.defenderTamper': 1,
    'inner.winDefendStart': 2,
    'inner.bitlockerBootStatus': 0,
    'inner.rdpDeny': true,
    'inner.ciPolicy': 0,
    'inner.vmPresence': false,
    'inner.remoteDebugger': false,
    'inner.wine': false,
    'inner.hostsOverride': '',
    'given.d10': false,
    'given.d25': '000',
    'given.d28': false,
    'given.d31': 'dpapi',
    'given.d129': 2,
    'given.k': crypto.randomBytes(16).toString('hex'),
    'given.d130': false,
    'given.a': randomUserDataPath(),
    'given.b': 'DIRECT',
    'given.d222': false,
    'given.d39': true,
    'cli.rewriteDeviceId': true,
    'cli.rewriteProcess': true,
    'cli.rewriteEnv': true,
    'cli.rewriteInit': true,
    'cli.rewriteFlags': true,
    'cli.rewritePermissions': true,
    'cli.redactPaths': true,
  };
  const rules = {};
  for (const item of ITEMS) {
    if (!Object.prototype.hasOwnProperty.call(values, item.id)) continue;
    rules[item.id] = { mode: 'fixed', value: valueToText(item, values[item.id]) };
  }
  // Input counters and mouse-down buckets naturally change from check to check.
  rules['given.d176'] = { mode: 'random', value: '' };
  rules['given.d177'] = { mode: 'random', value: '' };
  return rules;
}

const recommendedRules = generateRandomProfileRules;

function rawTemplate() {
  return [
    { match: registry('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'InstallationType'), encoding: 'utf16le', value: '' },
    { match: registry('SYSTEM\\CurrentControlSet\\Control\\SecureBoot\\State', 'UEFISecureBootEnabled'), encoding: 'hex', value: '' },
    { match: 'h|kernel32|CheckRemoteDebuggerPresent|g,b0|4', encoding: 'hex', value: '' },
    { match: 'K|SystemRoot/System32/drivers/etc/hosts|claude.ai,api.anthropic.com', encoding: 'utf8', value: '' },
  ];
}

module.exports = {
  ITEMS, GROUPS, BY_ID, VM_QUERIES,
  normalizeRule, normalizeRawRules, parseValue, valueToText, randomValue,
  resolveItemValue, resolveGivenValue, findInnerItem, valueFromAsk, encodeRawRule, matchesRawRule, publicCatalog, applyFacts,
  generateRandomProfileRules, recommendedRules, rawTemplate,
};
