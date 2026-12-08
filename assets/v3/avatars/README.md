# V3 modular avatar assets

六個公演 31 首 unit／個人曲及 4 首研究生前座及 1 首限定前座的款式、具名配色、頭飾及實物參考見[逐首服裝索引](illustrator/公演Unit及前座服裝索引.md)。

## 全員向量造型室

目前的 `v3-avatar-preview.html` 提供 49 位成員、八種表情、117 款服裝及八個可逐格檢視的動作。當中有六個劇場公演的 32 款全員合唱造型。22 期成員的 ID 為 53 至 56。[髮頂與肩線對照](../../../artifact/v3-roster/fringe-shoulders-review.html)可逐人查看本人相及三個姿勢的畫面。可編輯 AI 及 SVG 母檔位於 `illustrator/`。按日文公演名或曲名查找服裝、可拆頭飾及實物參考，見[現役公演服裝索引](illustrator/現役公演服裝索引.md)。圖層操作見[使用說明](illustrator/使用說明.md)。

## 單人 raster rig 製作紀錄

呢個目錄係 V3 modular avatar sidecar；現階段**冇接入亦冇修改 V2 sprite runtime**。

岩立沙穂（`memberId: "1"`）已完成單人成品 rig：20 個 core parts、3 套獨立 face channels（眼／眉／鼻／口）、5 套服裝 × 11 overlay slots，同 5 個 hair accessory。總計 88 張真正透明 384×768 PNG 及 88 張 lossless WebP；全部使用相同 canvas registration。

單人歷史預覽位於 `v3-avatar-preview.html?legacy=1`。15 張完整 composite raster 留喺「查看參考圖及技術資料」內作 look-gate 追溯；SVG rig 留作摺疊診斷。`assets/v3/avatars/1/reference/member-1-turnaround-alpha-v1.png` 為角度參考圖。

現行 modular 路徑：

```text
assets/v3/avatars/1/production/modular/v1/
  base/
  face/{neutral,pleased,worried}/
  outfits/{handshake_tv,training,concert_music,theater,mv_other}/
```

`ui/v3/avatarModularAssetManifest.js` 係 primary asset manifest；`avatarRasterPilotManifest.js` 只服務摺疊 composite reference。

## Contract 入口

```text
ui/v3/avatarRigSchema.js
```

Contract 使用 normalized local 2D coordinates：

- `anchor`：部件連接喺 parent bounds 嘅位置，`x/y` 範圍為 `0..1`。
- `pivot`：部件自身旋轉／縮放中心，`x/y` 範圍為 `0..1`。
- `z`：同層部件嘅整數繪製次序；數值較大顯示在前。
- `depth`：`-1..1` 嘅連續景深提示，供 parallax、lighting 或未來 3D renderer 使用；唔可以代替 `z`。
- `rest`：相對 anchor 嘅靜止 offset、rotation 同 scale。

必要 base parts：

```text
head, hairBack, hairFront, eyes, brows, nose, mouth, torso,
upperArmL/R, lowerArmL/R, handL/R,
upperLegL/R, lowerLegL/R, footL/R
```

服裝唔會烙入 base body；每套服裝用對應 torso、arm、leg、foot overlay slots。髮飾、面飾、耳飾、頸飾、手持件同背部配件使用獨立 accessory slots。

## 建議正式素材結構

```text
assets/v3/avatars/
  1/
    base/
      head.png
      hair-back.png
      hair-front.png
      torso.png
      upper-arm-l.png
      ...
    face/
      eyes-open.png
      eyes-closed.png
      brows-neutral.png
      nose-identity.png
      mouth-rest.png
      mouth-viseme-a.png
      ...
    outfits/
      handshake_tv/
      training/
      concert_music/
      theater/
      mv_other/
    accessories/
      signature-hair-clip.png
```

正式圖層必須使用真正 transparent alpha PNG、相同 canvas registration 同一致 pivot；唔可以加入白底、象牙底、棋盤格、文字、logo 或 panel border。

## Face、pose 與 motion

- 八個 face states：`neutral`、`pleased`、`celebrate`、`surprised`、`worried`、`sad`、`frustrated`、`tired`。
- Eyes、brows、nose、mouth 係四個獨立 identity／expression channels；nose 預設使用 member identity shape。
- Blink 係獨立 channel；完成後要恢復目前 face state，而唔係硬切回 neutral。
- Mouth 同時提供表情形狀與 `a/i/u/e/o/mbp` viseme，方便下一階段加入簡單對嘴。
- Pose 只記錄有變化嘅部件 transform；其餘部件使用 rig `rest`。
- `prefers-reduced-motion: reduce` 時固定使用 `idle + neutral + rest mouth`，停用 blink、bounce、sway 同 secondary motion，但保留服裝、配件及身高差異。

## Common outfits

五套 outfit contract 固定為：

```text
handshake_tv
training
concert_music
theater
mv_other
```

五套已輸出 registered overlay。若完整 torso 已包含袖，或完整裙件取代左右裙片，未使用嘅 slot 仍會輸出真透明空 layer，以保持 renderer contract 穩定。

## 身高策略

`heightCm` 只影響 torso、upper legs 同 lower legs 嘅 Y 軸；頭、髮、五官、手臂、手掌同腳掌保持原有尺寸。Child anchors 會跟 parent 移動，但固定部件唔會繼承 Y stretch，避免矮成員縮頭、高成員拉長臉或手掌。

V3 唔再複製一套 height policy；直接 import `data/memberPresentationProfiles.js` 嘅 `MEMBER_HEIGHT_SCALE_STRATEGY` 同 member profile。Member 1 source height 為 `156.8cm`。共享策略以 `160cm` 為 `1.0`，將 `145..180cm` 線性 clamp 到 body scale `0.94..1.08`。Torso 只採用 35% 差值，主要高度差由腿部表達；outfit overlay 跟隨所屬 body part。

## Official-style acceptance

正式 base art 或 replacement layers 除咗 schema 正確，亦要通過以下 reference-derived 視覺範圍：

- 全身比例：`2.0..2.5 heads tall`。
- Head width / shoulder width：`1.45..1.85`。
- 單眼 width / head width：`0.12..0.20`。
- Nose length / head height：`0.07..0.16`。
- Mouth width / head width：`0.14..0.28`。
- Hand width / head width：`0.14..0.22`。
- Shoe length / head width：`0.18..0.28`。
- Hair：`4..8` 個主要 geometry blocks，加 `2..4` 個 hard highlight planes；使用 graphic toon blocks，唔以細髮絲塑形。
- Alpha：四個 canvas corners 都必須係真正 `alpha = 0`，唔接受白底、象牙底或假 checkerboard。

Art direction 固定為 `original-graphic-life-sim`／`modular-2.5d-toon-puppet`。呢啲量度係風格 acceptance envelope，唔代表複製任何現成遊戲角色、face component 或 UI。

## 驗證

喺 project root 執行：

```powershell
node --check ui/v3/avatarRigSchema.js
node --check scripts/validate-v3-avatar-rig.mjs
node scripts/validate-v3-avatar-rig.mjs
node scripts/validate-v3-avatar-assets.mjs
node scripts/validate-v3-raster-pilot.mjs
node scripts/validate-v3-modular-avatar.mjs
node scripts/validate-v3-avatar-prototype.mjs
```

Rig validator 會拒絕漏件、錯 hierarchy、anchor/pivot 出界、重複或未知 state、無效 pose transform、服裝 layer 缺失、錯誤 height scaling，同無 reduced-motion fallback 嘅 manifest。Modular validator 會驗證 88 個 layer、176 個輸出檔、384×768 RGBA、四角 alpha 0、WebP signature、明示 empty slots，同「modular V3 ≠ composite look-gate ≠ V2 integration」嘅 scope boundary。
