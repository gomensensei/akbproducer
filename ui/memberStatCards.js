import {
  MEMBER_STAT_GROUPS,
  getMemberAbilitySnapshot,
} from '../data/memberAttributeModel.js';

export const MEMBER_STAT_CARDS_VERSION = '0.1.0';
export const MEMBER_STAT_CARDS_STYLE_ID = 'akb-member-stat-cards-style';

export function ensureMemberStatCardStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(MEMBER_STAT_CARDS_STYLE_ID);
  if (existing) return existing;

  const style = documentRef.createElement('style');
  style.id = MEMBER_STAT_CARDS_STYLE_ID;
  style.textContent = `
    .member-stat-card {
      display: grid;
      gap: 18px;
      color: #2f261b;
    }
    .member-stat-card__hero {
      position: relative;
      display: grid;
      grid-template-columns: minmax(116px, 0.34fr) minmax(0, 1fr);
      gap: 22px;
      padding: 26px 28px;
      border-radius: 30px;
      overflow: hidden;
      background: linear-gradient(135deg, rgba(255,253,247,0.98), rgba(255,248,232,0.95));
      border: 3px solid rgba(168,132,100,0.24);
      box-shadow: 0 12px 24px rgba(107,91,75,0.1);
    }
    .member-stat-card__hero::after {
      content: none;
      display: none;
    }
    .member-stat-card__portrait-shell {
      display: grid;
      gap: 14px;
      align-content: start;
    }
    .member-stat-card__portrait,
    .member-stat-card__portrait-fallback {
      width: 100%;
      max-width: 188px;
      aspect-ratio: 0.84;
      border-radius: 28px;
      overflow: hidden;
      border: 4px solid rgba(212, 196, 183, 0.72);
      box-shadow: 0 10px 22px rgba(107,91,75,0.12);
      background: linear-gradient(145deg, rgba(255,255,255,0.84), rgba(232,245,233,0.72));
    }
    .member-stat-card__portrait {
      object-fit: cover;
      object-position: center top;
      display: block;
    }
    .member-stat-card__portrait-fallback {
      display: grid;
      place-items: center;
      font: 800 clamp(2.4rem, 6vw, 4.2rem) "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0.08em;
      color: #6b5b4b;
    }
    .member-stat-card__swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .member-stat-card__swatch {
      width: 18px;
      height: 18px;
      border-radius: 999px;
      border: 2px solid rgba(255,255,255,0.86);
      box-shadow: 0 2px 10px rgba(0,0,0,0.26);
    }
    .member-stat-card__identity {
      display: grid;
      gap: 16px;
      align-content: start;
      min-width: 0;
    }
    .member-stat-card__name {
      margin: 0;
      font: 800 clamp(2.2rem, 4vw, 4rem) "BIZ UDPGothic", "Yu Gothic", sans-serif;
      line-height: 1.02;
      letter-spacing: 0.02em;
      color: #2f261b;
      word-break: break-word;
    }
    .member-stat-card__subtitle {
      margin: 0;
      color: rgba(107, 91, 75, 0.72);
      font: 700 clamp(0.94rem, 1vw, 1.35rem) "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0.02em;
      word-break: break-word;
    }
    .member-stat-card__meta,
    .member-stat-card__trait-row,
    .member-stat-card__runtime-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .member-stat-card__pill {
      display: inline-flex;
      align-items: center;
      min-height: 30px;
      padding: 7px 12px;
      border-radius: 999px;
      background: rgba(255,255,255,0.62);
      border: 2px solid rgba(168,132,100,0.2);
      color: #2f261b;
      font: 700 0.82rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
    }
    .member-stat-card__pill.is-accent {
      background: rgba(232,245,233,0.92);
      color: #2f6f59;
    }
    .member-stat-card__metric-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .member-stat-card__metric {
      padding: 14px 16px;
      border-radius: 20px;
      background: rgba(255,255,255,0.62);
      border: 2px solid rgba(168,132,100,0.18);
    }
    .member-stat-card__metric-label {
      display: block;
      margin-bottom: 6px;
      color: rgba(107, 91, 75, 0.72);
      font: 800 0.78rem/1.2 "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0;
      text-transform: none;
    }
    .member-stat-card__metric-value {
      display: block;
      color: #2f261b;
      font: 800 1.58rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-stat-card__grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
      gap: 0;
      border-radius: 30px;
      overflow: visible;
      border: 3px solid rgba(168,132,100,0.24);
      background: linear-gradient(135deg, rgba(255,253,247,0.98), rgba(255,248,232,0.95));
      box-shadow: 0 12px 24px rgba(107,91,75,0.1);
    }
    .member-stat-card__group {
      display: grid;
      gap: 16px;
      min-width: 0;
      padding: 22px 24px;
      border-right: 1px solid rgba(168,132,100,0.18);
      border-bottom: 1px solid rgba(168,132,100,0.18);
    }
    .member-stat-card__group:nth-child(3n) {
      border-right: 0;
    }
    .member-stat-card__group:nth-last-child(-n+3) {
      border-bottom: 0;
    }
    .member-stat-card__group-title {
      margin: 0;
      color: #6b5b4b;
      font: 900 1.02rem/1.22 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0;
      text-transform: none;
      word-break: keep-all;
      overflow-wrap: normal;
    }
    .member-stat-card__group-list {
      display: grid;
      gap: 12px;
    }
    .member-stat-card__stat {
      display: grid;
      grid-template-columns: minmax(8.2rem, 1fr) auto;
      gap: 12px;
      align-items: center;
    }
    .member-stat-card__stat-label {
      color: #6b5b4b;
      font: 850 1.02rem/1.18 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      word-break: keep-all;
      overflow-wrap: normal;
      white-space: nowrap;
    }
    .member-stat-card__stat-value {
      display: inline-grid;
      place-items: center;
      min-width: 44px;
      height: 36px;
      padding: 0 12px;
      border-radius: 10px;
      border: 2px solid rgba(168,132,100,0.18);
      background: rgba(255,255,255,0.7);
      color: #2f261b;
      font: 800 1.42rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      box-shadow: inset 0 0 0 1px rgba(255,255,255,0.04);
    }
    .member-stat-card__stat-value.is-elite {
      color: #0f2719;
      background: #21f48d;
      box-shadow: 0 0 18px rgba(33, 244, 141, 0.36);
    }
    .member-stat-card__stat-value.is-strong {
      color: #18311c;
      background: #7fff36;
      box-shadow: 0 0 18px rgba(127, 255, 54, 0.32);
    }
    .member-stat-card__stat-value.is-mid {
      color: #2d2500;
      background: #ffdb3d;
      box-shadow: 0 0 18px rgba(255, 219, 61, 0.24);
    }
    .member-stat-card__stat-value.is-low {
      color: #fff4f5;
      background: #ff5573;
      box-shadow: 0 0 18px rgba(255, 85, 115, 0.28);
    }
    .member-stat-card__lower {
      display: grid;
      grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.06fr);
      gap: 18px;
    }
    .member-stat-card__panel {
      display: grid;
      gap: 14px;
      padding: 20px 22px;
      border-radius: 24px;
      background: linear-gradient(135deg, rgba(255,253,247,0.98), rgba(255,248,232,0.95));
      border: 3px solid rgba(168,132,100,0.24);
      box-shadow: 0 12px 24px rgba(107,91,75,0.1);
    }
    .member-stat-card__panel-title {
      margin: 0;
      color: #2f261b;
      font: 800 1.08rem/1.2 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0.02em;
    }
    .member-stat-card__panel-body {
      color: rgba(107, 91, 75, 0.78);
      font: 600 0.95rem/1.72 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      white-space: pre-wrap;
    }
    .member-stat-card__trait {
      display: inline-flex;
      align-items: center;
      padding: 7px 11px;
      border-radius: 999px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.88);
      font: 700 0.84rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-stat-card__runtime {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .member-stat-card__runtime-pill {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 18px;
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.88);
      font: 700 0.88rem/1.2 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-stat-card__runtime-value {
      color: #2f261b;
      font: 800 1rem/1 "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-mini-card {
      display: grid;
      gap: 12px;
      width: 100%;
      padding: 16px;
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 22px;
      background: linear-gradient(180deg, rgba(22, 24, 36, 0.94), rgba(15, 17, 26, 0.98));
      color: #f6f8ff;
      text-align: left;
      cursor: pointer;
      transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
    }
    .member-mini-card:hover {
      transform: translateY(-1px);
      border-color: rgba(255,255,255,0.16);
      box-shadow: 0 16px 32px rgba(7, 10, 20, 0.28);
    }
    .member-mini-card.is-active {
      border-color: rgba(255, 88, 161, 0.42);
      box-shadow: 0 18px 36px rgba(255, 88, 161, 0.22);
    }
    .member-mini-card__top {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr);
      gap: 12px;
      align-items: center;
    }
    .member-mini-card__portrait,
    .member-mini-card__portrait-fallback {
      width: 72px;
      height: 90px;
      border-radius: 18px;
      overflow: hidden;
      border: 2px solid rgba(255,255,255,0.1);
      background: linear-gradient(145deg, rgba(255,255,255,0.18), rgba(255,88,161,0.2));
    }
    .member-mini-card__portrait {
      object-fit: cover;
      object-position: center top;
      display: block;
    }
    .member-mini-card__portrait-fallback {
      display: grid;
      place-items: center;
      color: #ffffff;
      font: 800 1.3rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-mini-card__name {
      margin: 0;
      color: #ffffff;
      font: 800 1rem/1.18 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      word-break: break-word;
    }
    .member-mini-card__sub {
      margin: 6px 0 0;
      color: #35d8ff;
      font: 700 0.82rem/1.35 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      word-break: break-word;
    }
    .member-mini-card__chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .member-mini-card__chip {
      display: inline-flex;
      align-items: center;
      min-height: 24px;
      padding: 5px 9px;
      border-radius: 999px;
      background: rgba(255,255,255,0.07);
      border: 1px solid rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.84);
      font: 700 0.72rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-mini-card__metrics {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
    }
    .member-mini-card__metric {
      padding: 10px 8px;
      border-radius: 14px;
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.08);
      text-align: center;
    }
    .member-mini-card__metric-label {
      display: block;
      margin-bottom: 4px;
      color: rgba(255,255,255,0.66);
      font: 800 0.66rem/1.1 "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0;
      text-transform: none;
    }
    .member-mini-card__metric-value {
      display: block;
      color: #ffffff;
      font: 800 1rem/1 "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-stat-card,
    .member-mini-card {
      color: #2f261b;
    }
    .member-stat-card__hero,
    .member-stat-card__grid,
    .member-stat-card__panel,
    .member-mini-card {
      background: linear-gradient(135deg, rgba(255,253,247,0.98), rgba(255,248,232,0.95)) !important;
      border: 1px solid rgba(168,132,100,0.24) !important;
      box-shadow: 0 12px 24px rgba(107,91,75,0.1) !important;
    }
    .member-stat-card__name,
    .member-stat-card__panel-title,
    .member-stat-card__stat-label,
    .member-mini-card__name {
      color: #2f261b;
    }
    .member-stat-card__subtitle,
    .member-stat-card__panel-body,
    .member-stat-card__metric-label,
    .member-stat-card__runtime-pill,
    .member-mini-card__sub,
    .member-mini-card__metric-label {
      color: rgba(47,38,27,0.7);
    }
    .member-stat-card__metric,
    .member-stat-card__group,
    .member-stat-card__pill,
    .member-stat-card__trait,
    .member-stat-card__runtime-pill,
    .member-mini-card__chip,
    .member-mini-card__metric {
      background: rgba(255,255,255,0.56);
      border-color: rgba(168,132,100,0.2);
      box-shadow: none;
    }
    .member-stat-card__metric-value,
    .member-mini-card__metric-value,
    .member-stat-card__runtime-value {
      color: #2f261b;
      border-radius: 999px;
      padding: 3px 8px;
    }
    .member-stat-card__stat-value.is-elite,
    .member-stat-card__metric-value.is-elite,
    .member-mini-card__metric-value.is-elite,
    .member-stat-card__runtime-value.is-elite {
      color: #0f3b2e !important;
      background: rgba(76,159,133,0.22) !important;
      box-shadow: inset 0 0 0 1px rgba(76,159,133,0.36);
    }
    .member-stat-card__stat-value.is-strong,
    .member-stat-card__metric-value.is-strong,
    .member-mini-card__metric-value.is-strong,
    .member-stat-card__runtime-value.is-strong {
      color: #3f5f16 !important;
      background: rgba(178,205,80,0.26) !important;
      box-shadow: inset 0 0 0 1px rgba(178,205,80,0.36);
    }
    .member-stat-card__stat-value.is-mid,
    .member-stat-card__metric-value.is-mid,
    .member-mini-card__metric-value.is-mid,
    .member-stat-card__runtime-value.is-mid {
      color: #765a11 !important;
      background: rgba(244,192,95,0.28) !important;
      box-shadow: inset 0 0 0 1px rgba(244,192,95,0.38);
    }
    .member-stat-card__stat-value.is-low,
    .member-stat-card__metric-value.is-low,
    .member-mini-card__metric-value.is-low,
    .member-stat-card__runtime-value.is-low {
      color: #8b2d36 !important;
      background: rgba(255,112,132,0.2) !important;
      box-shadow: inset 0 0 0 1px rgba(255,112,132,0.34);
    }
    .member-mini-card,
    body.native-feel .member-mini-card {
      position: relative;
      z-index: 0;
      overflow: visible;
      transform-origin: left center;
      color: #2f261b !important;
      text-align: left !important;
      border-radius: 18px !important;
      min-height: 0 !important;
      padding: 16px !important;
      background: linear-gradient(135deg, rgba(255,253,247,0.98), rgba(255,248,232,0.95)) !important;
      border: 1px solid rgba(168,132,100,0.24) !important;
      box-shadow: 0 12px 24px rgba(107,91,75,0.1) !important;
    }
    body.native-feel .member-mini-card :is(.member-mini-card__chip, .member-mini-card__metric) {
      background: rgba(255,255,255,0.58) !important;
      color: #2f261b !important;
      border-color: rgba(168,132,100,0.2) !important;
    }
    body.native-feel .member-mini-card :is(.member-mini-card__name, .member-mini-card__metric-value) {
      color: #2f261b !important;
    }
    body.native-feel .member-mini-card :is(.member-mini-card__sub, .member-mini-card__metric-label) {
      color: rgba(47,38,27,0.7) !important;
    }
    body.native-feel .member-mini-card .member-mini-card__metric-value.is-elite,
    body.native-feel .member-stat-card .member-stat-card__metric-value.is-elite,
    body.native-feel .member-stat-card .member-stat-card__stat-value.is-elite,
    body.native-feel .member-stat-card .member-stat-card__runtime-value.is-elite {
      color: #0f3b2e !important;
      background: rgba(76,159,133,0.24) !important;
      box-shadow: inset 0 0 0 1px rgba(76,159,133,0.4) !important;
    }
    body.native-feel .member-mini-card .member-mini-card__metric-value.is-strong,
    body.native-feel .member-stat-card .member-stat-card__metric-value.is-strong,
    body.native-feel .member-stat-card .member-stat-card__stat-value.is-strong,
    body.native-feel .member-stat-card .member-stat-card__runtime-value.is-strong {
      color: #3f5f16 !important;
      background: rgba(178,205,80,0.28) !important;
      box-shadow: inset 0 0 0 1px rgba(178,205,80,0.4) !important;
    }
    body.native-feel .member-mini-card .member-mini-card__metric-value.is-mid,
    body.native-feel .member-stat-card .member-stat-card__metric-value.is-mid,
    body.native-feel .member-stat-card .member-stat-card__stat-value.is-mid,
    body.native-feel .member-stat-card .member-stat-card__runtime-value.is-mid {
      color: #765a11 !important;
      background: rgba(244,192,95,0.3) !important;
      box-shadow: inset 0 0 0 1px rgba(244,192,95,0.42) !important;
    }
    body.native-feel .member-mini-card .member-mini-card__metric-value.is-low,
    body.native-feel .member-stat-card .member-stat-card__metric-value.is-low,
    body.native-feel .member-stat-card .member-stat-card__stat-value.is-low,
    body.native-feel .member-stat-card .member-stat-card__runtime-value.is-low {
      color: #8b2d36 !important;
      background: rgba(255,112,132,0.22) !important;
      box-shadow: inset 0 0 0 1px rgba(255,112,132,0.38) !important;
    }
    .member-mini-card::after {
      content: none;
      display: none;
    }
    body.native-feel .member-mini-card::after {
      display: none !important;
    }
    body.native-feel .member-mini-card:hover,
    body.native-feel .member-mini-card:focus-visible {
      transform: none !important;
    }
    body.native-feel .member-stat-card__grid {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)) !important;
      overflow: visible !important;
    }
    body.native-feel .member-stat-card__group {
      padding: 22px 24px !important;
    }
    body.native-feel .member-stat-card__group-title,
    body.native-feel .member-stat-card__stat-label {
      white-space: nowrap !important;
      word-break: keep-all !important;
      overflow-wrap: normal !important;
    }
    body.native-feel .member-stat-card__stat {
      grid-template-columns: minmax(8.2rem, 1fr) auto !important;
      gap: 12px !important;
    }
    .member-mini-card:hover,
    .member-mini-card:focus-visible {
      z-index: 8;
      transform: none;
      border-color: rgba(76,159,133,0.48);
      box-shadow: 0 16px 28px rgba(107,91,75,0.16);
    }
    .member-mini-card:hover::after,
    .member-mini-card:focus-visible::after {
      opacity: 1;
      transform: none;
    }
    .member-mini-card.is-active {
      border-color: rgba(76,159,133,0.5);
      box-shadow: 0 0 0 3px rgba(76,159,133,0.16);
    }
    body.native-feel .member-mini-card.is-active {
      color: #fffdf7 !important;
      background: var(--nook-green, #67c2a3) !important;
      border-color: var(--nook-green-dark, #4ea294) !important;
      box-shadow: 0 5px 0 var(--nook-green-dark, #4ea294) !important;
    }
    body.native-feel .member-mini-card.is-active :is(
      .member-mini-card__name,
      .member-mini-card__sub,
      .member-mini-card__metric-label,
      .member-mini-card__metric-value,
      .member-mini-card__chip
    ) {
      color: #fffdf7 !important;
    }
    body.native-feel .member-mini-card.is-active :is(.member-mini-card__chip, .member-mini-card__metric) {
      background: rgba(255,255,255,0.16) !important;
      border-color: rgba(255,255,255,0.28) !important;
    }
    @media (max-width: 1100px) {
      .member-stat-card__grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .member-stat-card__group:nth-child(3n) {
        border-right: 1px solid rgba(255,255,255,0.08);
      }
      .member-stat-card__group:nth-child(2n) {
        border-right: 0;
      }
      .member-stat-card__group:nth-last-child(-n+3) {
        border-bottom: 1px solid rgba(255,255,255,0.08);
      }
      .member-stat-card__group:nth-last-child(-n+2) {
        border-bottom: 0;
      }
      .member-stat-card__lower {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 820px) {
      .member-mini-card:hover,
      .member-mini-card:focus-visible {
        transform: translateX(0);
      }
      .member-mini-card::after {
        display: none;
      }
      .member-stat-card__hero {
        grid-template-columns: 1fr;
      }
      .member-stat-card__portrait-shell {
        justify-items: center;
      }
      .member-stat-card__metric-strip {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .member-stat-card__grid {
        grid-template-columns: 1fr;
      }
      .member-stat-card__group,
      .member-stat-card__group:nth-child(2n) {
        border-right: 0;
        border-bottom: 1px solid rgba(255,255,255,0.08);
      }
      .member-stat-card__group:last-child {
        border-bottom: 0;
      }
    }
  `;

  documentRef.head.appendChild(style);
  return style;
}

export function buildMemberCardModel(memberSource = {}) {
  return getMemberAbilitySnapshot(memberSource);
}

export function renderMemberMiniCard(memberSource = {}, options = {}) {
  const model = getMemberAbilitySnapshot(memberSource);
  const active = options.active === true;
  const showImage = options.showImage !== false;

  return `
    <button type="button" class="member-mini-card ${active ? 'is-active' : ''}" data-action="select-member" data-member-id="${escapeHtml(model.id)}" data-preview="${escapeHtml(composeMiniPreview(model))}">
      <div class="member-mini-card__top">
        ${showImage ? createMiniPortrait(model) : ''}
        <div>
          <h3 class="member-mini-card__name">${escapeHtml(model.nameJa || '未命名成員')}</h3>
          <p class="member-mini-card__sub">${escapeHtml(composeMiniSubtitle(model))}</p>
          <div class="member-mini-card__chips">
            ${model.styleLabel ? `<span class="member-mini-card__chip">${escapeHtml(model.styleShortLabel || model.styleLabel)}</span>` : ''}
            ${model.mbtiLabel ? `<span class="member-mini-card__chip">性格 ${escapeHtml(model.mbtiLabel)}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="member-mini-card__metrics">
        ${renderMiniMetric('綜合', model.overall)}
        ${renderMiniMetric('戰力', model.currentAbility)}
        ${renderMiniMetric('潛力', model.potentialAbility)}
        ${renderMiniMetric('人氣', model.attributes.popularity)}
      </div>
    </button>
  `;
}

export function renderMemberDetailCard(memberSource = {}, options = {}) {
  const model = getMemberAbilitySnapshot(memberSource);
  const showAnalysis = options.showAnalysis !== false;
  const showRuntime = options.showRuntime !== false;
  const analysisText = model.analysis || '目前未有更深入的人格分析文字。';
  const traits = normalizeTraitLabels(model.traits).slice(0, 8);

  return `
    <article class="member-stat-card">
      <header class="member-stat-card__hero">
        <div class="member-stat-card__portrait-shell">
          ${createDetailPortrait(model)}
          ${model.colors.length > 0 ? `<div class="member-stat-card__swatches">${model.colors.map((color) => `<span class="member-stat-card__swatch" style="background:${escapeHtml(color)};"></span>`).join('')}</div>` : ''}
        </div>
        <div class="member-stat-card__identity">
          <div>
            <h2 class="member-stat-card__name">${escapeHtml(model.nameJa || '未命名成員')}</h2>
            <p class="member-stat-card__subtitle">${escapeHtml(composeHeroSubtitle(model))}</p>
          </div>
          <div class="member-stat-card__meta">
            ${model.styleLabel ? `<span class="member-stat-card__pill is-accent">${escapeHtml(model.styleShortLabel || model.styleLabel)} / ${escapeHtml(model.styleLabel)}</span>` : ''}
            ${model.mbtiLabel ? `<span class="member-stat-card__pill">性格 ${escapeHtml(model.mbtiLabel)}</span>` : ''}
            ${model.generation ? `<span class="member-stat-card__pill">${escapeHtml(model.generation)}</span>` : ''}
            ${model.nickname ? `<span class="member-stat-card__pill">${escapeHtml(model.nickname)}</span>` : ''}
          </div>
          <div class="member-stat-card__metric-strip">
            ${renderHeroMetric('綜合評分', model.overall)}
            ${renderHeroMetric('當前戰力', model.currentAbility)}
            ${renderHeroMetric('成長上限', model.potentialAbility)}
            ${renderHeroMetric('市場熱度', model.attributes.popularity)}
          </div>
        </div>
      </header>

      <section class="member-stat-card__grid">
        ${model.groups.map((group) => `
          <section class="member-stat-card__group">
            <h3 class="member-stat-card__group-title">${escapeHtml(group.label)}</h3>
            <div class="member-stat-card__group-list">
              ${group.fields.map((field) => `
                <div class="member-stat-card__stat">
                  <span class="member-stat-card__stat-label">${escapeHtml(field.label)}</span>
                  <span class="member-stat-card__stat-value ${resolveScoreTone(field.value, field.inverse)}">${escapeHtml(field.value)}</span>
                </div>
              `).join('')}
            </div>
          </section>
        `).join('')}
      </section>

      ${(showAnalysis || showRuntime) ? `
        <section class="member-stat-card__lower">
          <section class="member-stat-card__panel">
            <h3 class="member-stat-card__panel-title">定位與特質</h3>
            <div class="member-stat-card__trait-row">
              ${traits.length > 0 ? traits.map((trait) => `<span class="member-stat-card__trait">${escapeHtml(trait)}</span>`).join('') : '<span class="member-stat-card__trait">目前未有特質標記</span>'}
            </div>
            ${showAnalysis ? `<div class="member-stat-card__panel-body">${escapeHtml(analysisText)}</div>` : ''}
            ${model.balanceNote ? `<div class="member-stat-card__panel-body">校準依據：${escapeHtml(model.balanceNote)}</div>` : ''}
          </section>
          ${showRuntime ? `
            <section class="member-stat-card__panel">
              <h3 class="member-stat-card__panel-title">近期狀態讀數</h3>
              <div class="member-stat-card__runtime">
                ${renderRuntimeMetric('體力', model.runtime.stamina)}
                ${renderRuntimeMetric('士氣', model.runtime.morale)}
                ${renderRuntimeMetric('自信', model.runtime.confidence)}
                ${renderRuntimeMetric('忠誠', model.runtime.loyalty)}
                ${renderRuntimeMetric('人氣熱度', model.runtime.fame)}
                ${renderRuntimeMetric('媒體熱度', model.runtime.mediaHeat)}
                ${renderRuntimeMetric('握手力', model.runtime.handshakePower)}
                ${renderRuntimeMetric('周邊力', model.runtime.merchPower)}
              </div>
            </section>
          ` : ''}
        </section>
      ` : ''}
    </article>
  `;
}

export function renderMemberCategoryRadar(canvas, memberSource = {}, options = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('renderMemberCategoryRadar() requires a valid canvas.');
  }
  const model = getMemberAbilitySnapshot(memberSource);
  const categories = model.groups.map((group) => ({
    label: group.shortLabel,
    value: clamp(round(group.average * 5), 0, 100),
  }));
  const width = Math.max(260, Math.round(options.width ?? canvas.clientWidth ?? 360));
  const height = Math.max(240, Math.round(options.height ?? canvas.clientHeight ?? 320));
  const scale = 2;
  const ctx = canvas.getContext('2d');
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * 0.28;
  const accent = model.colors[0] || '#ff5c8a';
  const accentRgb = hexToRgb(accent);
  const pointList = categories.map((item, index) => polarPoint(centerX, centerY, radius, categories.length, index, item.value / 100));

  ctx.fillStyle = 'rgba(255,253,247,0.72)';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(107,91,75,0.24)';
  ctx.lineWidth = 1;

  for (let ring = 1; ring <= 4; ring += 1) {
    ctx.beginPath();
    categories.forEach((item, index) => {
      const point = polarPoint(centerX, centerY, radius * (ring / 4), categories.length, index, 1);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  categories.forEach((item, index) => {
    const edge = polarPoint(centerX, centerY, radius, categories.length, index, 1);
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(edge.x, edge.y);
    ctx.stroke();
  });

  ctx.beginPath();
  pointList.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = `rgba(${accentRgb.join(',')}, 0.28)`;
  ctx.strokeStyle = `rgba(${accentRgb.join(',')}, 0.92)`;
  ctx.lineWidth = 2.4;
  ctx.fill();
  ctx.stroke();

  pointList.forEach((point) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  });

  ctx.font = '700 12px "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  categories.forEach((item, index) => {
    const labelPoint = polarPoint(centerX, centerY, radius + 26, categories.length, index, 1);
    ctx.fillStyle = 'rgba(255,253,247,0.96)';
    roundRect(ctx, labelPoint.x - 34, labelPoint.y - 12, 68, 24, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(168,132,100,0.36)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, labelPoint.x - 34, labelPoint.y - 12, 68, 24, 12);
    ctx.stroke();
    ctx.fillStyle = '#2f261b';
    ctx.fillText(item.label, labelPoint.x, labelPoint.y + 0.5);
  });

  return canvas;
}

export default {
  MEMBER_STAT_CARDS_VERSION,
  MEMBER_STAT_CARDS_STYLE_ID,
  ensureMemberStatCardStyles,
  buildMemberCardModel,
  renderMemberMiniCard,
  renderMemberDetailCard,
  renderMemberCategoryRadar,
};

function createMiniPortrait(model) {
  if (model.image) {
    return `<img class="member-mini-card__portrait allow-save" src="${escapeHtml(model.image)}" alt="${escapeHtml(model.nameJa || 'member portrait')}" loading="lazy">`;
  }
  return `<div class="member-mini-card__portrait-fallback">${escapeHtml(createMonogram(model.nameJa || model.nameEn || 'AKB'))}</div>`;
}

function createDetailPortrait(model) {
  if (model.image) {
    return `<img class="member-stat-card__portrait allow-save" src="${escapeHtml(model.image)}" alt="${escapeHtml(model.nameJa || 'member portrait')}" loading="lazy">`;
  }
  return `<div class="member-stat-card__portrait-fallback">${escapeHtml(createMonogram(model.nameJa || model.nameEn || 'AKB'))}</div>`;
}

function renderHeroMetric(label, value) {
  return `
    <div class="member-stat-card__metric">
      <span class="member-stat-card__metric-label">${escapeHtml(label)}</span>
      <span class="member-stat-card__metric-value ${resolveScoreTone(value)}">${escapeHtml(value)}</span>
    </div>
  `;
}

function renderMiniMetric(label, value) {
  return `
    <div class="member-mini-card__metric">
      <span class="member-mini-card__metric-label">${escapeHtml(label)}</span>
      <span class="member-mini-card__metric-value ${resolveScoreTone(value)}">${escapeHtml(value)}</span>
    </div>
  `;
}

function renderRuntimeMetric(label, value) {
  return `
    <div class="member-stat-card__runtime-pill">
      <span>${escapeHtml(label)}</span>
      <strong class="member-stat-card__runtime-value ${resolveScoreTone(value)}">${escapeHtml(value)}</strong>
    </div>
  `;
}

function composeMiniSubtitle(model) {
  return [model.generation, model.styleLabel || '', model.mbtiLabel || ''].filter(Boolean).join(' / ');
}

function composeMiniPreview(model) {
  return [
    model.role || model.styleLabel || '定位待定',
    `戰力 ${model.currentAbility}`,
    `潛力 ${model.potentialAbility}`,
  ].filter(Boolean).join(' / ');
}

function composeHeroSubtitle(model) {
  return [
    model.styleLabel || '',
    model.generation,
    model.role || '',
  ].filter(Boolean).join(' | ');
}

function normalizeTraitLabels(traits = []) {
  if (!Array.isArray(traits)) return [];
  return [...new Set(traits.map((trait) => clean(trait?.label || trait?.key || trait)).filter(Boolean))];
}

function resolveScoreTone(value, inverse = false) {
  const score = Number(value);
  if (!Number.isFinite(score)) return '';
  const effective = inverse ? 21 - score : score;
  if (effective >= 17) return 'is-elite';
  if (effective >= 13) return 'is-strong';
  if (effective >= 9) return 'is-mid';
  return 'is-low';
}

function hexToRgb(hex) {
  const source = clean(hex).replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(source)) return [255, 92, 138];
  return [
    Number.parseInt(source.slice(0, 2), 16),
    Number.parseInt(source.slice(2, 4), 16),
    Number.parseInt(source.slice(4, 6), 16),
  ];
}

function polarPoint(centerX, centerY, radius, total, index, ratio) {
  const angle = (-Math.PI / 2) + ((Math.PI * 2) / total) * index;
  return {
    x: centerX + (Math.cos(angle) * radius * ratio),
    y: centerY + (Math.sin(angle) * radius * ratio),
  };
}

function roundRect(ctx, x, y, width, height, radius) {
  const safe = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + safe, y);
  ctx.arcTo(x + width, y, x + width, y + height, safe);
  ctx.arcTo(x + width, y + height, x, y + height, safe);
  ctx.arcTo(x, y + height, x, y, safe);
  ctx.arcTo(x, y, x + width, y, safe);
  ctx.closePath();
}

function createMonogram(value) {
  const source = clean(value).replace(/\s+/g, '');
  return Array.from(source || 'AK').slice(0, 2).join('').toUpperCase();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clean(value) {
  return String(value ?? '').trim();
}

function round(value) {
  return Math.round(Number(value) || 0);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
