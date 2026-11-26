# Pet My Cat · 摸摸我的貓

一個參考 [pet-the-cat.pages.dev](https://pet-the-cat.pages.dev/) 製作的專屬互動摸貓網頁，使用真實虎斑貓相片製作，部署於 Cloudflare Workers 並綁定自訂網域 `pet-my-cat.raimondi.hk`。

## 功能特色

- **真實愛貓三種互動姿勢**：
  1. **趴睡伸懶腰**：可撫摸頭部、耳朵、斑紋背部，並可沿著獨立骨架物理尾巴向外順毛伸展。
  2. **側躺放空**：可輕撫頭部、側腹虎斑與柔軟肚皮（輕撓肚皮會有可愛爪爪微動），附可互動尾巴。
  3. **近距摸頭**：大頭照互動，撫摸額頭、耳後與白下巴時會微微傾斜迎合，並露出療癒瞇眼／慢眨眼表情。
- **物理形變與毛流光澤**：即時 2D 網格彈性形變、自然呼吸起伏、手掌撫摸壓力與方向性毛流光澤。
- **合成真實呼嚕聲**：使用純 Web Audio API 即時合成貓咪呼嚕聲與輕柔愉悅短鳴，隨撫摸舒適度平滑變化。
- **日光／月光模式與體型微調**：支援切換暖陽日光與靜謐月光模式，以及貓咪大小／圓潤度微調與全螢幕檢視。

## 專案結構

- `public/index.html` — 主頁面與控制列
- `public/style.css` — 日光／月光主題與響應式版面樣式
- `public/app.js` — Canvas 2D 網格形變、尾巴物理骨架、手掌追蹤與 Web Audio 呼嚕聲引擎
- `public/assets/` — 去背貓咪本體、尾巴、手部與日光地毯背景素材
- `src/worker.js` — Cloudflare Worker 靜態資源服務入口
- `wrangler.jsonc` — Cloudflare Workers 部署設定

## 本地預覽

```bash
python3 -m http.server 8787 --directory public
```

開啟 `http://localhost:8787` 即可預覽。
