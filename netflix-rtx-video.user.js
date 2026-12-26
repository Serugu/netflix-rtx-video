// ==UserScript==
// @name         Netflix: RTX VSR / HDR を効かせる
// @namespace    local.netflix-rtx-video
// @version      2.3
// @description  AV1 と 10bit の映像を「再生できない」と答え、Netflix に 8bit の映像（H.264 など）を送らせる。CPU で復号した 10bit の映像は Chrome が RTX Video の処理に通さないため。Edge では PlayReady も断り、Widevine で再生させる。Alt+Shift+V で診断を表示。
// @match        https://www.netflix.com/*
// @run-at       document-start
// @grant        none
// @homepageURL  https://github.com/Serugu/netflix-rtx-video
// @updateURL    https://raw.githubusercontent.com/Serugu/netflix-rtx-video/main/netflix-rtx-video.user.js
// @downloadURL  https://raw.githubusercontent.com/Serugu/netflix-rtx-video/main/netflix-rtx-video.user.js
// ==/UserScript==

(function () {
  'use strict';

  // AV1、VP9 Profile 2、HEVC Main10、Dolby Vision
  const BLOCKED = /av01|vp0?9\.0?2|(hev1|hvc1)\.2|dvh[e1]/i;
  // Edge の PlayReady は映像を RTX Video の処理に渡さないので、Widevine を使わせる
  const IS_EDGE = /\bEdg\//.test(navigator.userAgent);
  const blockedKeySystem = (ks) => IS_EDGE && /playready/i.test(String(ks || ''));
  const count = { isTypeSupported: 0, canPlayType: 0, decodingInfo: 0, keySystem: 0, playReady: 0 };
  let usedKeySystem = 'なし';
  const blocked = (type) => BLOCKED.test(String(type || ''));

  for (const C of [window.MediaSource, window.ManagedMediaSource]) {
    if (!C) continue;
    const orig = C.isTypeSupported;
    C.isTypeSupported = function (type) {
      if (blocked(type)) { count.isTypeSupported++; return false; }
      return orig.call(this, type);
    };
  }

  const canPlayType = HTMLMediaElement.prototype.canPlayType;
  HTMLMediaElement.prototype.canPlayType = function (type) {
    if (blocked(type)) { count.canPlayType++; return ''; }
    return canPlayType.call(this, type);
  };

  if (window.MediaCapabilities) {
    const decodingInfo = MediaCapabilities.prototype.decodingInfo;
    MediaCapabilities.prototype.decodingInfo = function (config) {
      const pr = blockedKeySystem(config?.keySystemConfiguration?.keySystem);
      if (pr || blocked(config?.video?.contentType)) {
        count[pr ? 'playReady' : 'decodingInfo']++;
        return Promise.resolve({ supported: false, smooth: false, powerEfficient: false, keySystemAccess: null });
      }
      return decodingInfo.call(this, config);
    };
  }

  const requestAccess = Navigator.prototype.requestMediaKeySystemAccess;
  if (requestAccess) {
    Navigator.prototype.requestMediaKeySystemAccess = function (keySystem, configs) {
      if (blockedKeySystem(keySystem)) {
        count.playReady++;
        return Promise.reject(new DOMException('Unsupported keySystem', 'NotSupportedError'));
      }
      const kept = [];
      for (const c of configs || []) {
        const before = c.videoCapabilities || [];
        const after = before.filter((v) => !blocked(v.contentType));
        count.keySystem += before.length - after.length;
        if (before.length && !after.length) continue;
        kept.push(before.length === after.length ? c : { ...c, videoCapabilities: after });
      }
      if (configs?.length && !kept.length) {
        return Promise.reject(new DOMException('Unsupported configuration', 'NotSupportedError'));
      }
      return requestAccess.call(this, keySystem, kept).then((access) => { usedKeySystem = keySystem; return access; });
    };
  }

  // Edge が Netflix のページにだけ出す旧式の問い合わせ口。プレーヤーはこの答えで PlayReady 用と Widevine 用の設定を選ぶ
  if (window.MSMediaKeys) {
    for (const [fn, no] of [['isTypeSupported', false], ['isTypeSupportedWithFeatures', '']]) {
      const orig = MSMediaKeys[fn];
      if (typeof orig !== 'function') continue;
      MSMediaKeys[fn] = function (keySystem, ...rest) {
        if (blockedKeySystem(keySystem)) { count.playReady++; return no; }
        return orig.call(this, keySystem, ...rest);
      };
    }
  }

  // 映像に重なる背景ぼかしも、RTX Video の処理から外れる原因になるので消す
  const sheet = new CSSStyleSheet();
  sheet.replaceSync('*, *::before, *::after, *::backdrop { backdrop-filter: none !important; }');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  // 診断
  let panel = null;
  addEventListener('keydown', (ev) => {
    if (!(ev.altKey && ev.shiftKey && ev.code === 'KeyV')) return;
    if (panel) { panel.remove(); panel = null; return; }
    const v = document.querySelector('video');
    panel = document.createElement('pre');
    panel.style.cssText = 'position:fixed;right:20px;top:60px;z-index:2147483647;margin:0;padding:10px;font:20px monospace;color:#fff;background:#000';
    panel.textContent = `script v2.3 (${IS_EDGE ? 'Edge' : 'Chrome'})\nDRM ${usedKeySystem}\nvideo ${v ? `${v.videoWidth}x${v.videoHeight}` : 'なし'}\n断った回数 ${JSON.stringify(count)}`;
    document.body.append(panel);
  }, true);
})();
