# きせかえ手帖

## 公開手順
1. このフォルダの中身（隠しフォルダ `.github` を含む）をリポジトリの `main` に push
2. Settings → Pages → Source を **GitHub Actions** に設定
3. Actions の実行後、`https://<user>.github.io/<repo>/` で公開されます

ローカル確認: `npm install && npm run dev`

## 素材の差し替え
`public/assets/` の画像（1024×1024、透過PNG/WebP/SVG）を置き、`manifest.json` の `src` を更新します。
`conflicts` には同時に使えないカテゴリIDを指定します。

## 仕様からの変更点
- 後ろ髪の zIndex を 20 → 5（素体の後ろ）に変更。20 のままだと頭が隠れるためです。
- 未対応: 多言語対応、JSONエクスポート、色違い切替、オフセット/スケール調整、サムネイル画像。
