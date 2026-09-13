// OSS 凭据解析：优先环境变量，其次 bazi_web/oss-credentials.local.json（已被 .gitignore 忽略，不入库）。
// 切勿把 AK/SK 写回源码——GitHub 的 push protection 会直接拒绝推送。
const fs = require('node:fs')
const path = require('node:path')

module.exports = function ossCreds() {
  if (process.env.OSS_ACCESS_KEY_ID && process.env.OSS_ACCESS_KEY_SECRET) {
    return {
      accessKeyId: process.env.OSS_ACCESS_KEY_ID,
      accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
    }
  }
  const file = path.join(__dirname, '..', 'oss-credentials.local.json')
  if (!fs.existsSync(file)) {
    throw new Error(`缺少 OSS 凭据：请设置 OSS_ACCESS_KEY_ID / OSS_ACCESS_KEY_SECRET，或创建 ${file}`)
  }
  const creds = JSON.parse(fs.readFileSync(file, 'utf8'))
  return { accessKeyId: creds.accessKeyId, accessKeySecret: creds.accessKeySecret }
}
