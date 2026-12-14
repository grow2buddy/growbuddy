# 局域网发现协议（v2）

电脑如何向局域网里的所有设备宣告自己：电视、桌面终端、作业钟、手机，乃至以后新增的任何设备，都只需要实现这一个协议。

## 为什么要有它

1.16.7 之前，每接一类设备就要发明一套「怎么找到电脑」的办法：电视端自己监听 18770、书桌终端向 8788 广播 hello、手机端向 18771 发 `GROWBUDDY_PROBE`。三套互不相通，端口各不相同，加一台新设备就要再写一遍发现逻辑，还得在文档里解释第三种广播格式。

v2 把它们收敛成一份**服务清单**：电脑说清「我是哪台电脑、在哪些地址、提供哪些服务、每个服务怎么接入」，设备按 `services` 里的条目各取所需。新增设备不再需要改电脑端的发现代码——除非它需要一种新的服务类型。

## 端口一览

| 端口 | 协议 | 状态 | 用途 |
| --- | --- | --- | --- |
| 18771 | UDP | **唯一发现通道** | 电脑每 5 秒广播服务清单；同时回应设备的 `gb:query` 主动查询 |
| 18760–18769 | TCP | 现有 | 投屏与 `/tv-link/*` HTTP 服务（端口取第一个可用值） |
| 8788 | UDP | 现有 | 书桌终端 / 作业钟的 `gb:hello` 发现（固件不在本仓库，暂不改） |

旧格式的 18770 广播（包里直接带长期令牌）已在 **1.16.10 移除**，代码里不再有这条通道。

18771 上只有一个 socket，由 `src/main/discovery/beacon.ts` 独占。手机端的老问法 `GROWBUDDY_PROBE` 由 `lanlink` 注册处理函数、复用同一个 socket——两个 socket 抢同一端口时，谁先收到包取决于系统，等于随机丢掉一半发现请求，所以必须是同一个。

## 广播报文

```json
{
  "service": "growbuddy",
  "proto": 2,
  "serverId": "4f1c9b7d2a8e3056",
  "name": "LOYS",
  "appVersion": "1.16.9",
  "urls": ["http://192.168.31.105:18760"],
  "services": [
    { "id": "tv", "path": "/tv-link", "ticket": "9a3f...c1" },
    { "id": "cast", "path": "/tv" }
  ],
  "ttlMs": 15000,
  "issuedAt": "2026-12-13T12:31:07.512Z"
}
```

| 字段 | 说明 |
| --- | --- |
| `service` / `proto` | 固定 `growbuddy` / `2`，解析方按此过滤，非本协议报文直接丢弃 |
| `serverId` | 电脑稳定标识，`sha256(主机名 + 各网卡 MAC)` 取前 16 位十六进制，不落盘 |
| `urls` | 设备可访问的候选地址，多网卡时全部给出（含 Docker/WSL 虚拟网卡），设备按序试连 |
| `services[]` | 服务清单：`id` 是服务名，`path` 是与 `urls[i]` 拼接的根路径 |
| `services[].ticket` | 一次性接入票据，仅需要凭据的服务才下发；60 秒有效、兑换一次即作废 |
| `ttlMs` | 广播有效期，设备超过该时长没再收到即认为电脑离线（取代各端硬编码的 90 秒） |
| `issuedAt` | 本次广播的生成时间，便于抓包排查 |

**报文里没有长期令牌。** 这是与 v1 最重要的区别。

## 设备主动查询

设备刚开机、或错过了上一轮广播时，不必干等 5 秒，直接问一句：

```json
{ "gb": "query", "proto": 2, "dev": "tv" }
```

发往 `255.255.255.255:18771` 与各网卡的子网广播地址，电脑收到后**单播**回一份完整报文。查询包不带任何身份信息，也不改变电脑状态。

## 票据换令牌（需要凭据的服务）

电视端必须握有令牌才能读 `/tv-link/*`。流程是：

```
电脑 --(每 5s 广播，带 ticket)--> 电视
电视 --POST /tv-link/pair {ticket, deviceName, model, appVersion, proto}--> 电脑
电脑 --200 {ok, token, serverId, name}--> 电视
电视 --GET /tv-link/ping?token=...--> 电脑（此后心跳）
```

- 只接受内网来源（10/8、172.16/12、192.168/16、169.254/16、回环），公网请求一律 403。
- 票据对不上服务、已过期、已用过，都返回 403，并提示「等电视重新发现电脑」——下一轮广播会带新票据，无需人工干预。
- 票据被抢用（同一 Wi-Fi 下的其他设备抢先兑换）时，电视这一轮会失败，下一轮换新票据重试；两边都只会拿到同一台电脑的令牌，不会串到别的设备。

## 设备端接入步骤（四步）

1. **绑定 18771** 收广播，`reuseAddress(true)` + `setBroadcast(true)`，收包按 `service`/`proto` 过滤。
2. **按需挑服务**：只关心电视就找 `services[id=tv]`，要投屏页就找 `cast`。
3. **需要凭据就换令牌**：`POST {url}{path}/pair`，body 带 `ticket`；失败不要报错给用户，等下一轮广播。
4. **记住 `serverId`**：把 `serverId` 与本机已保存的对比，相同才「静默重连」，不同则视为另一台电脑；只要能连上且在心跳正常，就不要抢已经连着的电脑，避免两台电脑同开时来回切。

伪代码：

```java
if (payload.service == "growbuddy" && payload.proto >= 2) {
  if (payload.serverId == savedServerId && linkOk) return;   // 同一台且在线，不打扰
  String ticket = payload.service("tv").ticket;
  JSONObject r = Api.post(base, "/tv-link/pair", bodyWith(ticket));
  if (r.has("token")) applyConnection(base, r.getString("token"), payload.serverId);
}
```

参考实现：`android/tvapp/src/main/java/com/growbuddy/tv/Discovery.java`（双端口监听 + 主动查询）、`MainActivity.java`（`adoptServer` / `pairThenConnect`）。

## 安全模型

| 风险 | 处理 |
| --- | --- |
| 同一 Wi-Fi 抓包拿到长期令牌 | 广播只带 60 秒一次性票据，兑换即作废 |
| 票据被抢先兑换 | 电视下一轮换新票据重试；令牌本身仍是本机私有 |
| 公网伪造配对请求 | `/pair` 只接受内网来源，公网直接 403 |
| AP 隔离 / VLAN / 防火墙挡广播 | 保留扫码与手填 IP 兜底（电视连接向导、书桌终端配网） |
| 陌生局域网（咖啡厅 Wi-Fi） | 广播只暴露主机名、内网地址与服务名，不含孩子姓名、作品或任何业务数据 |

需要更强隔离的家庭，可以在路由器上关闭「AP 隔离」之外再做 MAC 白名单；协议层不做设备白名单，因为家长无法维护 MAC 列表。

## 兼容期与移除记录

- **v1（18770，带明文令牌）已删除**（1.16.10）：`src/main/tvlink/beacon.ts` 与电视端 `Discovery.java` 的 legacy 分支一并移除。影响面很明确——只认旧广播的电视端（≤1.16.8）在电脑端升级后不会再自动连上，需要在「家庭电视大屏」里重新推送一次电视端 APK；电脑端被旧电视手动填过 IP 的也不受影响，只是不再自动发现。
- **手机端 `GROWBUDDY_PROBE`** 保持原样，由 18771 的同一个 socket 应答，手机 App 无需升级。
- **书桌终端 `gb:hello`（8788）** 暂不改动：固件不在本仓库，改协议要重新烧录，先保持并行，后续统一到 v2。

保留旧通道只会让「明文令牌」这个安全问题一直挂着，而且设备每次连接会因为两条广播抢答而随机走不同分支——这也是下定决心一次删干净的原因。

## 排错

| 现象 | 排查 |
| --- | --- |
| 设备一直「正在寻找电脑」 | 电脑端是否运行；`netstat -ano \| findstr 18771` 是否在监听；防火墙是否放行 UDP 18771 |
| 电视能 ping 通但连不上 | 抓包看是否有 `service: growbuddy` 报文；`urls` 里是否只有虚拟网卡地址；必要时在电视端手填 IP |
| 电视每 5 秒重连一次 | 检查 `/pair` 是否 403（票据过期）；确认两端时钟一致，票据有效期依赖本机时间 |
| 两室两电脑来回切 | 属于预期：设备只记住最后一个能连上的 `serverId`；把不用的电脑上的「电视端」关掉即可 |

## 代码位置

| 文件 | 职责 |
| --- | --- |
| `src/main/discovery/protocol.ts` | 报文结构、`serverId` 推导、广播地址计算、内网地址判断 |
| `src/main/discovery/tickets.ts` | 一次性票据的签发、复用与核销 |
| `src/main/discovery/beacon.ts` | 18771 唯一 socket：周期广播、`gb:query` 应答、老问法挂载点 |
| `src/main/tvlink/index.ts` | `/tv-link/pair` 票据换令牌 |
| `src/main/lanlink/discovery.ts` | 手机端 `GROWBUDDY_PROBE` 的处理函数注册 |
| `android/tvapp/.../Discovery.java` | 电视端 18771 监听与主动查询 |
| `android/tvapp/.../MainActivity.java` | `serverId` 记忆、配对与连接取舍 |

## 测试

```powershell
npx vitest run src/main/discovery
```

覆盖报文形状（不含令牌）、旧格式与缺字段的拒绝、`gb:query` 识别、`serverId` 稳定性、广播地址合法性、内网地址判定，以及票据的单次核销、服务错配、过期与复用。