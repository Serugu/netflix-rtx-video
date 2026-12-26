# netflix-rtx-video

Windows の Chrome / Edge で見る Netflix に、NVIDIA の **RTX Video Super Resolution（VSR）** と **RTX Video HDR** を効かせるユーザースクリプトです。

NVIDIA App で両方オンにしていて、ほかの動画では効くのに、Netflix だけ「非アクティブ」のままになる場合に使います。

Netflix、NVIDIA とは無関係の非公式スクリプトです。

[![Tampermonkey にインストール](https://img.shields.io/badge/Tampermonkey-%E3%82%A4%E3%83%B3%E3%82%B9%E3%83%88%E3%83%BC%E3%83%AB-00485B?style=for-the-badge&logo=tampermonkey&logoColor=white)](https://www.tampermonkey.net/script_installation.php#url=https://raw.githubusercontent.com/Serugu/netflix-rtx-video/main/netflix-rtx-video.user.js)

## 入れ方

1. [Tampermonkey](https://www.tampermonkey.net/) を入れる。拡張機能の詳細で「ユーザー スクリプトを許可する」もオンにする。
2. 上の[インストールボタン](https://www.tampermonkey.net/script_installation.php#url=https://raw.githubusercontent.com/Serugu/netflix-rtx-video/main/netflix-rtx-video.user.js)を押し、開いた画面で「インストール」を押す。
3. Netflix を再読み込みする。

新しい版は Tampermonkey が自動で確認して更新します。2.2 以前を入れた場合は自動更新が付いていないので、一度だけ 2 をやり直してください。

Tampermonkey 以外で使う場合は、[スクリプトのファイル](https://raw.githubusercontent.com/Serugu/netflix-rtx-video/main/netflix-rtx-video.user.js)を直接開いてください。AdGuard の Windows アプリを使っていると、このリンクは AdGuard 側で開くことがあります。

## 効かせる条件

- NVIDIA App の「システム → ビデオ」で、Super Resolution と HDR がオンになっている。
- VSR: 映像が、元の解像度（1080p など）より大きく表示されている。
- RTX HDR: Windows の HDR をオンにした画面に表示している。
- 動画を再生しているブラウザは 1 つだけにする。ほかの動画が先に RTX Video を使っていると、効かないことがある。

効いているかは、再生中に NVIDIA App の同じ画面で「ステータス: アクティブ」を見れば分かります。

## しくみ

### Chrome: 10bit の映像を避ける

Netflix の映像は Widevine のソフトウェア復号、つまり CPU で復号されます。Windows 版の Chromium で、CPU で復号した映像を RTX Video の処理が通る経路（DirectComposition のオーバーレイ）に載せられるのは NV12（8bit）だけです（[mappable_shared_image_video_frame_pool.cc](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/media/gfx/mappable_shared_image_video_frame_pool.cc)）。

このスクリプトは、AV1 と 10bit 系の形式（VP9 Profile 2、HEVC Main10、Dolby Vision）を「再生できない」と答え、Netflix に H.264 などの 8bit の映像を送らせます。

`chrome://histograms/#DCLayerResult` で見た、オーバーレイに載せた結果の番号（0 = 成功、3 = 映像がオーバーレイの候補にならない）:

| 映像 | 番号 | RTX Video |
|---|---|---|
| Netflix（AV1、スクリプトなし） | 3 | 効かない |
| テスト動画 AV1 8bit（CPU で復号） | 0 | — |
| テスト動画 AV1 10bit（CPU で復号） | 3 | — |

Netflix のプレーヤーは、この AV1 を 8bit（`av01.0.04M.08`）と表示します。実際は 10bit だという点は、上の結果と、AV1 を断ると効くようになったことからの推定です。

### Edge: PlayReady を避ける

Edge の Netflix は、ふつう PlayReady のハードウェア DRM で再生されます。このとき映像は専用の経路で表示され、RTX Video の処理に渡りません。

このスクリプトは、Edge でだけ PlayReady を「使えない」と答えます。すると Netflix のプレーヤーは、自身が持つ Widevine 用の設定で再生します。

### 背景ぼかし

映像に CSS の `backdrop-filter` が重なっていても、同じように RTX Video の処理から外れます。念のため、Netflix のページ全体で無効にしています。

## 引き換えになるもの

- **通信量が増える。** 同じ作品の 1080p で、AV1 は約 3.8 Mbps、H.264 は約 7.9 Mbps でした。
- **GPU の負荷と消費電力が増える。** RTX Video そのものの負荷です。
- **Edge では、Netflix の 4K と本物の HDR が使えなくなる。** 見たいときはスクリプトをオフにして再読み込みしてください。
- **Chrome でも、4K が AV1 や 10bit でしか配信されない作品は、解像度が下がる可能性がある**（未確認）。
- **スクリーンショットや録画で、映像が黒く写る。**
- Netflix の仕様が変わると、効かなくなったり、再生できなくなったりすることがある。

## 困ったとき

- 再生できない: スクリプトをオフにして再読み込みすると、元に戻ります。
- 効かない: Netflix の再生画面で `Alt+Shift+V` を押すと、使っている DRM、映像の解像度、断った問い合わせの回数が出ます。もう一度押すと消えます。

## 動作を確かめた環境

2026-12-26 時点。Windows 11、GeForce RTX 5070 Ti（ドライバー 617.42）、Chrome 159、Edge 159、Tampermonkey 5.5.1。

## ライセンス

[MIT](LICENSE)
