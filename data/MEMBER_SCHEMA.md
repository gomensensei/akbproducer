# AKB48 Canonical Member Schema

## 目的

統一以下四站 `members.json`，之後主專案只維護一種格式：

1. `AKB_mini_games_2026`
2. `AKB MBTI`
3. `48-ticket-generator`
4. `AKB48 ペンライトカラー表`

這份 schema 直接服務 `AKB48 Manager / AKB Producer`，所以設計重點不是做展示，而是支援：

- `GameState` profile 建立
- selection / resolver 對人名、期別、顏色的穩定匹配
- personality flavor overlay
- artifact theme 套色

## 主格式

```js
CanonicalMember = {
  schemaVersion: '1.0.0',
  canonicalKey: 'むかいちみおん',

  identity: {
    officialId: '4',              // 只接受 Fan Quest / Penlight 官方系 id
    nameKey: 'むかいちみおん',    // 名字正規化後的 merge key
    sourceIds: {
      fanQuest: '4',
      penlight: '4',
      ticketGenerator: null,
      mbtiGemini: '02',
      mbtiChatgpt: '2'
    },
    aliases: ['向井地 美音', 'Mion Mukaichi', 'みーおん']
  },

  profile: {
    id: '4',                      // officialId；如果無就 fallback 去 member_<nameKey>
    name_ja: '向井地 美音',
    name_en: 'Mion Mukaichi',
    name_kana: 'むかいち みおん',
    name_ko: '무카이치 미온',
    name_zh_hk: '',
    name_zh_tw: '',
    name_zh_cn: '',
    nickname: 'みーおん',
    generation: '15期生',
    generationGroup: '15期生',
    generationSort: 15,
    status: 'active',
    role: '',
    image: 'https://...',
    colors: ['#D32F2F', '#FF69B4'],
    sourceTags: ['fanQuest', 'penlight', 'mbti']
  },

  penlight: {
    colors: [
      { hex: '#D32F2F', name_ja: '赤', name_en: '', order: 0 },
      { hex: '#FF69B4', name_ja: 'ピンク', name_en: '', order: 1 }
    ],
    primary: '#D32F2F',
    secondary: '#FF69B4',
    displayModeHint: 'block'
  },

  personality: {
    mbtiType: 'ENFP',
    mbtiSuffix: '',
    mbtiLabel: '競選者',
    title: '以愛引領的自由傳承者',
    axes: { E: 82, S: 35, T: 40, J: 38, A: null },
    traits: [],
    analysis: '...'
  },

  media: {
    portraitUrl: 'https://...',
    avatarUrl: 'https://...',
    gallery: []
  },

  gameplaySeeds: {
    hiddenTraitSeeds: ['ENFP', 'E', 'N'],
    chemistryTags: ['mbti:ENFP', 'energy:extrovert'],
    fanAffinityHints: ['color:赤/ピンク', 'generation:15期生']
  },

  meta: {
    sourceTags: ['fanQuest', 'penlight', 'mbtiGemini', 'mbtiChatgpt'],
    fieldSources: {},
    notes: []
  }
}
```

## 合併規則

### 1. merge key

主 merge key 用 `name_ja` 正規化後的 `canonicalKey`，不是各站本地 id。

原因：

- MBTI 站 id 只是本地排序，不是官方 member id
- Ticket Generator 根本無 official id
- Fan Quest / Penlight 才最接近官方 member id

### 2. official id

`identity.officialId` 只接受：

- `AKB_mini_games_2026`
- `AKB48 ペンライトカラー表`

`AKB MBTI` 的 `id` 一律只記入 `sourceIds.mbtiGemini / sourceIds.mbtiChatgpt`

### 3. 欄位優先級

#### 基本身份欄位

優先順序：

1. `fanQuest`
2. `penlight`
3. `mbtiChatgpt`
4. `mbtiGemini`
5. `ticketGenerator`

涵蓋：

- `name_ja / name_en / name_kana / nickname`
- `generation / generationSort`

`generationSort` 另外再經統一規則修正，唔直接盲信來源數值：

- `Team 8 -> 15.1`
- `ドラフト2期生 -> 15.2`
- `16期生 -> 16`
- `ドラフト3期生 -> 16.1`
- `坂川 陽香 / 徳永 羚海 -> 16.5`（晚加入 Team 8）

#### penlight colors

優先順序：

1. `fanQuest`
2. `penlight`
3. `ticketGenerator`
4. `mbtiGemini`

#### personality

優先順序：

1. `mbtiChatgpt`
2. `mbtiGemini`

涵蓋：

- `mbtiType / mbtiSuffix / mbtiLabel / title`
- `axes`
- `traits`
- `analysis`

#### image

優先順序：

1. `fanQuest`
2. `penlight`
3. `ticketGenerator`
4. `mbtiGemini`
5. `mbtiChatgpt`

## 四站欄位映射

### 1. Fan Quest

來源格式：

```js
{
  id,
  name_ja,
  name_kana,
  name_en,
  name_ko,
  nickname,
  ki,
  genNum,
  colorData,
  image
}
```

映射：

- `id -> identity.officialId`
- `name_* -> profile.*`
- `ki -> profile.generation`
- `genNum -> profile.generationSort`
- `colorData -> penlight.colors`
- `image -> profile.image`

### 2. Penlight / 名單生成器

來源格式基本同 Fan Quest 接近，差異主要在：

- `schedule -> member matching`
- `gridSlots` 只是 UI state，不可當 roster schema

映射仍然與 Fan Quest 相同。

### 3. Ticket Generator

來源格式：

```js
{
  generation,
  name_ja,
  name_en,
  color_a,
  color_b,
  image
}
```

映射：

- `generation -> profile.generation`
- `name_ja / name_en -> profile.*`
- `color_a / color_b -> penlight.colors`
- `image -> profile.image`

限制：

- 無 official id
- 無 kana / nickname
- 不可單靠這個來源建立 canonical id

### 4. MBTI Gemini

來源格式：

```js
{
  id,
  name_ja,
  nickname,
  ki,
  colors,
  image,
  mbti_type,
  mbti_scores: { E, S, T, J }
}
```

映射：

- `id -> identity.sourceIds.mbtiGemini`
- `mbti_type -> personality.mbtiType`
- `mbti_scores -> personality.axes`
- `colors -> penlight.colors` 只作 fallback

限制：

- `id` 不可當 official id
- 無 trait / analysis 文案

### 5. MBTI ChatGPT

來源格式：

```js
{
  id,
  name_ja,
  nickname,
  mbti,
  mbti_label,
  suffix,
  title,
  generation,
  coords: { E, S, T, J, A },
  traits,
  analysis,
  image
}
```

映射：

- `id -> identity.sourceIds.mbtiChatgpt`
- `mbti / suffix / mbti_label / title -> personality.*`
- `coords -> personality.axes`
- `traits -> personality.traits`
- `analysis -> personality.analysis`

限制：

- `id` 不可當 official id
- generation 有時缺漏，所以只作 fallback

## 名字正規化

因四站有傳統字 / 日本常用字差異，merge 前必須統一 name key。

中央表位置：`data/nameVariants.js`

目前分兩層：

1. 字形收口表：全域替換 `黑 -> 黒` 這類低風險字形差異
2. 全名 alias 表：只對已確認成員做強制收口，例如空格差異、`高橋 / 髙橋` 這類不適合全域替換的情況

目前已內建的常見字形收口包括：

- `黑 -> 黒`
- `遙 -> 遥`
- `內 -> 内`
- `奧 -> 奥`
- `惠 -> 恵`
- `姬 -> 姫`

這一步係必要的，否則：

- `黑須 遙香` / `黒須 遥香`
- `山內 瑞葵` / `山内 瑞葵`
- `奧本 カイリ` / `奥本 カイリ`

會被錯誤當成不同人。

另外，全名 alias table 目前已收口的例子包括：

- `黒須 遥香` <- `黑須 遙香`
- `山内 瑞葵` <- `山內 瑞葵`
- `奥本 カイリ` <- `奧本 カイリ`
- `髙橋 彩音` <- `高橋 彩音`
- `村山 彩希` <- `村山彩希`

## 對主專案的直接投影

`toGameStateProfile(canonicalMember)` 會輸出與 `createMemberRuntime()` 相容的 profile：

```js
{
  id,
  name_ja,
  name_en,
  name_kana,
  nickname,
  generation,
  generationSort,
  image,
  colors,
  status,
  role,
  sourceTags
}
```

## 結論

主專案之後不應再直接讀四站原始 `members.json`。

正確流程：

1. 各來源先用 adapter 轉成 canonical record
2. 再做 merge
3. 再由 canonical record 投影到：
   - `profile`
   - `personality flavor`
   - `artifact theme`
   - `selection resolver`

這樣之後擴充 `singleEngine / goodsEngine / memberResolver / ticketRenderer` 都有穩定資料底座。
