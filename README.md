# 3Dドールぬりえ

ブラウザで3Dのドールをくるっと回しながら、すきな色でぬれる「ぬりえゲーム」です。
GitHub Pages で公開できる静的サイト（Vite + TypeScript + three.js）です。

- `index.html` … 3Dドールぬりえ（メイン）
- `kisekae.html` … 以前の2Dきせかえ手帖（そのまま残しています）

## あそびかた
- **ぬる / まわす** を切りかえます。ぬるモードでは左ドラッグ（スマホは1本指）でぬり、右ドラッグ（2本指）で回します。
- どうぐ: ふで・けしゴム・スタンプ（ハート／ほし／はな／まる）・スポイト
- はじめかた: 「まっしろから」は白い下地、「もとの色から」はTripoの元テクスチャから始めます。ぬった色は下地を切りかえても残ります。
- ぬった内容はブラウザ（IndexedDB）に自動保存されます。PNGで書き出し・読みこみもできます。
- 📷 写真をとる: 今の見た目を 1080×1350 のPNGで保存します。

## 3D素材について
`public/models/` のモデルは [Tripo Studio](https://www.tripo3d.ai/) の MCP で生成したオリジナルです。

| ファイル | 生成元 | 生成設定 |
| --- | --- | --- |
| `doll.glb` | `1.png`（コンセプト画）から image-to-model | HD v2.5, 2Kテクスチャ, delight |
| `stand.glb` | テキストプロンプトから text-to-model | HD v2.5, 2Kテクスチャ |

`tripo/` にTripoから書き出した元GLBとプレビュー画像を残しています。
Web向けの軽量化は glTF Transform でローカルに行いました（頂点削減 → meshopt圧縮）。

```powershell
npx gltf-transform simplify tripo/doll_v2_meshopt.glb tmp.glb --ratio 0.3 --error 0.002
```

```powershell
npx gltf-transform meshopt tmp.glb public/models/doll.glb --level medium
```

## 公開手順
1. このフォルダの中身（隠しフォルダ `.github` を含む）をリポジトリの `main` に push
2. Settings → Pages → Source を **GitHub Actions** に設定
3. Actions の実行後、`https://<user>.github.io/<repo>/` で公開されます

ローカル確認: `npm install && npm run dev`

## 2Dきせかえ手帖の素材差し替え
`public/assets/` の画像（1024×1024、透過PNG/WebP/SVG）を置き、`manifest.json` の `src` を更新します。
`conflicts` には同時に使えないカテゴリIDを指定します。
