// 配置 dev.ydzz.cc 的 /game/* 条件源站
// 用法：node scripts/cdn-game-origin.cjs <snapshot|rule|origin|status>
// 凭据与 upload-oss.js 同一账号
const { createHmac, randomUUID } = require('node:crypto')
const fs = require('node:fs')
const { accessKeyId: AK, accessKeySecret: SK } = require('./oss-creds.cjs')()
// 用 OSS_CDN_DOMAIN 指定要操作的加速域名；默认开发站
const DOMAIN = process.env.OSS_CDN_DOMAIN || 'dev.ydzz.cc'
// 回源出口：dev -> 124.220.179.6(腾讯云)，www -> 47.101.202.247(阿里云正式服)
const API_IP = process.env.OSS_CDN_ORIGIN_IP || '124.220.179.6'
const ORIGIN_HOST = process.env.OSS_CDN_ORIGIN_HOST || 'mgr.ydzz.cc'
const API_PORT = '8660'
const RULE_NAME = 'game-to-api'
const SNAP = `cdn-${DOMAIN}.baseline.json`

const pe = (v) =>
  [...Buffer.from(String(v), 'utf8')]
    .map((b) => {
      const c = String.fromCharCode(b)
      return /[A-Za-z0-9\-_.~]/.test(c) ? c : '%' + b.toString(16).toUpperCase().padStart(2, '0')
    })
    .join('')

function signedUrl(action, params) {
  const p = {
    Action: action,
    Format: 'JSON',
    Version: '2018-05-10',
    AccessKeyId: AK,
    SignatureMethod: 'HMAC-SHA1',
    SignatureVersion: '1.0',
    SignatureNonce: randomUUID().replace(/-/g, ''),
    Timestamp: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    ...params,
  }
  const c = Object.keys(p)
    .sort()
    .map((k) => `${pe(k)}=${pe(p[k])}`)
    .join('&')
  const s = createHmac('sha1', SK + '&')
    .update(`GET&${pe('/')}&${pe(c)}`)
    .digest('base64')
  return `https://cdn.aliyuncs.com/?Signature=${pe(s)}&${c}`
}

// BatchSetCdnDomainConfig 的参数要一起参与签名，所以走 GET（参数全在 query 上）
async function batchSet(functions) {
  const u = signedUrl('BatchSetCdnDomainConfig', {
    DomainNames: DOMAIN,
    Functions: JSON.stringify(functions),
  })
  const res = await fetch(u)
  return { status: res.status, json: await res.json() }
}

/** 通用 CDN OpenAPI 调用（GET，参数参与签名） */
async function callCdnApi(action, params) {
  return (await fetch(signedUrl(action, params))).json()
}

const getConfigs = async () => {
  const j = await (await fetch(signedUrl('DescribeCdnDomainConfigs', { DomainName: DOMAIN }))).json()
  return ((j.DomainConfigs && j.DomainConfigs.DomainConfig) || []).map((f) => ({
    name: f.FunctionName,
    configId: f.ConfigId,
    parentId: f.ParentId,
    args: JSON.stringify(f.FunctionArgs),
  }))
}

;(async () => {
  const cmd = process.argv[2] || 'status'

  if (cmd === 'snapshot') {
    const list = await getConfigs()
    fs.writeFileSync(SNAP, JSON.stringify(list, null, 2), 'utf8')
    console.log(`已快照 ${list.length} 项 -> ${SNAP}`)
    for (const f of list) console.log(`  ${String(f.configId).padEnd(18)} ${f.name.padEnd(24)} parent=${f.parentId || '-'}`)
    return
  }

  if (cmd === 'rule') {
    // 规则引擎条件：URI 包含 */game/*（通配符匹配任意多字符）
    const rule = {
      match: {
        logic: 'and',
        criteria: [
          { matchType: 'uri', matchObject: '', matchOperator: 'contains', matchValue: ['*/game/*'], caseSensitive: false, negate: false },
        ],
      },
      name: RULE_NAME,
      status: 'enable',
    }
    const r = await batchSet([
      {
        functionName: 'condition',
        functionArgs: [
          { argName: 'name', argValue: RULE_NAME },
          { argName: 'rule', argValue: JSON.stringify(rule) },
          { argName: 'sequence', argValue: '1' },
        ],
      },
    ])
    console.log('condition 创建结果:', r.status, JSON.stringify(r.json))
    return
  }

  if (cmd === 'origin') {
    const configId = process.argv[3]
    if (!configId) throw new Error('需要传规则条件的 ConfigId')
    const pid = Number(configId)
    const r = await batchSet([
      {
        functionName: 'origin_dns_host',
        parentId: pid,
        functionArgs: [{ argName: 'ali_origin_dns_host', argValue: API_IP }],
      },
      {
        functionName: 'origin_host',
        parentId: pid,
        functionArgs: [
          { argName: 'origin', argValue: API_IP },
          { argName: 'host', argValue: ORIGIN_HOST },
        ],
      },
    ])
    console.log(`条件源站创建结果 (origin=${API_IP} host=${ORIGIN_HOST}):`, r.status, JSON.stringify(r.json))
    return
  }

  if (cmd === 'port') {
    const configId = process.argv[3]
    if (!configId) throw new Error('需要传规则条件的 ConfigId')
    const port = process.argv[4] || API_PORT
    const scheme = process.argv[5] || 'http'
    const r = await batchSet([
      {
        functionName: 'ali_origin_port_scheme',
        parentId: Number(configId),
        functionArgs: [
          { argName: 'port', argValue: port },
          { argName: 'scheme', argValue: scheme },
        ],
      },
    ])
    console.log(`回源端口设置结果 (port=${port} scheme=${scheme}):`, r.status, JSON.stringify(r.json))
    return
  }

  if (cmd === 'host') {
    const configId = process.argv[3]
    const newHost = process.argv[4]
    if (!configId || !newHost) throw new Error('用法: host <configId> <回源HOST>')
    const r = await batchSet([
      {
        functionName: 'origin_host',
        parentId: Number(configId),
        functionArgs: [
          { argName: 'origin', argValue: API_IP },
          { argName: 'host', argValue: newHost },
        ],
      },
    ])
    console.log(`回源 HOST 改为 ${newHost}:`, r.status, JSON.stringify(r.json))
    return
  }

  if (cmd === 'nocache') {
    // 给 /game/ 单独加一条 TTL=0（不缓存）规则。
    // 不加的话会继承 path=/ 的 30 天规则：条件源站配好之前 OSS 返回的 405 会被缓存 30 天，之后再怎么改路由都是旧响应。
    const r = await batchSet([
      {
        functionName: 'path_based_ttl_set',
        functionArgs: [
          { argName: 'path', argValue: '/game/' },
          { argName: 'ttl', argValue: '0' },
          { argName: 'weight', argValue: '99' },
        ],
      },
    ])
    console.log('设置 /game/ 不缓存:', r.status, JSON.stringify(r.json))
    return
  }

  if (cmd === 'refresh') {
    const urls = process.argv.slice(3)
    if (urls.length === 0) {
      urls.push(`https://${DOMAIN}/game/visit_page`, `https://${DOMAIN}/game/down_info`)
    }
    const r = await callCdnApi('RefreshObjectCaches', {
      ObjectPath: urls.join('\n'),
      ObjectType: 'File',
      Force: 'true',
    })
    console.log(`刷新 ${urls.length} 个 URL:`, JSON.stringify(r))
    return
  }

  if (cmd === 'rm') {
    const configId = process.argv[3]
    if (!configId) throw new Error('需要传要删除的 ConfigId')
    const j = await (
      await fetch(signedUrl('DeleteSpecificConfig', { DomainName: DOMAIN, ConfigId: configId }))
    ).json()
    console.log(`删除 ${configId}:`, JSON.stringify(j))
    return
  }

  const list = await getConfigs()
  console.log(`### ${DOMAIN} 共 ${list.length} 项`)
  for (const f of list) console.log(`  ${String(f.configId).padEnd(18)} ${f.name.padEnd(24)} parent=${f.parentId || '-'}`)
})().catch((e) => console.log('ERR', e.message))
