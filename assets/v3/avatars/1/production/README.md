# Member 1 modular production notes

目前 `v3-avatar-preview.html` 主畫面使用 `modular/v1/` 嘅正式單人成品 rig；`pilot/` composite 只留喺摺疊參考區。

- Member：岩立沙穂（member 1），暫不擴展全員。
- Core：20 parts；其中 16 個固定 base/body/hair parts，加 4 個可換 face channels。
- Face：`neutral`、`pleased`、`worried`，共 12 個獨立眼／眉／鼻／口 layers。
- Outfit：5 套 × 11 slots，加每套 1 個 hair accessory，共 60 layers。
- Output：88 張 384×768 RGBA PNG，加 88 張 lossless WebP；全部同畫布 registration、四角 alpha 0。
- Empty slots：若 torso 已包含短袖，或一件完整裙裝取代左右裙片，對應 slot 會保留成真透明空 layer；唔代表漏件。
- Alpha：原始 checkerboard sheet 經 deterministic edge-connected extraction 轉成真透明；再按 connected component 抽出跨格完整衣件。
- Scope：`modularLayerReady=true`、`compositeLookGateComplete=true`、`v2RuntimeConnected=false`。

`pilot/` 與早期 `neutral/` 版本保留作畫風追溯，不會作為 primary modular part 載入。

重建及驗證：

```powershell
$env:NODE_PATH = 'C:\Users\User\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
node scripts/build-v3-modular-avatar.mjs
node scripts/validate-v3-modular-avatar.mjs
node scripts/validate-v3-avatar-prototype.mjs
```
