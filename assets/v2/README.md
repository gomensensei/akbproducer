# V2 member sprite assets

呢個資料夾收納 V2 視覺 pilot 嘅可替換美術素材。現階段只涵蓋三位成員；程式缺圖或載入失敗時，必須繼續使用 canonical portrait fallback，唔可以令遊戲流程失效。

## 來源與使用聲明

- 首批 sprite sheet 由 Codex 內建 ImageGen 生成，屬於為遊戲介面測試而製作嘅原型素材。
- 提供嘅成員 reference portraits 只用作身份辨識參考；生成素材唔應直接複製原相背景、服裝細節、攝影構圖或水印。
- 呢個專案係非官方、虛構嘅 fan prototype，唔代表 AKB48、成員本人或任何相關公司背書，亦唔應用嚟暗示真實事件、言論或商業合作。
- 正式發佈前，素材使用權、肖像處理及平台政策仍需由專案擁有人另行確認。

## 檔名與格序

每位成員一張 PNG，路徑固定如下：

```text
assets/v2/member-sprites/1.png
assets/v2/member-sprites/3.png
assets/v2/member-sprites/4.png
```

Manifest 唔可以儲存 document-relative `./assets/...` URL。每個 URL 要由定義 manifest 嘅 ES module 解出：

```js
new URL('../../assets/v2/member-sprites/1.png', import.meta.url).href
```

咁即使遊戲由 nested page URL 開啟，sprite 仍然會指向同一個 module-relative asset。瀏覽器會得到完整 HTTP(S) URL；Node 驗證時會得到 `file:` URL。兩者 pathname 尾段都必須係 `/assets/v2/member-sprites/{memberId}.png`。

每張圖係 `4 columns x 2 rows`，由左至右、再由上至下排列：

```text
row 1: neutral | pleased | celebrate | surprised
row 2: worried | sad     | frustrated | tired
index:       0 |       1 |         2 |         3 | 4 | 5 | 6 | 7
```

Manifest frame mapping 必須保持：

```text
neutral=0, pleased=1, celebrate=2, surprised=3,
worried=4, sad=5, frustrated=6, tired=7
```

## 替換規格

- 格式：PNG。Manifest 必須為每張圖聲明 `backgroundMode`。
- 背景模式：`transparent` 只接受 IHDR alpha color type `4` 或 `6`；`opaque-ivory` 接受 truecolor type `2` 或 `6`，並必須聲明 `backgroundColor: '#fff8ee'`。象牙白係刻意嘅卡片背景，唔係假透明棋盤格。
- Grid：固定 4x2。圖片實際總寬高比例要符合 `(columns / rows) x frameAspectRatio`，容許最多 0.5% 誤差；像素尺寸唔需要被 4 或 2 整除，瀏覽器會以比例定位 fractional frame。
- 格比例：每張圖以 manifest `frameAspectRatio` 為準；人物頭頂、眼線及肩位應跨八格盡量固定，避免播放時跳位。
- 背景內容：除已聲明嘅透明或純 `#fff8ee` 卡片背景外，唔好加入相框、文字、logo、陰影地台或額外人物。
- 安全邊界：頭髮、手勢同衣袖唔應接觸格邊，以免 CSS 裁切。
- 色彩：使用 sRGB；保留柔和、清新嘅 V2 色調，同時確保五官喺細尺寸仍然清楚。
- 替換檔案時維持原有 member ID 檔名、4x2 次序同 manifest mapping；canonical portrait URL 唔需要改。
- 新增或搬動 module 時要用 `new URL(relativePath, import.meta.url).href` 更新來源；唔好改回依賴目前 document 路徑嘅字串。

## 驗證

喺專案根目錄執行：

```powershell
node scripts/validate-v2-art-assets.mjs
```

驗證器會檢查三個 pilot ID、module-resolved asset URL、八種反應嘅唯一 mapping、PNG signature、IHDR 尺寸、背景模式／color type，同實際圖片比例有冇吻合 manifest 4x2 grid。任何圖片缺失或格式不符都會以 non-zero exit code 結束。
