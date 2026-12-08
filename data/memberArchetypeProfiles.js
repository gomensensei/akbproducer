/**
 * Shared member archetype profiles extracted from styleTrendEngine.
 * Keep this file aligned with market trend casting assumptions.
 */

export const STYLE_ARCHETYPE_PROFILES_VERSION = '0.1.0';

export const STYLE_ARCHETYPE_PRESETS = Object.freeze({
  idol_cute: Object.freeze({ key: 'idol_cute', shortLabel: '正宗派', label: '王道 x 可愛', familyLabel: 'Idol x Cute', idol: 92, variety: 38, cute: 92, cool: 28 }),
  idol_cool: Object.freeze({ key: 'idol_cool', shortLabel: '實力系', label: '王道 x 冷酷', familyLabel: 'Idol x Cool', idol: 88, variety: 44, cute: 34, cool: 90 }),
  variety_cute: Object.freeze({ key: 'variety_cute', shortLabel: '歡樂組', label: '綜藝 x 可愛', familyLabel: 'Variety x Cute', idol: 58, variety: 92, cute: 88, cool: 30 }),
  variety_cool: Object.freeze({ key: 'variety_cool', shortLabel: '冷面笑匠', label: '綜藝 x 冷酷', familyLabel: 'Variety x Cool', idol: 52, variety: 92, cute: 34, cool: 88 }),
  balanced: Object.freeze({ key: 'balanced', shortLabel: '柱石級', label: '全能 / 平衡', familyLabel: 'Balanced Core', idol: 76, variety: 74, cute: 72, cool: 72 }),
});

export const MANUAL_MEMBER_ARCHETYPE = Object.freeze({
  "\\u5ca9\\u7acb\\u6c99\\u7a42": Object.freeze({ key: "balanced", idol: 82, variety: 80, cute: 68, cool: 70, blendWeight: 0.9 }),
  "\\u798f\\u5ca1\\u8056\\u83dc": Object.freeze({ key: "balanced", idol: 80, variety: 78, cute: 66, cool: 72, blendWeight: 0.9 }),
  "\\u5411\\u4e95\\u5730\\u7f8e\\u97f3": Object.freeze({ key: "balanced", idol: 84, variety: 82, cute: 72, cool: 72, blendWeight: 0.9 }),
  "\\u5c0f\\u6817\\u6709\\u4ee5": Object.freeze({ key: "idol_cute", idol: 96, variety: 42, cute: 97, cool: 24, blendWeight: 0.9 }),
  "\\u5009\\u91ce\\u5c3e\\u6210\\u7f8e": Object.freeze({ key: "variety_cool", idol: 72, variety: 88, cute: 42, cool: 84, blendWeight: 0.9 }),
  "\\u4e0b\\u5c3e\\u307f\\u3046": Object.freeze({ key: "idol_cool", idol: 88, variety: 56, cute: 42, cool: 94, blendWeight: 0.9 }),
  "\\u9ad9\\u6a4b\\u5f69\\u97f3": Object.freeze({ key: "idol_cute", idol: 84, variety: 48, cute: 86, cool: 38, blendWeight: 0.9 }),
  "\\u6c38\\u91ce\\u82b9\\u4f73": Object.freeze({ key: "variety_cool", idol: 64, variety: 84, cute: 46, cool: 82, blendWeight: 0.9 }),
  "\\u6a4b\\u672c\\u967d\\u83dc": Object.freeze({ key: "idol_cute", idol: 85, variety: 52, cute: 90, cool: 34, blendWeight: 0.9 }),
  "\\u884c\\u5929\\u512a\\u8389\\u5948": Object.freeze({ key: "idol_cool", idol: 80, variety: 50, cute: 58, cool: 82, blendWeight: 0.9 }),
  "\\u5343\\u8449\\u6075\\u91cc": Object.freeze({ key: "variety_cute", idol: 66, variety: 92, cute: 82, cool: 36, blendWeight: 0.9 }),
  "\\u9234\\u6728\\u304f\\u308b\\u307f": Object.freeze({ key: "variety_cool", idol: 60, variety: 84, cute: 48, cool: 78, blendWeight: 0.9 }),
  "\\u7530\\u53e3\\u611b\\u4f73": Object.freeze({ key: "variety_cool", idol: 64, variety: 90, cute: 38, cool: 82, blendWeight: 0.9 }),
  "\\u9577\\u53cb\\u5f69\\u6d77": Object.freeze({ key: "variety_cute", idol: 70, variety: 76, cute: 76, cool: 52, blendWeight: 0.9 }),
  "\\u6b66\\u85e4\\u5c0f\\u9e9f": Object.freeze({ key: "variety_cool", idol: 60, variety: 82, cute: 50, cool: 78, blendWeight: 0.9 }),
  "\\u5c71\\u5185\\u745e\\u8475": Object.freeze({ key: "idol_cute", idol: 91, variety: 55, cute: 88, cool: 40, blendWeight: 0.9 }),
  "\\u9ed2\\u9808\\u9065\\u9999": Object.freeze({ key: "balanced", idol: 74, variety: 70, cute: 72, cool: 60, blendWeight: 0.9 }),
  "\\u5c71\\u6839\\u6dbc\\u7fbd": Object.freeze({ key: "variety_cute", idol: 64, variety: 86, cute: 78, cool: 44, blendWeight: 0.9 }),
  "\\u5927\\u76db\\u771f\\u6b69": Object.freeze({ key: "variety_cute", idol: 62, variety: 90, cute: 78, cool: 40, blendWeight: 0.9 }),
  "\\u5742\\u5ddd\\u967d\\u9999": Object.freeze({ key: "variety_cute", idol: 68, variety: 88, cute: 78, cool: 44, blendWeight: 0.9 }),
  "\\u5fb3\\u6c38\\u7f9a\\u6d77": Object.freeze({ key: "variety_cute", idol: 64, variety: 84, cute: 80, cool: 42, blendWeight: 0.9 }),
  "\\u592a\\u7530\\u6709\\u7d00": Object.freeze({ key: "balanced", idol: 76, variety: 68, cute: 62, cool: 72, blendWeight: 0.9 }),
  "\\u4f50\\u85e4\\u7dba\\u661f": Object.freeze({ key: "idol_cute", idol: 94, variety: 46, cute: 95, cool: 26, blendWeight: 0.9 }),
  "\\u6a4b\\u672c\\u6075\\u7406\\u5b50": Object.freeze({ key: "idol_cute", idol: 84, variety: 54, cute: 86, cool: 42, blendWeight: 0.9 }),
  "\\u7560\\u5c71\\u5e0c\\u7f8e": Object.freeze({ key: "idol_cute", idol: 82, variety: 52, cute: 90, cool: 34, blendWeight: 0.9 }),
  "\\u5e73\\u7530\\u4f91\\u5e0c": Object.freeze({ key: "idol_cool", idol: 82, variety: 52, cute: 54, cool: 86, blendWeight: 0.9 }),
  "\\u5e03\\u888b\\u767e\\u691b": Object.freeze({ key: "idol_cute", idol: 89, variety: 50, cute: 94, cool: 30, blendWeight: 0.9 }),
  "\\u6b63\\u92f3\\u771f\\u512a": Object.freeze({ key: "variety_cool", idol: 64, variety: 82, cute: 44, cool: 80, blendWeight: 0.9 }),
  "\\u6c34\\u5cf6\\u7f8e\\u7d50": Object.freeze({ key: "idol_cool", idol: 85, variety: 54, cute: 40, cool: 92, blendWeight: 0.9 }),
  "\\u5c71\\ufa11\\u7a7a": Object.freeze({ key: "idol_cool", idol: 80, variety: 56, cute: 44, cool: 88, blendWeight: 0.9 }),
  "\\u79cb\\u5c71\\u7531\\u5948": Object.freeze({ key: "variety_cool", idol: 70, variety: 76, cute: 54, cool: 72, blendWeight: 0.9 }),
  "\\u65b0\\u4e95\\u5f69\\u6c38": Object.freeze({ key: "idol_cool", idol: 84, variety: 60, cute: 34, cool: 93, blendWeight: 0.9 }),
  "\\u5de5\\u85e4\\u83ef\\u7d14": Object.freeze({ key: "idol_cool", idol: 82, variety: 54, cute: 46, cool: 88, blendWeight: 0.9 }),
  "\\u4e45\\u4fdd\\u59eb\\u83dc\\u4e43": Object.freeze({ key: "idol_cute", idol: 82, variety: 50, cute: 88, cool: 36, blendWeight: 0.9 }),
  "\\u8feb\\u7531\\u82bd\\u5b9f": Object.freeze({ key: "variety_cool", idol: 62, variety: 88, cute: 40, cool: 80, blendWeight: 0.9 }),
  "\\u6210\\u7530\\u9999\\u59eb\\u5948": Object.freeze({ key: "idol_cool", idol: 86, variety: 60, cute: 36, cool: 95, blendWeight: 0.9 }),
  "\\u516b\\u6728\\u611b\\u6708": Object.freeze({ key: "idol_cute", idol: 88, variety: 60, cute: 91, cool: 34, blendWeight: 0.9 }),
  "\\u5c71\\u53e3\\u7d50\\u611b": Object.freeze({ key: "variety_cool", idol: 68, variety: 84, cute: 44, cool: 84, blendWeight: 0.9 }),
  "\\u4f0a\\u85e4\\u767e\\u82b1": Object.freeze({ key: "variety_cute", idol: 72, variety: 90, cute: 76, cool: 46, blendWeight: 0.9 }),
  "\\u5965\\u672c\\u30ab\\u30a4\\u30ea": Object.freeze({ key: "variety_cool", idol: 66, variety: 78, cute: 54, cool: 76, blendWeight: 0.9 }),
  "\\u5ddd\\u6751\\u7d50\\u8863": Object.freeze({ key: "idol_cute", idol: 86, variety: 58, cute: 88, cool: 40, blendWeight: 0.9 }),
  "\\u767d\\u9ce5\\u6c99\\u601c": Object.freeze({ key: "idol_cool", idol: 82, variety: 58, cute: 42, cool: 90, blendWeight: 0.9 }),
  "\\u82b1\\u7530\\u85cd\\u8863": Object.freeze({ key: "variety_cute", idol: 68, variety: 88, cute: 82, cool: 40, blendWeight: 0.9 }),
  "\\u5927\\u8cc0\\u5f69\\u59eb": Object.freeze({ key: "variety_cute", idol: 66, variety: 82, cute: 80, cool: 44, blendWeight: 0.9 }),
  "\\u8fd1\\u85e4\\u6c99\\u6a39": Object.freeze({ key: "idol_cute", idol: 83, variety: 50, cute: 89, cool: 32, blendWeight: 0.9 }),
  "\\u4e38\\u5c71\\u3072\\u306a\\u305f": Object.freeze({ key: "variety_cute", idol: 68, variety: 80, cute: 82, cool: 46, blendWeight: 0.9 }),
  "\\u9ad9\\u6a4b\\u821e\\u685c": Object.freeze({ key: "idol_cute", idol: 82, variety: 48, cute: 88, cool: 34, blendWeight: 0.9 }),
  "\\u7530\\u4e2d\\u6c99\\u53cb\\u5229": Object.freeze({ key: "balanced", idol: 72, variety: 74, cute: 76, cool: 56, blendWeight: 0.9 }),
  "\\u7267\\u6238\\u611b\\u8309": Object.freeze({ key: "idol_cute", idol: 80, variety: 54, cute: 86, cool: 40, blendWeight: 0.9 }),
  "\\u68ee\\u5ddd\\u512a": Object.freeze({ key: "variety_cool", idol: 64, variety: 78, cute: 58, cool: 74, blendWeight: 0.9 }),
  "\\u6e21\\u9089\\u8475\\u5fc3": Object.freeze({ key: "idol_cute", idol: 79, variety: 56, cute: 84, cool: 42, blendWeight: 0.9 }),
});

export default {
  STYLE_ARCHETYPE_PROFILES_VERSION,
  STYLE_ARCHETYPE_PRESETS,
  MANUAL_MEMBER_ARCHETYPE,
};
