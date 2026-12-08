# Member 1 turnaround reference

`member-1-turnaround-alpha-v1.png` 係 built-in ImageGen 生成的 front／3⁄4／side identity anchor。

- 1536×1024、8-bit RGBA PNG。
- 四角 alpha 必須為 0；由 `scripts/validate-v3-avatar-assets.mjs` 解碼像素驗證。由於 ImageGen 輸出冇 alpha-255 pixel，validator 會明確標記 `productionLayerReady=false`。
- 只用作角度、身份、髮型及服裝一致性 reference；唔係 modular body layer，亦唔會寫入 `MEMBER_1_AVATAR_RIG_V3_PLACEHOLDER.parts[*].asset`。
- 圖內保留少量半透明接地 shadow；真正 renderer prototype 使用透明 SVG parts，唔依賴呢層 shadow。

Prompt 類型：`stylized-concept`，再以 `background-extraction` 方式鎖定三個角度；built-in ImageGen mode，冇使用 CLI/API key。
