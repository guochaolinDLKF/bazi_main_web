// 把 dist/ 上传到阿里云 OSS，并刷新 CDN 缓存。
// 用法：node scripts/upload-oss.js [--dry-run]
// 配置走环境变量（由 deploy-oss.bat 注入），缺省值 = 易德官网正式桶。
import OSS from 'ali-oss'
import { createHmac, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import ossCreds from './oss-creds.cjs'

const { accessKeyId: AK, accessKeySecret: SK } = ossCreds()
const bucket = process.env.OSS_BUCKET || 'ydzz-main-web'
const endpoint = process.env.OSS_ENDPOINT || 'oss-cn-shanghai.aliyuncs.com'
const prefix = (process.env.OSS_PREFIX || '').replace(/^\/+|\/+$/g, '')
const siteDomain = process.env.OSS_SITE_DOMAIN || ''
// 运行时配置按环境注入：mode 会拼进下载包路径 /package/{os}/official/{mode}/buildList.json，
// 正式环境必须是 Release，否则会给用户发调试包。
const envMode = process.env.OSS_MODE || ''
const envOptionUrl = process.env.OSS_OPTION_URL || ''
// 域名走 CDN 用 cdn.aliyuncs.com；若实际是全站加速 DCDN，改这两个环境变量即可：
//   OSS_CDN_ENDPOINT=https://dcdn.aliyuncs.com  OSS_CDN_VERSION=2018-01-15
//   OSS_CDN_REFRESH_ACTION=RefreshDcdnObjectCaches
const cdnEndpoint = process.env.OSS_CDN_ENDPOINT || 'https://cdn.aliyuncs.com'
const cdnVersion = process.env.OSS_CDN_VERSION || '2018-05-10'
const cdnRefreshAction = process.env.OSS_CDN_REFRESH_ACTION || 'RefreshObjectCaches'
const dryRun = process.argv.includes('--dry-run')

const DIST = 'dist'
if (!statSync(DIST, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`找不到 ${DIST}/，请先执行 npm run build`)
  process.exit(1)
}

// 产物里的运行时配置按环境改写（public/config/config.json 只是本地 npm run dev 的默认值）
const cfgFile = path.join(DIST, 'config', 'config.json')
if (envMode || envOptionUrl) {
  const cfg = JSON.parse(readFileSync(cfgFile, 'utf8'))
  if (envMode) cfg.mode = envMode
  if (envOptionUrl) cfg.optionUrl = envOptionUrl
  if (!dryRun) writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n', 'utf8')
  console.log(`${dryRun ? '[dry-run] 将要写入' : '已写入'} ${cfgFile}: mode=${cfg.mode} optionUrl=${cfg.optionUrl}\n`)
} else {
  console.log(`[提示] 未指定 OSS_MODE / OSS_OPTION_URL，沿用产物自带配置\n`)
}

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })

// html/json 是可变入口文件，禁止缓存；其余文件名带 hash，缓存一年
const cacheControl = (key) => (/\.(html|json)$/i.test(key) ? 'no-cache' : 'public, max-age=31536000')

const tasks = walk(DIST).map((file) => ({
  file,
  key: [prefix, path.relative(DIST, file).split(path.sep).join('/')].filter(Boolean).join('/'),
}))

if (dryRun) {
  for (const t of tasks) console.log(`[dry-run] ${t.key}  <- ${t.file}  (${cacheControl(t.key)})`)
  console.log(`\n共 ${tasks.length} 个文件（未上传）`)
  process.exit(0)
}

const client = new OSS({ endpoint, bucket, accessKeyId: AK, accessKeySecret: SK, secure: true })

let ok = 0
for (const { file, key } of tasks) {
  try {
    await client.put(key, file, { headers: { 'Cache-Control': cacheControl(key) } })
    console.log(`ok  ${key}`)
    ok++
  } catch (e) {
    console.error(`FAIL ${key}  ${e.message}`)
    process.exitCode = 1
  }
}
console.log(`\n上传完成 ${ok}/${tasks.length} -> https://${bucket}.${endpoint}`)

// ===== CDN 缓存刷新（阿里云 RPC 风格 V1 签名，与 AliyunOSSTools.RefreshCdnObjectCaches 同规则）=====

// 阿里云 POP 规则的 URL 编码：RFC3986，空格→%20，*→%2A，~ 保留
const pe = (v) =>
  [...Buffer.from(String(v), 'utf8')]
    .map((b) => {
      const c = String.fromCharCode(b)
      return /[A-Za-z0-9\-_.~]/.test(c) ? c : '%' + b.toString(16).toUpperCase().padStart(2, '0')
    })
    .join('')

function signedCdnUrl(action, actionParams) {
  const p = {
    Action: action,
    Format: 'JSON',
    Version: cdnVersion,
    AccessKeyId: AK,
    SignatureMethod: 'HMAC-SHA1',
    SignatureVersion: '1.0',
    SignatureNonce: randomUUID().replace(/-/g, ''),
    Timestamp: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    ...actionParams,
  }
  const canonical = Object.keys(p)
    .sort()
    .map((k) => `${pe(k)}=${pe(p[k])}`)
    .join('&')
  const signature = createHmac('sha1', SK + '&')
    .update(`GET&${pe('/')}&${pe(canonical)}`)
    .digest('base64')
  return `${cdnEndpoint}/?Signature=${pe(signature)}&${canonical}`
}

if (!siteDomain) {
  console.log('\n跳过 CDN 刷新（未设置 OSS_SITE_DOMAIN）')
} else if (process.exitCode) {
  console.log('\n有文件上传失败，跳过 CDN 刷新以免清掉可用缓存')
} else {
  try {
    // 目录刷新，根目录即全站（目录刷新包含子目录）；Force=true 无条件失效，不等 Last-Modified 比对
    const res = await fetch(
      signedCdnUrl(cdnRefreshAction, {
        ObjectPath: `https://${siteDomain}/`,
        ObjectType: 'Directory',
        Force: 'true',
      })
    )
    const body = await res.text()
    console.log(`\nCDN 刷新${res.ok ? '已提交' : '失败'}(HTTP ${res.status}): ${body}`)
  } catch (e) {
    console.log(`\nCDN 刷新异常：${e.message}`)
  }
}
