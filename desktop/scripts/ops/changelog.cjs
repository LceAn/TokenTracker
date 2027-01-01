// The fork's release notes live in CHANGELOG.md, one section per release,
// newest first. This reads that file two ways: `check` is the gate (the
// structure the dashboard and the release page both depend on), and
// `release-body <version>` prints one section as the body of its GitHub
// Release, so the notes are written once.
//   node scripts/ops/changelog.cjs check
//   node scripts/ops/changelog.cjs versions
//   node scripts/ops/changelog.cjs released <version>
//   node scripts/ops/changelog.cjs release-body <version> [--allow-unreleased]
const fs = require('fs');
const path = require('path');

const DESKTOP = path.resolve(__dirname, '..', '..');
const CHANGELOG = path.join(DESKTOP, '..', 'CHANGELOG.md');
const FORK_VERSION = path.join(DESKTOP, 'FORK_VERSION');
const RELEASES = 'https://github.com/LceAn/DuneTally/releases/tag';

const UNRELEASED = '未发布';
const ENTRY_HEADING = /^## \[([^\]]+)\](?:\s+—\s+(\d{4}-\d{2}-\d{2}))?(?:\s+·\s+上游 (v\d+\.\d+\.\d+))?\s*$/;
const RELEASE_PAGE = /^发布页 \/ Release page: (https:\/\/\S+)\s*$/;
const CHANGES_HEADING = { zh: '### 这一版有什么', en: '### Changes in this release' };
const GROUPS = { zh: ['新增', '改进', '修复'], en: ['Added', 'Improved', 'Fixed'] };
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-fork\.(\d+))?$/;

const readChangelog = () => fs.readFileSync(CHANGELOG, 'utf8').replace(/\r\n/g, '\n');
const readForkVersion = () => {
  try { return fs.readFileSync(FORK_VERSION, 'utf8').trim(); } catch { return null; }
};

// Lines inside a fenced code block are not headings or dividers, whatever
// they start with. Returns, for each line, whether it is inside a fence.
function fenceStates(lines) {
  const states = [];
  let inside = false;
  for (const line of lines) {
    if (/^(```|~~~)/.test(line)) { states.push(true); inside = !inside; continue; }
    states.push(inside);
  }
  return states;
}

// Numeric comparison in the order the updater uses: three parts, then the
// fork revision of the fork's old numbering (absent sorts below 0).
function compareVersions(a, b) {
  const pa = VERSION.exec(String(a || ''));
  const pb = VERSION.exec(String(b || ''));
  if (!pa || !pb) return null;
  const parts = (m) => [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? -1 : Number(m[4])];
  const [aa, bb] = [parts(pa), parts(pb)];
  for (let i = 0; i < 4; i += 1) {
    if (aa[i] !== bb[i]) return aa[i] < bb[i] ? -1 : 1;
  }
  return 0;
}

// Every `## […]` heading starts an entry; what follows it up to the next
// such heading is the entry's body. The body is split on the line holding
// only `---` into the Chinese and the English half.
function parseChangelog(text) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const fenced = fenceStates(lines);
  const entries = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (fenced[index]) continue;
    const match = ENTRY_HEADING.exec(lines[index]);
    if (!match) continue;
    const last = entries.at(-1);
    if (last) last.end = index;
    entries.push({ version: match[1], date: match[2] || null, upstream: match[3] || null, start: index, end: lines.length });
  }
  for (const entry of entries) {
    const start = entry.start + 1;
    const body = lines.slice(start, entry.end);
    const page = body.map((line) => RELEASE_PAGE.exec(line)).find(Boolean);
    entry.releaseUrl = page ? page[1] : null;
    const isDivider = body.map((line, i) => !fenced[start + i] && /^---\s*$/.test(line));
    const divider = isDivider.indexOf(true);
    entry.divider = divider;
    entry.extraDividers = isDivider.filter(Boolean).length - (divider < 0 ? 0 : 1);
    entry.zh = (divider < 0 ? body : body.slice(0, divider)).filter((line) => !RELEASE_PAGE.test(line)).join('\n').trim();
    entry.en = divider < 0 ? '' : body.slice(divider + 1).join('\n').trim();
    entry.empty = !entry.zh && !entry.en;
  }
  return entries;
}

// The groups a half names (新增 / 改进 / 修复, or Added / Improved / Fixed),
// with how many list items sit under each.
function groupsOf(half, language) {
  const lines = half.split('\n');
  const fenced = fenceStates(lines);
  const groups = new Map();
  let current = null;
  for (let i = 0; i < lines.length; i += 1) {
    if (fenced[i]) continue;
    const heading = /^(#{3,6})\s+(.*?)\s*$/.exec(lines[i]);
    if (heading) {
      const name = heading[2];
      current = GROUPS[language].includes(name) ? name : null;
      if (current && !groups.has(current)) groups.set(current, 0);
      continue;
    }
    if (current && /^[-*]\s+\S/.test(lines[i])) groups.set(current, groups.get(current) + 1);
  }
  return groups;
}

// Everything the dashboard and the release page rely on, as a list of
// problems; empty means the file is in order.
function checkChangelog(text, { forkVersion } = {}) {
  const problems = [];
  const entries = parseChangelog(text);
  if (!entries.length) return ['CHANGELOG.md has no `## [version]` section'];
  if (entries[0].version !== UNRELEASED) {
    problems.push(`the first section should be \`## [${UNRELEASED}]\`, found \`## [${entries[0].version}]\``);
  }
  for (const [index, entry] of entries.entries()) {
    const at = `## [${entry.version}]`;
    if (entry.version === UNRELEASED) {
      if (index > 0) problems.push(`${at}: the unreleased section must stay at the top`);
      continue;
    }
    if (!VERSION.test(entry.version)) problems.push(`${at}: the version is not x.y.z or x.y.z-fork.N`);
    if (!entry.date) problems.push(`${at}: the heading has no date (— YYYY-MM-DD)`);
    if (!entry.upstream) problems.push(`${at}: the heading does not name the upstream version (· 上游 vX.Y.Z)`);
    if (entry.releaseUrl !== `${RELEASES}/v${entry.version}`) {
      problems.push(`${at}: the release page line should be \`${RELEASES}/v${entry.version}\``);
    }
    const previous = entries[index - 1];
    if (previous && previous.version !== UNRELEASED) {
      const order = compareVersions(previous.version, entry.version);
      if (order !== null && order <= 0) problems.push(`${at}: sections must go from newest to oldest, after [${previous.version}]`);
    }
    if (forkVersion && compareVersions(entry.version, forkVersion) > 0) {
      problems.push(`${at}: released, but desktop/FORK_VERSION is still ${forkVersion}`);
    }
  }
  for (const entry of entries) {
    if (entry.empty && entry.version === UNRELEASED) continue;
    const at = `## [${entry.version}]`;
    if (entry.divider < 0 || entry.extraDividers > 0) problems.push(`${at}: the Chinese and English halves need exactly one line holding only \`---\` between them`);
    for (const [language, half] of [['zh', entry.zh], ['en', entry.en]]) {
      if (!half.includes(CHANGES_HEADING[language])) {
        problems.push(`${at}: the ${language} half has no \`${CHANGES_HEADING[language]}\` heading`);
        continue;
      }
      const groups = groupsOf(half, language);
      if (![...groups.values()].some((count) => count > 0)) {
        problems.push(`${at}: the ${language} half lists nothing under ${GROUPS[language].join(' / ')}`);
      }
    }
    const zh = new Set([...groupsOf(entry.zh, 'zh')].filter(([, count]) => count > 0).map(([name]) => name));
    const en = new Set([...groupsOf(entry.en, 'en')].filter(([, count]) => count > 0).map(([name]) => name));
    const translated = [...zh].map((name) => ({ 新增: 'Added', 改进: 'Improved', 修复: 'Fixed' })[name]);
    if (translated.length !== en.size || translated.some((name) => !en.has(name))) {
      problems.push(`${at}: the Chinese and English halves name different groups (${[...zh].join('/') || '—'} vs ${[...en].join('/') || '—'})`);
    }
    if (/\{\{/.test(entry.zh + entry.en)) problems.push(`${at}: a {{placeholder}} is left in the notes`);
    if (/http:\/\//.test(entry.zh + entry.en)) problems.push(`${at}: a link uses http://`);
  }
  return problems;
}

// In the file the entry is an H2 and its sections sit under it as H3 and
// H4; on the release page the sections are the top level, so they move up
// one. Fenced code is left alone.
function promoteHeadings(text) {
  const lines = text.split('\n');
  const fenced = fenceStates(lines);
  return lines.map((line, index) => {
    if (fenced[index]) return line;
    if (/^####\s/.test(line)) return line.slice(1);
    if (/^###\s/.test(line)) return line.slice(1);
    return line;
  }).join('\n');
}

// Render 2.x notes with their original asset names. A desktop version no
// longer implies a matching server release or a server asset on that tag.
function duneDownloads(language) {
  const zh = language === 'zh';
  const downloads = [
    ['DuneTally-Setup.exe', 'Windows 安装程序', 'Windows installer'],
    ['DuneTally-win-x64.zip', 'Windows 便携版', 'Windows portable app'],
    ['DuneTally.dmg', 'macOS 通用版（{{DMG_MB}}）', 'macOS universal ({{DMG_MB}})'],
    ['DuneTally-linux-x86_64.AppImage', 'Linux 免安装版（{{APPIMAGE_MB}}）', 'Linux portable app ({{APPIMAGE_MB}})'],
    ['DuneTally-linux-x86_64.deb', 'Debian / Ubuntu（{{DEB_MB}}）', 'Debian / Ubuntu ({{DEB_MB}})'],
    ['DuneTally-linux-x86_64.rpm', 'Fedora / RHEL（{{RPM_MB}}）', 'Fedora / RHEL ({{RPM_MB}})'],
    ['SHA256SUMS', '文件校验值', 'File checksums'],
  ];
  const server = 'https://github.com/LceAn/DuneTally/tree/main/server';
  return [
    zh ? '## 下载' : '## Download',
    '',
    zh ? '| 文件 | 用途 |' : '| File | Use |',
    '| --- | --- |',
    ...downloads.map(row => '| `' + row[0] + '` | ' + row[zh ? 1 : 2] + ' |'),
    '',
    zh ? 'macOS 包采用临时签名。旧名称的兼容文件供 2.x 自动更新使用。'
      : 'The macOS build is ad-hoc signed. Assets with legacy names support automatic updates from 2.x.',
    '',
    zh ? '[DuneTally Server 另行发布](' + server + ')。' : '[DuneTally Server ships separately](' + server + ').',
  ].join('\n');
}

function downloadSection(version) {
  if (compareVersions(version, '3.0.0') >= 0) return duneDownloads('zh');
  return [
    '## 下载',
    '',
    '| 文件 | 用途 |',
    '| --- | --- |',
    '| `TokenTracker-Setup.exe` | Windows 安装包，不需要管理员权限 |',
    '| `TokenTracker-win-x64.zip` | Windows 便携版，解压即用 |',
    '| `TokenTrackerBar.dmg` | macOS 安装包（{{DMG_MB}}），Apple 芯片和 Intel 通用，拖进「应用程序」 |',
    '| `TokenTracker-linux-x86_64.AppImage` | Linux（{{APPIMAGE_MB}}），下载后 `chmod +x` 直接运行，自带依赖 |',
    '| `TokenTracker-linux-x86_64.deb` | Debian / Ubuntu（{{DEB_MB}}）：`sudo apt install ./TokenTracker-linux-x86_64.deb` |',
    '| `TokenTracker-linux-x86_64.rpm` | Fedora / RHEL（{{RPM_MB}}）：`sudo dnf install ./TokenTracker-linux-x86_64.rpm` |',
    `| \`TokenTracker-server-${version}.zip\` | 服务端安装包：建库脚本、后端函数和部署脚本，给自己部署实例的人 |`,
    '| `SHA256SUMS` | 上面所有文件的 SHA-256 |',
    '',
    '三个平台用的是同一份源码（本标签），都带着本分支的改动。',
    '',
    'macOS 版是临时签名的：第一次打开会被系统拦下，到「系统设置 → 隐私与安全性」里点「仍要打开」。',
  ].join('\n');
}

function downloadSectionEn(version) {
  if (compareVersions(version, '3.0.0') >= 0) return duneDownloads('en');
  return [
    '## Download',
    '',
    '| File | Use |',
    '| --- | --- |',
    '| `TokenTracker-Setup.exe` | Windows installer; it does not need administrator rights |',
    '| `TokenTracker-win-x64.zip` | Windows portable build: unpack and run |',
    '| `TokenTrackerBar.dmg` | macOS installer ({{DMG_MB}}), universal (Apple silicon and Intel); drag it to Applications |',
    '| `TokenTracker-linux-x86_64.AppImage` | Linux ({{APPIMAGE_MB}}); `chmod +x` and run, dependencies included |',
    '| `TokenTracker-linux-x86_64.deb` | Debian / Ubuntu ({{DEB_MB}}): `sudo apt install ./TokenTracker-linux-x86_64.deb` |',
    '| `TokenTracker-linux-x86_64.rpm` | Fedora / RHEL ({{RPM_MB}}): `sudo dnf install ./TokenTracker-linux-x86_64.rpm` |',
    `| \`TokenTracker-server-${version}.zip\` | The server side: schema installer, backend functions and deploy script, for anyone running an instance |`,
    '| `SHA256SUMS` | SHA-256 of all the files above |',
    '',
    'All three platforms are built from the same source (this tag) and carry the fork\'s additions.',
    '',
    'The macOS app is ad-hoc signed: macOS blocks the first launch, and "Open Anyway" under System Settings → Privacy & Security lets it through.',
  ].join('\n');
}

const THANKS = [
  '## 致谢与许可',
  '',
  '本分支基于 [TokenTracker](https://github.com/xiufengsun/TokenTracker) by [@xiufengsun](https://github.com/xiufengsun)。感谢原作者和所有上游贡献者。MIT License，上游的版权声明完整保留。',
].join('\n');
const THANKS_EN = [
  '## Thanks and license',
  '',
  'This fork is built on [TokenTracker](https://github.com/xiufengsun/TokenTracker) by [@xiufengsun](https://github.com/xiufengsun). Thanks to the original author and every upstream contributor. MIT License, with the upstream copyright notice preserved in full.',
].join('\n');

// The body of a section as a GitHub Release: the bilingual quotation, the
// version line, the Chinese half, the divider, the English half — each half
// ending in the download table (its sizes are filled in by whatever uploads
// the files) and the credit.
function releaseBody(entry, { version, upstream } = {}) {
  const name = version || entry.version;
  const dune = compareVersions(name, '3.0.0') >= 0;
  const base = upstream || entry.upstream;
  if (!base) throw new Error(`## [${entry.version}] does not name the upstream version`);
  if (entry.empty) throw new Error(`## [${entry.version}] is empty`);
  const lead = entry.version === UNRELEASED ? `**${name}**（未发布 / not released yet）` : `**${name}**`;
  return [
    '> **中英双语，中文在前，英文见分割线之后。**',
    '> **Bilingual post: Chinese first, English below the divider.**',
    '',
    dune ? 'DuneTally · 砂记 ' + lead : `${lead} 基于上游 ${base}。`,
    '',
    promoteHeadings(entry.zh),
    '',
    downloadSection(name),
    '',
    dune ? '基于 [@xiufengsun 的 TokenTracker](https://github.com/xiufengsun/TokenTracker) 二次开发，遵循 MIT 许可。' : THANKS,
    '',
    '---',
    '',
    dune ? 'DuneTally ' + lead : `${lead} is based on upstream ${base}.`,
    '',
    promoteHeadings(entry.en),
    '',
    downloadSectionEn(name),
    '',
    dune ? 'Based on [TokenTracker by @xiufengsun](https://github.com/xiufengsun/TokenTracker) under the MIT license.' : THANKS_EN,
    '',
  ].join('\n');
}

// The upstream version a build carries is the npm package's own number.
function readUpstreamVersion() {
  try { return `v${JSON.parse(fs.readFileSync(path.join(DESKTOP, 'package.json'), 'utf8')).version}`; } catch { return null; }
}

function findEntry(entries, version) {
  const wanted = String(version || '').replace(/^v/, '');
  return entries.find((entry) => entry.version === wanted) || null;
}

if (require.main === module) {
  const [command, argument] = process.argv.slice(2);
  const allowUnreleased = process.argv.includes('--allow-unreleased');
  try {
    if (command === 'check') {
      const problems = checkChangelog(readChangelog(), { forkVersion: readForkVersion() });
      if (problems.length) {
        for (const problem of problems) console.error(`CHANGELOG.md: ${problem}`);
        process.exitCode = 1;
      } else {
        console.log('CHANGELOG.md ok');
      }
    } else if (command === 'versions') {
      for (const entry of parseChangelog(readChangelog())) {
        console.log(`${entry.version}${entry.date ? `  ${entry.date}  ${entry.upstream}` : ''}`);
      }
    } else if (command === 'release-body') {
      const entry = findEntry(parseChangelog(readChangelog()), argument);
      if (!entry) throw new Error(`no section for ${argument || '(no version given)'}`);
      if (entry.version === UNRELEASED && !allowUnreleased) {
        throw new Error(`## [${UNRELEASED}] is not a release yet; pass --allow-unreleased to preview it`);
      }
      process.stdout.write(releaseBody(entry, entry.version === UNRELEASED
        ? { version: readForkVersion() || 'X.Y.Z', upstream: readUpstreamVersion() }
        : {}));
    } else if (command === 'released') {
      // The gate a release build runs: the version being built has to be a
      // dated section of the changelog by then, not the unreleased one.
      const entry = findEntry(parseChangelog(readChangelog()), argument);
      if (!entry || entry.version === UNRELEASED || !entry.date) {
        throw new Error(`no dated section for ${argument || '(no version given)'}: rename \`## [${UNRELEASED}]\` to \`## [${argument}] — <date> · 上游 <vX.Y.Z>\` and add its release page line before building`);
      }
      console.log(`CHANGELOG.md has ${entry.version} (${entry.date}, ${entry.upstream})`);
    } else {
      console.error('usage: changelog.cjs check | versions | released <version> | release-body <version> [--allow-unreleased]');
      process.exitCode = 2;
    }
  } catch (error) {
    console.error(`CHANGELOG.md: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { parseChangelog, checkChangelog, releaseBody, compareVersions, promoteHeadings, UNRELEASED, CHANGELOG };
